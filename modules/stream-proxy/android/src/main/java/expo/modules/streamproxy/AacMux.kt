package expo.modules.streamproxy

import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Turns the packed AAC (ADTS) segments of an HLS audio rendition into one fragmented MP4 with a `sidx`, the layout of YouTube's own
 * m4a files, so a saved song plays, seeks and loops like any other saved song. Pure: no re-encoding. Swift twin: ios/AacMux.swift.
 */
object AacMux {
  private val RATES = intArrayOf(96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350)

  private class Parsed(val rateIndex: Int, val channels: Int, val objectType: Int, val frames: List<IntArray>)

  /** Frame payloads as [offset, length]; null when the data is not clean ADTS. */
  private fun parse(d: ByteArray): Parsed? {
    fun u(i: Int) = d[i].toInt() and 0xFF
    var p = 0
    while (p + 10 <= d.size && u(p) == 0x49 && u(p + 1) == 0x44 && u(p + 2) == 0x33) { // ID3 tag with the segment's timestamp
      p += 10 + ((u(p + 6) and 0x7F) shl 21 or ((u(p + 7) and 0x7F) shl 14) or ((u(p + 8) and 0x7F) shl 7) or (u(p + 9) and 0x7F))
    }
    var rate = -1
    var channels = 0
    var type = 0
    val frames = ArrayList<IntArray>()
    while (p < d.size) {
      if (p + 7 > d.size || u(p) != 0xFF || (u(p + 1) and 0xF6) != 0xF0 || (u(p + 6) and 3) != 0) return null
      val header = if (u(p + 1) and 1 == 1) 7 else 9
      val len = (u(p + 3) and 3) shl 11 or (u(p + 4) shl 3) or (u(p + 5) shr 5)
      val r = (u(p + 2) shr 2) and 15
      val c = (u(p + 2) and 1) shl 2 or (u(p + 3) shr 6)
      if (len <= header || p + len > d.size || r >= RATES.size || c == 0) return null
      if (rate >= 0 && (rate != r || channels != c)) return null
      rate = r
      channels = c
      type = (u(p + 2) shr 6) + 1
      frames.add(intArrayOf(p + header, len - header))
      p += len
    }
    return if (frames.isEmpty()) null else Parsed(rate, channels, type, frames)
  }

  private class Out {
    val b = ByteArrayOutputStream()
    fun u8(v: Int) = apply { b.write(v) }
    fun u16(v: Int) = apply { b.write(v shr 8); b.write(v) }
    fun u32(v: Long) = apply { for (s in intArrayOf(24, 16, 8, 0)) b.write((v shr s).toInt()) }
    fun zeros(n: Int) = apply { repeat(n) { b.write(0) } }
    fun raw(v: ByteArray) = apply { b.write(v, 0, v.size) }
    fun text(v: String) = raw(v.toByteArray(Charsets.US_ASCII))
    fun bytes(): ByteArray = b.toByteArray()
  }

  private fun box(type: String, vararg parts: ByteArray): ByteArray {
    val o = Out().u32(8L + parts.sumOf { it.size }).text(type)
    parts.forEach { o.raw(it) }
    return o.bytes()
  }

  private fun matrix() = Out().u32(0x10000).zeros(12).u32(0x10000).zeros(12).u32(0x40000000).bytes()

  /** Whether a saved file was made here: its bytes are laid out differently from YouTube's own file of the same song. */
  fun made(f: File): Boolean {
    val head = ByteArray(12)
    return f.inputStream().use { it.read(head) } == 12 && String(head, 8, 4, Charsets.US_ASCII) == "iso5"
  }

