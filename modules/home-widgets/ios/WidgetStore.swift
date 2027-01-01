import Foundation
import ImageIO
import UniformTypeIdentifiers
import WidgetKit

/// Writes what the widgets show to the App Group: snapshot.json and one small square-ish JPEG per song in covers/.
/// The widget extension reads both (plugin/widget/SangeetWidgets.swift); it never uses the network itself.
actor WidgetStore {
  static let shared = WidgetStore()

  private struct Song: Decodable {
    let id: String
    let artwork: String?
  }
  private struct Snapshot: Decodable {
    let current: Song?
    let recents: [Song]
  }
  /// The newest call wins: an older one still loading covers must not write its snapshot over it.
  private var latest = 0

  func save(_ json: String) async throws {
    guard let group = Bundle.main.object(forInfoDictionaryKey: "SangeetAppGroup") as? String,
      let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
    else { return }
    latest += 1
    let call = latest
    let data = Data(json.utf8)
    let snapshot = try JSONDecoder().decode(Snapshot.self, from: data)
    let covers = folder.appendingPathComponent("covers", isDirectory: true)
    try FileManager.default.createDirectory(at: covers, withIntermediateDirectories: true)

    // Song and button first, so a slow connection only delays the covers.
    let file = folder.appendingPathComponent("snapshot.json")
    try data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    WidgetCenter.shared.reloadAllTimelines()

    let songs = [snapshot.current].compactMap { $0 } + snapshot.recents
    var added = false
    for song in songs {
      let target = covers.appendingPathComponent(Self.coverName(song.id))
      if FileManager.default.fileExists(atPath: target.path) { continue }
      guard let artwork = song.artwork, let url = URL(string: artwork), let image = await Self.load(url) else { continue }
      if Self.writeSmall(image, to: target) { added = true }
      if call != latest { return }
    }
    let keep = Set(songs.map { Self.coverName($0.id) })
    for name in (try? FileManager.default.contentsOfDirectory(atPath: covers.path)) ?? [] where !keep.contains(name) {
      try? FileManager.default.removeItem(at: covers.appendingPathComponent(name))
    }
    if added { WidgetCenter.shared.reloadAllTimelines() }
  }

  /// Same rule in SangeetWidgets.swift. Ids of songs from this phone can hold characters a file name cannot.
  static func coverName(_ id: String) -> String {
    (id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "cover").suffix(120) + ".jpg"
  }

  private static func load(_ url: URL) async -> Data? {
    if url.isFileURL { return try? Data(contentsOf: url) }
    var request = URLRequest(url: url)
    request.timeoutInterval = 15
    guard let (data, response) = try? await URLSession.shared.data(for: request), (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
    return data
  }

  /// Widgets have about 30 MB of memory, so they get covers of at most 400 px.
  private static func writeSmall(_ data: Data, to url: URL) -> Bool {
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: 400,
    ]
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
      let out = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
    else { return false }
    CGImageDestinationAddImage(out, image, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
    return CGImageDestinationFinalize(out)
  }
}
