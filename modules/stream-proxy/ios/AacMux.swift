import Foundation

/// Turns the packed AAC (ADTS) segments of an HLS audio rendition into one fragmented MP4 with a `sidx`, the layout of YouTube's own
/// m4a files, so a saved song plays, seeks and loops like any other saved song. Pure: no re-encoding. Kotlin twin: AacMux.kt.
enum AacMux {
  private static let rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350]

  private struct Parsed {
    var rateIndex: Int
    var channels: Int
    var objectType: Int
    /// Frame payloads (without the ADTS header) as offset and length.
    var frames: [(at: Int, size: Int)]
  }

  private static func parse(_ d: [UInt8]) -> Parsed? {
    func u(_ i: Int) -> Int { Int(d[i]) }
    var p = 0
    while p + 10 <= d.count, u(p) == 0x49, u(p + 1) == 0x44, u(p + 2) == 0x33 { // ID3 tag with the segment's timestamp
      let a = (u(p + 6) & 0x7F) << 21, b = (u(p + 7) & 0x7F) << 14, c = (u(p + 8) & 0x7F) << 7
      p += 10 + (a | b | c | (u(p + 9) & 0x7F))
    }
    var out: Parsed?
    while p < d.count {
      guard p + 7 <= d.count, u(p) == 0xFF, u(p + 1) & 0xF6 == 0xF0, u(p + 6) & 3 == 0 else { return nil }
      let header = u(p + 1) & 1 == 1 ? 7 : 9
      let hi = (u(p + 3) & 3) << 11, mid = u(p + 4) << 3
      let len = hi | mid | (u(p + 5) >> 5)
      let rate = (u(p + 2) >> 2) & 15
      let channels = ((u(p + 2) & 1) << 2) | (u(p + 3) >> 6)
      guard len > header, p + len <= d.count, rate < rates.count, channels > 0 else { return nil }
      if out == nil { out = Parsed(rateIndex: rate, channels: channels, objectType: (u(p + 2) >> 6) + 1, frames: []) }
      guard out!.rateIndex == rate, out!.channels == channels else { return nil }
      out!.frames.append((at: p + header, size: len - header))
      p += len
    }
    return out
  }

  private struct Out {
    var b = Data()
    mutating func u8(_ v: Int) { b.append(UInt8(truncatingIfNeeded: v)) }
    mutating func u16(_ v: Int) { u8(v >> 8); u8(v) }
    mutating func u32(_ v: Int) { u16(v >> 16); u16(v) }
    mutating func zeros(_ n: Int) { b.append(Data(count: n)) }
    mutating func raw(_ d: Data) { b.append(d) }
    mutating func text(_ s: String) { b.append(Data(s.utf8)) }
  }

  private static func make(_ f: (inout Out) -> Void) -> Data { var o = Out(); f(&o); return o.b }

  private static func box(_ type: String, _ parts: Data...) -> Data {
    make { o in
      o.u32(8 + parts.reduce(0) { $0 + $1.count })
      o.text(type)
      for p in parts { o.raw(p) }
    }
  }

  /// Whether a saved file was made here: its bytes are laid out differently from YouTube's own file of the same song.
  static func made(_ file: URL) -> Bool {
    guard let fh = try? FileHandle(forReadingFrom: file) else { return false }
    defer { try? fh.close() }
    guard let head = try? fh.read(upToCount: 12), head.count == 12 else { return false }
    return String(decoding: head.suffix(4), as: UTF8.self) == "iso5"
  }

  /// The whole song, or nil when a segment is not clean ADTS or the segments differ in format.
  static func mux(_ segments: [Data]) -> Data? {
    let bytes = segments.map { [UInt8]($0) }
    var parsed: [Parsed] = []
    for s in bytes { guard let p = parse(s) else { return nil }; parsed.append(p) }
    guard let f = parsed.first else { return nil }
    for p in parsed where p.rateIndex != f.rateIndex || p.channels != f.channels || p.objectType != f.objectType { return nil }
    let rate = rates[f.rateIndex]
    let total = parsed.reduce(0) { $0 + $1.frames.count } * 1024
    let matrix = make { $0.u32(0x10000); $0.zeros(12); $0.u32(0x10000); $0.zeros(12); $0.u32(0x4000_0000) }

    let asc = make { $0.u8(f.objectType << 3 | f.rateIndex >> 1); $0.u8((f.rateIndex & 1) << 7 | f.channels << 3) }
    let dec = make { $0.u8(0x04); $0.u8(13 + 2 + asc.count); $0.u8(0x40); $0.u8(0x15); $0.zeros(11); $0.u8(0x05); $0.u8(asc.count); $0.raw(asc) }
    let esds = box("esds", make { $0.u32(0); $0.u8(0x03); $0.u8(3 + dec.count + 3); $0.u16(0); $0.u8(0); $0.raw(dec); $0.u8(0x06); $0.u8(1); $0.u8(2) })
    let mp4a = box("mp4a", make { $0.zeros(6); $0.u16(1); $0.zeros(8); $0.u16(f.channels); $0.u16(16); $0.zeros(4); $0.u32(rate << 16) }, esds)
    let stsd = box("stsd", make { $0.u32(0); $0.u32(1) }, mp4a)
    let stbl = box("stbl", stsd, box("stts", Data(count: 8)), box("stsc", Data(count: 8)), box("stsz", Data(count: 12)), box("stco", Data(count: 8)))
    let dinf = box("dinf", box("dref", make { $0.u32(0); $0.u32(1) }, box("url ", make { $0.u32(1) })))
    let minf = box("minf", box("smhd", Data(count: 8)), dinf, stbl)
    let mdhd = box("mdhd", make { $0.zeros(12); $0.u32(rate); $0.u32(0); $0.u16(0x55C4); $0.u16(0) })
    let hdlr = box("hdlr", make { $0.zeros(8); $0.text("soun"); $0.zeros(12); $0.text("Audio"); $0.u8(0) })
    let tkhd = box("tkhd", make { $0.u32(7); $0.zeros(8); $0.u32(1); $0.zeros(20); $0.u16(0x0100); $0.u16(0); $0.raw(matrix); $0.zeros(8) })
    let mvhd = box("mvhd", make { $0.zeros(12); $0.u32(rate); $0.u32(0); $0.u32(0x10000); $0.u16(0x0100); $0.zeros(10); $0.raw(matrix); $0.zeros(24); $0.u32(2) })
    let trex = box("trex", make { $0.u32(0); $0.u32(1); $0.u32(1); $0.u32(1024); $0.u32(0); $0.u32(0x0200_0000) })
    let mvex = box("mvex", box("mehd", make { $0.u32(0); $0.u32(total) }), trex)
    let moov = box("moov", mvhd, box("trak", tkhd, box("mdia", mdhd, hdlr, minf)), mvex)
    let ftyp = box("ftyp", make { $0.text("iso5"); $0.u32(1); $0.text("iso5"); $0.text("mp41"); $0.text("M4A ") })

    var body = Data()
    var sizes: [Int] = []
    var time = 0
    for (i, s) in parsed.enumerated() {
      let start = time
      func moof(_ dataOffset: Int) -> Data {
        let trun = make { o in
          o.u32(0x000201) // data offset, sample sizes
          o.u32(s.frames.count)
          o.u32(dataOffset)
          for x in s.frames { o.u32(x.size) }
        }
        let traf = box("traf",
                       box("tfhd", make { $0.u32(0x020000); $0.u32(1) }), // offsets are relative to this moof
                       box("tfdt", make { $0.u32(0x0100_0000); $0.u32(start >> 32); $0.u32(start & 0xFFFF_FFFF) }),
                       box("trun", trun))
        return box("moof", box("mfhd", make { $0.u32(0); $0.u32(i + 1) }), traf)
      }
      let before = body.count
      body.append(moof(moof(0).count + 8))
      let payload = s.frames.reduce(0) { $0 + $1.size }
      body.append(make { $0.u32(8 + payload); $0.text("mdat") })
      for x in s.frames { body.append(contentsOf: bytes[i][x.at..<(x.at + x.size)]) }
      sizes.append(body.count - before)
      time += s.frames.count * 1024
    }
    let sidx = box("sidx", make { o in
      o.u32(0); o.u32(1); o.u32(rate); o.u32(0); o.u32(0); o.u16(0); o.u16(sizes.count)
      for (i, n) in sizes.enumerated() { o.u32(n); o.u32(parsed[i].frames.count * 1024); o.u32(0x9000_0000) }
    })
    return ftyp + moov + sidx + body
  }
}
