// The widget extension (target SangeetWidgets, added by modules/home-widgets/plugin). Data comes from the App Group, written by
// the app (ios/WidgetStore.swift, src/widgets/).
import AppIntents
import SwiftUI
import UIKit
import WidgetKit

// MARK: - Data

struct WidgetSong: Decodable, Identifiable {
  let id: String
  let title: String
  let artist: String
}

struct WidgetSnapshot: Decodable {
  let current: WidgetSong?
  let playingUntil: Double
  let recents: [WidgetSong]

  static var folder: URL? {
    (Bundle.main.object(forInfoDictionaryKey: "SangeetAppGroup") as? String)
      .flatMap { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) }
  }

  static func load() -> WidgetSnapshot? {
    guard let folder, let data = try? Data(contentsOf: folder.appendingPathComponent("snapshot.json")) else { return nil }
    return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
  }
}

struct SongEntry: TimelineEntry {
  let date: Date
  var current: WidgetSong?
  var recents: [WidgetSong] = []
  var playing = false
  var covers: [String: UIImage] = [:]

  var isEmpty: Bool { current == nil && recents.isEmpty }

  static let sample = SongEntry(
    date: .now, current: WidgetSong(id: "0", title: "Evening Raga", artist: "Sangeet"),
    recents: ["Hill Road", "First Rain", "Paper Boats", "Lanterns"].enumerated().map { WidgetSong(id: "\($0.offset + 1)", title: $0.element, artist: "") })
}

struct SongProvider: TimelineProvider {
  func placeholder(in context: Context) -> SongEntry { .sample }

  func getSnapshot(in context: Context, completion: @escaping (SongEntry) -> Void) {
    let entry = entries()[0]
    completion(context.isPreview && entry.isEmpty ? .sample : entry)
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<SongEntry>) -> Void) {
    completion(Timeline(entries: entries(), policy: .never)) // the app reloads it when something changes
  }

  /// Now and, while music plays, the moment the Pause button must go if the app never reports back.
  private func entries() -> [SongEntry] {
    let now = Date.now
    guard let snapshot = WidgetSnapshot.load() else { return [SongEntry(date: now)] }
    var entry = SongEntry(date: now, current: snapshot.current, recents: snapshot.recents)
    for song in [snapshot.current].compactMap({ $0 }) + snapshot.recents {
      let name = (song.id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "cover").suffix(120) + ".jpg"
      if let path = WidgetSnapshot.folder?.appendingPathComponent("covers/" + name).path { entry.covers[song.id] = UIImage(contentsOfFile: path) }
    }
    let until = Date(timeIntervalSince1970: snapshot.playingUntil / 1000)
    guard until > now else { return [entry] }
    var playing = entry
    playing.playing = true
    return [playing, SongEntry(date: until, current: entry.current, recents: entry.recents, covers: entry.covers)]
  }
}

// MARK: - Look (colours and type of src/ui/theme.ts)

private enum Look {
  static let background = Color(red: 0x18 / 255, green: 0x18 / 255, blue: 0x18 / 255)
  /// Lighter than the app's own: iOS lightens the widget's background.
  static let button = Color(red: 0x48 / 255, green: 0x48 / 255, blue: 0x48 / 255)
  static let secondary = Color(red: 0xB3 / 255, green: 0xB3 / 255, blue: 0xB3 / 255)
  static let accent = Color(red: 0x1E / 255, green: 0xD7 / 255, blue: 0x60 / 255)
  static func bold(_ size: CGFloat) -> Font { .custom("Figtree-Bold", size: size) }
  static func medium(_ size: CGFloat) -> Font { .custom("Figtree-Medium", size: size) }
}

private struct Cover: View {
  let image: UIImage?
  let size: CGFloat
  @Environment(\.widgetRenderingMode) private var mode

  var body: some View {
    Group {
      if let image {
        let cover = Image(uiImage: image).resizable().scaledToFill()
        // Tinted and clear modes paint every opaque pixel in one colour, so brightness becomes opacity there. Apple's
        // widgetAccentedRenderingMode does the same, but a tap on such an image inside a button opens the app instead (iOS 27).
        if mode == .fullColor { cover } else { cover.luminanceToAlpha() }
      } else {
        ZStack {
          Look.button
          Image(systemName: "music.note").font(.system(size: size * 0.4)).foregroundStyle(Look.secondary)
        }
      }
    }
    .frame(width: size, height: size)
    .clipShape(RoundedRectangle(cornerRadius: 6))
    .accessibilityHidden(true)
  }
}

/// Green with a black symbol; in tinted and clear modes the system drops colours, so the symbol is cut out instead.
private struct PlayPause: View {
  let playing: Bool
  let size: CGFloat
  @Environment(\.widgetRenderingMode) private var mode

  var body: some View {
    if playing {
      Button(intent: SangeetWidgetPauseIntent()) { label("pause.fill") }.buttonStyle(.plain).accessibilityLabel("Pause")
    } else {
      Button(intent: SangeetWidgetResumeIntent()) { label("play.fill") }.buttonStyle(.plain).accessibilityLabel("Resume")
    }
  }