  /** The whole song, or null when a segment is not clean ADTS or the segments differ in format. */
  fun mux(segments: List<ByteArray>): ByteArray? {
    val parsed = segments.map { parse(it) ?: return null }
    val f = parsed.firstOrNull() ?: return null
    if (parsed.any { it.rateIndex != f.rateIndex || it.channels != f.channels || it.objectType != f.objectType }) return null
    val rate = RATES[f.rateIndex].toLong()
    val total = parsed.sumOf { it.frames.size } * 1024L

    val asc = byteArrayOf((f.objectType shl 3 or (f.rateIndex shr 1)).toByte(), ((f.rateIndex and 1) shl 7 or (f.channels shl 3)).toByte())
    val dec = Out().u8(0x04).u8(13 + 2 + asc.size).u8(0x40).u8(0x15).zeros(11).u8(0x05).u8(asc.size).raw(asc).bytes()
    val esds = box("esds", Out().u32(0).u8(0x03).u8(3 + dec.size + 3).u16(0).u8(0).raw(dec).u8(0x06).u8(1).u8(2).bytes())
    val mp4a = box("mp4a", Out().zeros(6).u16(1).zeros(8).u16(f.channels).u16(16).zeros(4).u32(rate shl 16).bytes(), esds)
    val stbl = box("stbl", box("stsd", Out().u32(0).u32(1).bytes(), mp4a), box("stts", Out().zeros(8).bytes()), box("stsc", Out().zeros(8).bytes()), box("stsz", Out().zeros(12).bytes()), box("stco", Out().zeros(8).bytes()))
    val dinf = box("dinf", box("dref", Out().u32(0).u32(1).bytes(), box("url ", Out().u32(1).bytes())))
    val minf = box("minf", box("smhd", Out().zeros(8).bytes()), dinf, stbl)
    val mdhd = box("mdhd", Out().zeros(12).u32(rate).u32(0).u16(0x55C4).u16(0).bytes())
    val hdlr = box("hdlr", Out().zeros(8).text("soun").zeros(12).text("Audio").u8(0).bytes())
    val tkhd = box("tkhd", Out().u32(7).zeros(8).u32(1).zeros(8).zeros(12).u16(0x0100).u16(0).raw(matrix()).zeros(8).bytes())
    val mvhd = box("mvhd", Out().zeros(12).u32(rate).u32(0).u32(0x10000).u16(0x0100).zeros(10).raw(matrix()).zeros(24).u32(2).bytes())
    val mvex = box("mvex", box("mehd", Out().u32(0).u32(total).bytes()), box("trex", Out().u32(0).u32(1).u32(1).u32(1024).u32(0).u32(0x02000000).bytes()))
    val moov = box("moov", mvhd, box("trak", tkhd, box("mdia", mdhd, hdlr, minf)), mvex)
    val ftyp = box("ftyp", Out().text("iso5").u32(1).text("iso5").text("mp41").text("M4A ").bytes())

    var time = 0L
    val fragments = parsed.mapIndexed { i, s ->
      fun moof(dataOffset: Long): ByteArray {
        val trun = Out().u32(0x000201).u32(s.frames.size.toLong()).u32(dataOffset) // data offset, sample sizes
        s.frames.forEach { trun.u32(it[1].toLong()) }
        return box("moof", box("mfhd", Out().u32(0).u32(i + 1L).bytes()), box("traf",
          box("tfhd", Out().u32(0x020000).u32(1).bytes()), // offsets are relative to this moof
          box("tfdt", Out().u32(0x01000000).u32(time shr 32).u32(time and 0xFFFFFFFFL).bytes()),
          box("trun", trun.bytes())))
      }
      val head = moof(moof(0).size + 8L)
      time += s.frames.size * 1024L
      val size = s.frames.sumOf { it[1] }
      val o = Out().raw(head).u32(8L + size).text("mdat")
      s.frames.forEach { o.b.write(segments[i], it[0], it[1]) }
      o.bytes()
    }
    val sidx = Out().u32(0).u32(1).u32(rate).u32(0).u32(0).u16(0).u16(fragments.size)
    fragments.forEachIndexed { i, x -> sidx.u32(x.size.toLong()).u32(parsed[i].frames.size * 1024L).u32(0x90000000L) }
    val out = Out().raw(ftyp).raw(moov).raw(box("sidx", sidx.bytes()))
    fragments.forEach { out.raw(it) }
    return out.bytes()
  }
}
