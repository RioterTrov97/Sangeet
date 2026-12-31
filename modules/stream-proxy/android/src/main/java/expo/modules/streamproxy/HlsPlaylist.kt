package expo.modules.streamproxy

import java.io.File
import java.io.RandomAccessFile
import java.util.Locale

/** HLS playlists the proxy hands to the player (pure; Swift twin: ios/HlsPlaylist.swift). */
object HlsPlaylist {
  private fun head(target: Double) =
    "#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-TARGETDURATION:${Math.ceil(target).toInt()}\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-INDEPENDENT-SEGMENTS\n"

  private fun inf(d: Double) = "#EXTINF:${String.format(Locale.US, "%.5f", d)},\n"

  /** Whole segment files, `uri(n)` each. */
  fun ofSegments(durations: List<Double>, uri: (Int) -> String): String =
    head(durations.maxOrNull() ?: 5.0) + durations.mapIndexed { i, d -> inf(d) + uri(i) + "\n" }.joinToString("") + "#EXT-X-ENDLIST\n"

  /** Byte ranges of one DASH fragmented m4a, from its `sidx` box. */
  fun build(d: ByteArray, initStart: Long, initEnd: Long, indexEnd: Long, uri: String): String? {
    fun u32(i: Int): Long = ((d[i].toLong() and 255) shl 24) or ((d[i + 1].toLong() and 255) shl 16) or ((d[i + 2].toLong() and 255) shl 8) or (d[i + 3].toLong() and 255)
    if (d.size < 32 || String(d, 4, 4, Charsets.US_ASCII) != "sidx") return null
    val timescale = u32(16)
    var off = 20
    val first: Long
    if (d[8].toInt() == 0) { first = u32(off + 4); off += 8 } else { first = u32(off + 12); off += 16 }
    off += 2
    val count = ((d[off].toInt() and 255) shl 8) or (d[off + 1].toInt() and 255)
    off += 2
    if (timescale <= 0 || d.size < off + count * 12) return null
    var pos = indexEnd + 1 + first
    val body = StringBuilder()
    var longest = 0.0
    for (i in 0 until count) {
      val size = u32(off + i * 12) and 0x7FFFFFFF
      val dur = u32(off + i * 12 + 4).toDouble() / timescale
      longest = maxOf(longest, dur)
      body.append(inf(dur)).append("#EXT-X-BYTERANGE:$size@$pos\n$uri\n")
      pos += size
    }
    return head(longest) + "#EXT-X-MAP:URI=\"$uri\",BYTERANGE=\"${initEnd - initStart + 1}@$initStart\"\n" + body + "#EXT-X-ENDLIST\n"
  }

  /** Playlist of a saved m4a (init = everything before the first `sidx`). Null for webm or a file without one. */
  fun fromFile(f: File, uri: String): String? {
    val (from, to) = sidxOf(f) ?: return null
    val box = ByteArray((to - from + 1).toInt())
    RandomAccessFile(f, "r").use { r ->
      r.seek(from)
      r.readFully(box)
    }
    return build(box, 0, from - 1, to, uri)
  }

  /** First and last byte of a saved m4a's `sidx` box. */
  fun sidxOf(f: File): Pair<Long, Long>? {
    if (f.name.endsWith(".webm")) return null
    RandomAccessFile(f, "r").use { r ->
      val total = r.length()
      var o = 0L
      val h = ByteArray(8)
      while (o + 8 <= total) {
        r.seek(o)
        r.readFully(h)
        var n = 0L
        for (i in 0 until 4) n = (n shl 8) or (h[i].toLong() and 255)
        if (n == 1L && o + 16 <= total) n = r.readLong()
        if (n < 8 || n > total - o) return null
        if (String(h, 4, 4, Charsets.US_ASCII) == "sidx") {
          if (o == 0L || n > (1 shl 20)) return null
          return Pair(o, o + n - 1)
        }
        o += n
      }
    }
    return null
  }
}
