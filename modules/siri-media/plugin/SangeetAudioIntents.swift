// Copied into the app target by modules/siri-media/plugin (edit it there, not in ios/).
import AppIntents
import MediaIntents
import UIKit
internal import SiriMedia

/// Siri on iOS 27 searches music apps through App Intents: it asks `SangeetSongQuery` for songs, then runs
/// `SangeetPlayAudioIntent` with the one it picked. Both go to the same JS search and play code as `INPlayMediaIntent`
/// (src/siri/requests.ts), which still serves older iOS versions.
private enum SangeetBridge {
  static func ask(_ kind: String, _ body: [String: Any], timeout: TimeInterval) async -> Data? {
    await MainActor.run { (UIApplication.shared.delegate as? AppDelegate)?.startReactIfNeeded() }
    guard let data = try? JSONSerialization.data(withJSONObject: body), let json = String(data: data, encoding: .utf8) else { return nil }
    return await SiriIntentBridge.shared.request(kind, payload: json, timeout: timeout)?.data(using: .utf8)
  }
}

private struct SangeetSong: Codable {
  let id: String
  let title: String
  let artist: String
  let album: String?
}

/// Siri hands a song back by id only, possibly in a later launch, so the last results are kept.
private enum SangeetSongStore {
  private static let key = "SangeetSiriSongs"
  static var all: [SangeetSong] {
    UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode([SangeetSong].self, from: $0) } ?? []
  }
  static func add(_ songs: [SangeetSong]) {
    let ids = Set(songs.map(\.id))
    let kept = songs + all.filter { !ids.contains($0.id) }
    UserDefaults.standard.set(try? JSONEncoder().encode(Array(kept.prefix(60))), forKey: key)
  }
}

@available(iOS 27.0, *)
@AppEntity(schema: .audio.artist)
struct SangeetArtistEntity {
  static let defaultQuery = SangeetArtistQuery()
  let id: String
  var name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }

  fileprivate init(id: String) {
    self.id = id
    name = id
  }
}

@available(iOS 27.0, *)
struct SangeetArtistQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [SangeetArtistEntity] {
    identifiers.map { SangeetArtistEntity(id: $0) }
  }
}

@available(iOS 27.0, *)
@AppEntity(schema: .audio.album)
struct SangeetAlbumEntity {
  static let defaultQuery = SangeetAlbumQuery()
  let id: String
  var title: String
  var artistName: String
  var artists: [SangeetArtistEntity]
  var universalProductCode: String?
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }

  fileprivate init(id: String) {
    self.id = id
    title = id
    artistName = ""
    artists = []
    universalProductCode = nil
  }
}

@available(iOS 27.0, *)
struct SangeetAlbumQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [SangeetAlbumEntity] {
    identifiers.map { SangeetAlbumEntity(id: $0) }
  }
}

@available(iOS 27.0, *)
@AppEntity(schema: .audio.song)
struct SangeetSongEntity {
  static let defaultQuery = SangeetSongQuery()
  let id: String
  var title: String
  var artistName: String
  var composerName: String?
  var albumTitle: String?
  var artists: [SangeetArtistEntity]
  var album: SangeetAlbumEntity?
  var composers: [SangeetArtistEntity]
  var internationalStandardRecordingCode: String?
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)", subtitle: "\(artistName)") }

  fileprivate init(_ song: SangeetSong) {
    id = song.id
    title = song.title
    artistName = song.artist
    composerName = nil
    albumTitle = song.album
    artists = []
    album = nil
    composers = []
    internationalStandardRecordingCode = nil
  }
}

@available(iOS 27.0, *)
struct SangeetSongQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [SangeetSongEntity] {
    let songs = Dictionary(SangeetSongStore.all.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    return identifiers.compactMap { songs[$0].map(SangeetSongEntity.init) }
  }
}

@available(iOS 27.0, *)
extension SangeetSongQuery: IntentValueQuery {
  func values(for audioSearch: AudioSearch) async throws -> [SangeetSongEntity] {
    var body: [String: Any] = [:]
    switch audioSearch.criteria {
    case .searchQuery(let query): body["query"] = query
    case .url: return []
    case .unspecified: break
    @unknown default: break
    }
    guard let data = await SangeetBridge.ask("search", body, timeout: 9),
      let songs = try? JSONDecoder().decode([SangeetSong].self, from: data)
    else { return [] }
    SangeetSongStore.add(songs)
    return songs.map(SangeetSongEntity.init)
  }
}

@available(iOS 27.0, *)
@UnionValue
enum SangeetAudioItem {
  case song(SangeetSongEntity)
}

@available(iOS 27.0, *)
@AppEnum(schema: .audio.playbackAttributes)
enum SangeetPlaybackAttributes: String {
  case shuffle
  case `repeat`
  static let caseDisplayRepresentations: [Self: DisplayRepresentation] = [.shuffle: "Shuffle", .repeat: "Repeat"]
}

@available(iOS 27.0, *)
@AppEnum(schema: .audio.queueInsertionLocation)
enum SangeetQueueLocation: String {
  case next
  case tail
  static let caseDisplayRepresentations: [Self: DisplayRepresentation] = [.next: "Play Next", .tail: "Play Last"]
}

/// Required by the play schema; Sangeet never makes one (it has no queue warm-up intent).
@available(iOS 27.0, *)
@AppEntity(schema: .audio.warmupAudioQueueResult)
struct SangeetWarmupResult {
  static let defaultQuery = SangeetWarmupQuery()
  let id: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(id)") }
}

@available(iOS 27.0, *)
struct SangeetWarmupQuery: EntityStringQuery {
  func entities(for identifiers: [String]) async throws -> [SangeetWarmupResult] { [] }
  func entities(matching string: String) async throws -> [SangeetWarmupResult] { [] }
}

@available(iOS 27.0, *)
enum SangeetPlayError: Error, CustomLocalizedStringResourceConvertible {
  case failed
  var localizedStringResource: LocalizedStringResource { "Sangeet could not play that." }
}

@available(iOS 27.0, *)
@AppIntent(schema: .audio.playAudio)
struct SangeetPlayAudioIntent: AudioPlaybackIntent {
  var audioEntity: SangeetAudioItem
  var playbackAttributes: Set<SangeetPlaybackAttributes>
  var warmupAudioQueueResult: SangeetWarmupResult?
  var queueLocation: SangeetQueueLocation?

  func perform() async throws -> some IntentResult {
    guard case .song(let song) = audioEntity else { throw SangeetPlayError.failed }
    var body: [String: Any] = ["id": song.id, "title": song.title, "artist": song.artistName]
    if let queueLocation { body["queue"] = queueLocation.rawValue }
    guard await SangeetBridge.ask("play", body, timeout: 20) != nil else { throw SangeetPlayError.failed }
    return .result()
  }
}
