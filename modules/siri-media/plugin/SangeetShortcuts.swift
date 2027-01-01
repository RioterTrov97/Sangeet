// Copied into the app target by modules/siri-media/plugin (edit it there, not in ios/).
import AppIntents
import UIKit
internal import SiriMedia

/// Asks the JS side to do something (src/siri/), starting React Native first when the app was not running.
enum SangeetBridge {
  static func ask(_ kind: String, _ body: [String: Any], timeout: TimeInterval) async -> Data? {
    await MainActor.run { (UIApplication.shared.delegate as? AppDelegate)?.startReactIfNeeded() }
    guard let data = try? JSONSerialization.data(withJSONObject: body), let json = String(data: data, encoding: .utf8) else { return nil }
    return await SiriIntentBridge.shared.request(kind, payload: json, timeout: timeout)?.data(using: .utf8)
  }
}

// MARK: - Shortcuts app: ordinary actions, apart from the schema intents Siri uses on iOS 27 (SangeetAudioIntents.swift)
//
// They are `AudioPlaybackIntent`s and never open the app: music starts in the background, so an automation such as
// "When CarPlay connects" also works while the iPhone is locked. They need no entitlement, so every build has them.

enum SangeetShortcutError: String, Error, CustomLocalizedStringResourceConvertible {
  case empty, offline, failed

  var localizedStringResource: LocalizedStringResource {
    switch self {
    case .empty: "Sangeet has no songs to play yet. Like or download a song in the app first."
    case .offline: "You're offline and Sangeet has no saved songs to play."
    case .failed: "Sangeet could not start the music. Open the app and try again."
    }
  }

  private struct Answer: Decodable { let error: String? }

  static func run(_ kind: String, _ body: [String: Any] = [:]) async throws {
    guard let data = await SangeetBridge.ask(kind, body, timeout: 27),
      let answer = try? JSONDecoder().decode(Answer.self, from: data)
    else { throw SangeetShortcutError.failed }
    if let error = answer.error { throw SangeetShortcutError(rawValue: error) ?? .failed }
  }
}

/// A song chosen in a shortcut. Shortcuts keeps only the id, for as long as the shortcut exists, so the id holds all that is
/// needed to play and show the song again: video id, title and artist, one per line.
struct SangeetShortcutSong: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Song"
  static let defaultQuery = SangeetShortcutSongQuery()

  let id: String
  private var parts: [String] { id.components(separatedBy: "\n") }
  var videoId: String { parts[0] }
  var title: String { parts.count > 1 ? parts[1] : "Song" }
  var artist: String { parts.count > 2 ? parts[2] : "" }
  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(title)", subtitle: "\(artist)", image: .init(systemName: "music.note"))
  }

  init(id: String) { self.id = id }

  init(videoId: String, title: String, artist: String) {
    id = [videoId, title, artist].map { $0.replacingOccurrences(of: "\n", with: " ") }.joined(separator: "\n")
  }
}

struct SangeetShortcutSongQuery: EntityStringQuery {
  private struct Song: Decodable {
    let id: String
    let title: String
    let artist: String
  }

  func entities(for identifiers: [String]) async throws -> [SangeetShortcutSong] { identifiers.map(SangeetShortcutSong.init(id:)) }
  func entities(matching string: String) async throws -> [SangeetShortcutSong] { await songs(["query": string]) }
  /// Without a query JS answers with liked, else recent songs.
  func suggestedEntities() async throws -> [SangeetShortcutSong] { await songs([:]) }

  private func songs(_ body: [String: Any]) async -> [SangeetShortcutSong] {
    guard let data = await SangeetBridge.ask("search", body, timeout: 12), let songs = try? JSONDecoder().decode([Song].self, from: data) else { return [] }
    return songs.map { SangeetShortcutSong(videoId: $0.id, title: $0.title, artist: $0.artist) }
  }
}

struct SangeetResumeIntent: AudioPlaybackIntent {
  static let title: LocalizedStringResource = "Resume Sangeet"
  static let description = IntentDescription("Continues the last songs, or shuffles your liked songs when there are none.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

  func perform() async throws -> some IntentResult {
    try await SangeetShortcutError.run("resume")
    return .result()
  }
}

struct SangeetPlaySongIntent: AudioPlaybackIntent {
  static let title: LocalizedStringResource = "Play Song"
  static let description = IntentDescription("Plays a song you choose, then similar songs.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
  static var parameterSummary: some ParameterSummary { Summary("Play \(\.$song)") }

  @Parameter(title: "Song", requestValueDialog: "Which song?")
  var song: SangeetShortcutSong

  func perform() async throws -> some IntentResult {
    try await SangeetShortcutError.run("playSong", ["id": song.videoId, "title": song.title, "artist": song.artist])
    return .result()
  }
}

struct SangeetShuffleLikedIntent: AudioPlaybackIntent {
  static let title: LocalizedStringResource = "Shuffle Liked Songs"
  static let description = IntentDescription("Plays your liked songs in random order.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

  func perform() async throws -> some IntentResult {
    try await SangeetShortcutError.run("shuffleLiked")
    return .result()
  }
}

/// Listed under Sangeet in the Shortcuts app without any setup (an app may have ten). No phrase starts with "Play ... on":
/// those words belong to Siri's own music search.
struct SangeetAppShortcuts: AppShortcutsProvider {
  static let shortcutTileColor: ShortcutTileColor = .purple
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: SangeetResumeIntent(), phrases: ["Resume \(.applicationName)", "Continue \(.applicationName)"], shortTitle: "Resume Sangeet", systemImageName: "play.fill")
    AppShortcut(intent: SangeetPlaySongIntent(), phrases: ["Choose a song in \(.applicationName)"], shortTitle: "Play Song", systemImageName: "music.note")
    AppShortcut(intent: SangeetShuffleLikedIntent(), phrases: ["Shuffle my liked songs in \(.applicationName)", "Shuffle \(.applicationName)"], shortTitle: "Shuffle Liked Songs", systemImageName: "shuffle")
  }
}