  private func label(_ symbol: String) -> some View {
    let icon = Image(systemName: symbol).font(.system(size: size * 0.42, weight: .bold))
    return Circle()
      .fill(mode == .fullColor ? Look.accent : .white)
      .overlay { icon.foregroundStyle(.black).blendMode(mode == .fullColor ? .normal : .destinationOut) }
      .compositingGroup()
      .frame(width: size, height: size)
  }
}

private struct Pill: View {
  let title: LocalizedStringKey
  let symbol: String
  let primary: Bool
  @Environment(\.widgetRenderingMode) private var mode

  var body: some View {
    let full = mode == .fullColor
    Capsule()
      .fill(primary ? (full ? Look.accent : .white) : (full ? Look.button : .white.opacity(0.2)))
      .overlay {
        HStack(spacing: 7) {
          Image(systemName: symbol).font(.system(size: 13, weight: .bold))
          Text(title).font(Look.bold(14)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(.horizontal, 10)
        .foregroundStyle(primary ? .black : .white)
        .blendMode(primary && !full ? .destinationOut : .normal)
      }
      .compositingGroup()
      .frame(maxWidth: .infinity)
      .frame(height: 44)
  }
}

private struct Empty: View {
  let title: LocalizedStringKey
  var detail: LocalizedStringKey?

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Image(systemName: "music.note").font(.system(size: 28, weight: .bold)).foregroundStyle(Look.accent).widgetAccentable()
      Spacer(minLength: 0)
      Text(title).font(Look.bold(15)).foregroundStyle(.white)
      if let detail { Text(detail).font(Look.medium(14)).foregroundStyle(Look.secondary) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

// MARK: - Resume (small): Home Screen, StandBy and CarPlay

struct ResumeView: View {
  let entry: SongEntry
  /// False in StandBy and CarPlay, where the widget is drawn larger on black.
  @Environment(\.showsWidgetContainerBackground) private var onBackground

  var body: some View {
    if let song = entry.current {
      GeometryReader { box in
        let button: CGFloat = 44
        let cover = min(box.size.width - button - 8, box.size.height - 46)
        VStack(alignment: .leading, spacing: 0) {
          HStack(alignment: .top, spacing: 0) {
            Cover(image: entry.covers[song.id], size: cover)
            Spacer(minLength: 0)
            PlayPause(playing: entry.playing, size: button)
          }
          Spacer(minLength: 0)
          Text(song.title).font(Look.bold(onBackground ? 15 : 17)).foregroundStyle(.white).lineLimit(1)
          Text(song.artist).font(Look.medium(onBackground ? 13 : 14)).foregroundStyle(Look.secondary).lineLimit(1)
        }
      }
    } else {
      Empty(title: "Play a song and it shows up here")
    }
  }
}

struct ResumeWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SangeetResume", provider: SongProvider()) { entry in
      ResumeView(entry: entry).padding(14).containerBackground(Look.background, for: .widget)
    }
    .configurationDisplayName("Resume")
    .description("Continue your last song.")
    .supportedFamilies([.systemSmall])
    .contentMarginsDisabled()
  }
}

// MARK: - Quick start (medium)

struct QuickStartView: View {
  let entry: SongEntry

  var body: some View {
    if entry.isEmpty {
      Empty(title: "Nothing played yet", detail: "Tap to open Sangeet and pick a song. Your recent songs will show up here.")
    } else {
      VStack(spacing: 0) {
        HStack(spacing: 8) {
          if entry.playing {
            Button(intent: SangeetWidgetPauseIntent()) { Pill(title: "Pause", symbol: "pause.fill", primary: true) }
          } else {
            Button(intent: SangeetWidgetResumeIntent()) { Pill(title: "Resume", symbol: "play.fill", primary: true) }
          }
          Button(intent: SangeetWidgetShuffleIntent()) { Pill(title: "Shuffle Liked", symbol: "shuffle", primary: false) }
        }
        .buttonStyle(.plain)
        Spacer(minLength: 6)
        HStack(alignment: .top, spacing: 12) {
          ForEach(entry.recents) { song in
            Button(intent: SangeetWidgetPlayIntent(id: song.id, name: song.title, artist: song.artist)) {
              VStack(alignment: .leading, spacing: 4) {
                Cover(image: entry.covers[song.id], size: 56)
                Text(song.title).font(Look.medium(11)).foregroundStyle(.white).lineLimit(1)
              }
              .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Play \(song.title)")
          }
          ForEach(entry.recents.count..<max(4, entry.recents.count), id: \.self) { _ in Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
        }
      }
    }
  }
}

struct QuickStartWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SangeetQuickStart", provider: SongProvider()) { entry in
      QuickStartView(entry: entry).padding(14).containerBackground(Look.background, for: .widget)
    }
    .configurationDisplayName("Quick start")
    .description("Resume, shuffle your liked songs or play a recent one.")
    .supportedFamilies([.systemMedium])
    .contentMarginsDisabled()
  }
}

@main
struct SangeetWidgetBundle: WidgetBundle {
  var body: some Widget {
    ResumeWidget()
    QuickStartWidget()
  }
}
