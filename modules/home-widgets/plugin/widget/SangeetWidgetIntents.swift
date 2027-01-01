// Compiled into the app and into the widget extension (which sets SANGEET_WIDGET). The widget only needs the types for its
// buttons: iOS runs an AudioPlaybackIntent in the app's process, in the background, where the music can start.
import AppIntents

enum SangeetWidgetAction {
  static func run(_ kind: String, _ body: [String: Any] = [:]) async throws {
    #if !SANGEET_WIDGET
      try await SangeetShortcutError.run(kind, body)
    #endif
  }
}

struct SangeetWidgetResumeIntent: AudioPlaybackIntent {
  static let title: LocalizedStringResource = "Resume"
  static let isDiscoverable = false

  func perform() async throws -> some IntentResult {
    try await SangeetWidgetAction.run("resume")
    return .result()
  }
}

struct SangeetWidgetPauseIntent: AudioPlaybackIntent {
  static let title: LocalizedStringResource = "Pause"
  static let isDiscoverable = false

  func perform() async throws -> some IntentResult {
    try await SangeetWidgetAction.run("pause")
    return .result()
  }
}

struct SangeetWidgetShuffleIntent: AudioPlaybackIntent {
  static let title: LocalizedStringResource = "Shuffle Liked"
  static let isDiscoverable = false

  func perform() async throws -> some IntentResult {
    try await SangeetWidgetAction.run("shuffleLiked")
    return .result()
  }
}

struct SangeetWidgetPlayIntent: AudioPlaybackIntent {
  static let title: LocalizedStringResource = "Play Recent Song"
  static let isDiscoverable = false

  @Parameter(title: "Id") var id: String
  @Parameter(title: "Title") var name: String
  @Parameter(title: "Artist") var artist: String

  init() {}
  init(id: String, name: String, artist: String) {
    self.id = id
    self.name = name
    self.artist = artist
  }

  func perform() async throws -> some IntentResult {
    try await SangeetWidgetAction.run("playSong", ["id": id, "title": name, "artist": artist])
    return .result()
  }
}
