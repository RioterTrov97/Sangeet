import CarPlay
import ExpoModulesCore

struct CarPlaySearchRow: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var subtitle: String?
  /// Remote artwork, or an SF Symbol name.
  @Field var image: String?
}

/// Keyboard search in CarPlay. react-native-nitro-player owns the CarPlay scene and has no search template, so this pushes
/// a `CPSearchTemplate` on the same interface controller. JS answers each query with rows. Every CarPlay completion handler
/// is called exactly once: by JS, by a newer query, by the timeout, or when the car disconnects.
@MainActor
final class CarPlaySearch: NSObject, CPSearchTemplateDelegate, CPSessionConfigurationDelegate {
  static let shared = CarPlaySearch()

  private static let queryTimeout: TimeInterval = 12
  private static let selectTimeout: TimeInterval = 10

  var emit: ((String, [String: Any]) -> Void)?
  private var session: CPSessionConfiguration?
  private weak var screen: CPSearchTemplate?
  private var query: (id: String, done: ([CPListItem]) -> Void)?
  private var selections: [String: () -> Void] = [:]
  private var shown: [CPListItem] = []
  private var typed = ""
  private var observer: NSObjectProtocol?
  private var screenObservers: [NSObjectProtocol] = []
  private let images = NSCache<NSString, UIImage>()
  private static let drawnBounds = NSCache<UIImage, NSValue>()

  /// Audio apps may show a search template from iOS 27; earlier versions throw. Builds from an older SDK are left out too.
  nonisolated static var supported: Bool {
    guard #available(iOS 27.0, *) else { return false }
    let sdk = Bundle.main.object(forInfoDictionaryKey: "DTPlatformVersion") as? String
    return (sdk.flatMap { Int($0.prefix { $0 != "." }) } ?? 0) >= 27
  }

  private var controller: CPInterfaceController? {
    UIApplication.shared.connectedScenes.compactMap { ($0 as? CPTemplateApplicationScene)?.interfaceController }.first
  }

  /// Called when CarPlay connects, so the car's keyboard limit is known before the first search.
  func prepare() {
    if session == nil { session = CPSessionConfiguration(delegate: self) }
    guard observer == nil else { return }
    observer = NotificationCenter.default.addObserver(forName: UIScene.didDisconnectNotification, object: nil, queue: .main) { [weak self] note in
      guard note.object is CPTemplateApplicationScene else { return }
      MainActor.assumeIsolated { self?.reset() }
    }
  }

  /// The car screen in points, for a Home that fills it; nil when CarPlay is not connected or does not say. CarPlay has no
  /// API for the room a list gets. The scene's window is public but documented for navigation apps only, so it is checked
  /// against the car's `UIScreen`, which is also the fallback (deprecated, still public).
  func screenSize() -> [String: Any]? {
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? CPTemplateApplicationScene }.first
    guard let scene else { return nil }
    watchScreen()
    let screen = UIScreen.screens.first { $0.traitCollection.userInterfaceIdiom == .carPlay }?.bounds.size
    let window = CarPlayGuard.windowBounds(of: scene).size
    let windowFits = window.width > 0 && window.height > 0
      && (screen.map { window.width <= $0.width + 1 && window.height <= $0.height + 1 } ?? (window.width > window.height))
    guard let size = windowFits ? window : screen else { return nil }
    let text = UIFontMetrics(forTextStyle: .body).scaledValue(for: 100, compatibleWith: scene.interfaceController.carTraitCollection) / 100
    return [
      "width": Double(size.width), "height": Double(size.height), "textScale": Double(text), "source": windowFits ? "window" : "screen",
      "maxCards": Int(CPMaximumNumberOfGridImages), "maxRows": Int(CPListTemplate.maximumItemCount),
      "maxSections": Int(CPListTemplate.maximumSectionCount),
    ]
  }

  /// The size or the text size may have changed; JS asks again and redraws Home only when the number of rows did.
  private func watchScreen() {
    guard screenObservers.isEmpty else { return }
    screenObservers = [UIScene.didActivateNotification, UIScreen.modeDidChangeNotification, UIContentSizeCategory.didChangeNotification].map {
      NotificationCenter.default.addObserver(forName: $0, object: nil, queue: .main) { [weak self] note in
        if note.object is UIWindowScene { return }
        MainActor.assumeIsolated { self?.emit?("onScreen", [:]) }
      }
    }
  }

  /// The bar with the current song on every screen but Now Playing. iOS 27 lets an app hide it; false when it cannot.
  /// By key, so builds made with an older SDK still compile.
  func setMiniPlayer(_ shown: Bool) -> Bool {
    let template = CPNowPlayingTemplate.shared
    guard template.responds(to: NSSelectorFromString("setAllowsMiniPlayer:")) else { return false }
    template.setValue(shown, forKey: "allowsMiniPlayer")
    return true
  }

  /// The player library draws the tiles and listens for this (see its patch).
  func setTileColor(_ color: UIColor?) {
    NotificationCenter.default.post(name: Notification.Name("SangeetCarPlayPlateColor"), object: color)
  }

  func selectedTab() -> Int {
    guard let tabs = controller?.rootTemplate as? CPTabBarTemplate, let open = tabs.selectedTemplate else { return -1 }
    return tabs.templates.firstIndex { $0 === open } ?? -1
  }

  /// A button above the rows of the tab at `index` that opens the keyboard: a fallback for the card in the list, in case the
  /// keys do nothing. `ok`, `no tabs` (not built yet), or why not.
  func addButton(_ title: String, tab index: Int) -> String {
    guard #available(iOS 26.0, *), let controller else { return "not connected" }
    guard let tabs = (controller.rootTemplate as? CPTabBarTemplate)?.templates, index < tabs.count else { return "no tabs" }
    guard let list = tabs[index] as? CPListTemplate else { return "not a list" }
    if list.headerGridButtons?.isEmpty == false { return "ok" }
    let side = min(CPListTemplate.maximumGridButtonImageSize.width, CPListTemplate.maximumGridButtonImageSize.height)
    guard let image = Self.tile("keyboard", side: side) else { return "no image" }
    let button = CPGridButton(titleVariants: [title], image: image) { [weak self] _ in self?.emit?("onButton", [:]) }
    return CarPlayGuard.setHeaderButtons([button], onList: list) ?? "ok"
  }

  /// `opened`, `keyboardOff` (the car hides keyboards while driving), or why it could not be shown.
  func open() -> String {
    guard Self.supported else { return "needs iOS 27" }
    guard let controller else { return "not connected" }
    prepare()
    if session?.limitedUserInterfaces.contains(.keyboard) == true { return "keyboardOff" }
    if let screen, controller.topTemplate === screen { return "opened" }
    reset()
    var reason: NSString?
    screen = CarPlayGuard.pushSearch(on: controller, delegate: self, reason: &reason) { [weak self] pushed, error in
      if !pushed { self?.emit?("onRefused", ["reason": error?.localizedDescription ?? "unknown"]) }
    }
    return screen == nil ? "refused: \(reason ?? "unknown")" : "opened"
  }

  /// JS answered a query. An answer to an older query is ignored: its handler was already called.
  func resolve(_ id: String, rows: [CarPlaySearchRow]) {
    guard let query, query.id == id else { return }
    self.query = nil
    shown = rows.map(item)
    query.done(shown)
  }

  func finishSelect(_ id: String) {
    selections.removeValue(forKey: id)?()
  }

  /// The same square symbol tile the player library draws for its rows (`CarPlayImageLoader.tile`, not visible from here):
  /// the glyph is sized and centred by what is drawn, so all of them look equally big.
  private static func tile(_ name: String, side: CGFloat) -> UIImage? {
    guard let plain = UIImage(systemName: name) else { return nil }
    let symbol = (plain.applyingSymbolConfiguration(.init(pointSize: 100, weight: .semibold)) ?? plain)
      .withTintColor(.white, renderingMode: .alwaysOriginal)
    let drawn = bounds(of: symbol, key: plain)
    let ratio = min(
      side * 0.42 / max(1, (drawn.width * drawn.height).squareRoot()), side * 0.52 / max(1, drawn.width, drawn.height))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    return UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).image { context in
      UIColor(white: 0.36, alpha: 1).setFill()
      context.fill(CGRect(x: 0, y: 0, width: side, height: side))
      symbol.draw(
        in: CGRect(
          x: side / 2 - drawn.midX * ratio, y: side / 2 - drawn.midY * ratio,
          width: symbol.size.width * ratio, height: symbol.size.height * ratio))
    }
  }

  /// The part of a symbol that is drawn. Its own size includes empty margins that differ per symbol.
  private static func bounds(of symbol: UIImage, key: UIImage) -> CGRect {
    if let known = drawnBounds.object(forKey: key) { return known.cgRectValue }
    let full = CGRect(origin: .zero, size: symbol.size)
    let width = Int(symbol.size.width.rounded(.up)), height = Int(symbol.size.height.rounded(.up))
    var alpha = [UInt8](repeating: 0, count: width * height)
    let context = CGContext(
      data: &alpha, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width,
      space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.alphaOnly.rawValue)
    guard let context else { return full }
    context.translateBy(x: 0, y: CGFloat(height))
    context.scaleBy(x: 1, y: -1)
    UIGraphicsPushContext(context)
    symbol.draw(in: full)
    UIGraphicsPopContext()
    var left = width, right = -1, top = height, bottom = -1
    for y in 0..<height {
      for x in 0..<width where alpha[y * width + x] > 127 {
        left = min(left, x); right = max(right, x); top = min(top, y); bottom = max(bottom, y)
      }
    }
    let found = right < left ? full : CGRect(x: left, y: top, width: right - left + 1, height: bottom - top + 1)
    drawnBounds.setObject(NSValue(cgRect: found), forKey: key)
    return found
  }

  /// Artwork cut to its square centre and scaled to a row.
  private static func square(_ image: UIImage, side: CGFloat) -> UIImage {
    let ratio = side / max(1, min(image.size.width, image.size.height))
    let drawn = CGSize(width: image.size.width * ratio, height: image.size.height * ratio)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    return UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).image { _ in
      image.draw(in: CGRect(origin: CGPoint(x: (side - drawn.width) / 2, y: (side - drawn.height) / 2), size: drawn))
    }
  }

  private func reset() {
    let query = self.query
    let selections = self.selections.values
    self.query = nil
    self.selections = [:]
    shown = []
    typed = ""
    query?.done([])
    selections.forEach { $0() }
  }

  // MARK: - CPSearchTemplateDelegate

  func searchTemplate(_ searchTemplate: CPSearchTemplate, updatedSearchText searchText: String, completionHandler: @escaping ([CPListItem]) -> Void) {
    // The older query keeps the rows on screen until the new ones arrive.
    if let older = query {
      query = nil
      older.done(shown)
    }
    typed = searchText
    let id = UUID().uuidString
    query = (id, completionHandler)
    emit?("onQuery", ["id": id, "text": searchText])
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.queryTimeout) { [weak self] in
      guard let self, let query = self.query, query.id == id else { return }
      self.query = nil
      query.done(self.shown)
    }
  }

  func searchTemplate(_ searchTemplate: CPSearchTemplate, selectedResult item: CPListItem, completionHandler: @escaping () -> Void) {
    guard let row = item.userInfo as? String, !row.isEmpty else { return completionHandler() }
    let id = UUID().uuidString
    selections[id] = completionHandler
    emit?("onSelect", ["id": id, "row": row])
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.selectTimeout) { [weak self] in self?.finishSelect(id) }
  }

  func searchTemplateSearchButtonPressed(_ searchTemplate: CPSearchTemplate) {
    emit?("onSubmit", ["text": typed])
  }

  // MARK: - Rows

  private func item(_ row: CarPlaySearchRow) -> CPListItem {
    let side = min(CPListItem.maximumImageSize.width, CPListItem.maximumImageSize.height)
    let symbol = row.image.flatMap { Self.tile($0, side: side) } ?? Self.tile("music.note", side: side)
    let key = row.image ?? ""
    let item = CPListItem(text: row.title, detailText: row.subtitle, image: images.object(forKey: key as NSString) ?? symbol)
    item.userInfo = row.id
    if images.object(forKey: key as NSString) == nil, let image = row.image, let url = URL(string: image), url.scheme == "https" {
      URLSession.shared.dataTask(with: url) { [weak self, weak item] data, _, _ in
        guard let data, let image = UIImage(data: data) else { return }
        DispatchQueue.main.async {
          let loaded = Self.square(image, side: side)
          self?.images.setObject(loaded, forKey: key as NSString)
          item?.setImage(loaded)
        }
      }.resume()
    }
    return item
  }
}

public class CarPlaySearchModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CarPlaySearch")
    Events("onQuery", "onSelect", "onSubmit", "onRefused", "onScreen", "onButton")

    Constant("supported") { CarPlaySearch.supported }

    OnCreate {
      DispatchQueue.main.async { [weak self] in
        CarPlaySearch.shared.emit = { name, body in self?.sendEvent(name, body) }
      }
    }

    AsyncFunction("prepare") { () in MainActor.assumeIsolated { CarPlaySearch.shared.prepare() } }.runOnQueue(.main)

    AsyncFunction("screenSize") { () -> [String: Any]? in
      MainActor.assumeIsolated { CarPlaySearch.shared.screenSize() }
    }.runOnQueue(.main)

    AsyncFunction("setMiniPlayer") { (shown: Bool) -> Bool in
      MainActor.assumeIsolated { CarPlaySearch.shared.setMiniPlayer(shown) }
    }.runOnQueue(.main)

    AsyncFunction("setTileColor") { (color: UIColor?) in
      MainActor.assumeIsolated { CarPlaySearch.shared.setTileColor(color) }
    }.runOnQueue(.main)

    AsyncFunction("selectedTab") { () -> Int in
      MainActor.assumeIsolated { CarPlaySearch.shared.selectedTab() }
    }.runOnQueue(.main)

    AsyncFunction("addButton") { (title: String, tab: Int) -> String in
      MainActor.assumeIsolated { CarPlaySearch.shared.addButton(title, tab: tab) }
    }.runOnQueue(.main)

    AsyncFunction("open") { () -> String in MainActor.assumeIsolated { CarPlaySearch.shared.open() } }.runOnQueue(.main)

    AsyncFunction("resolve") { (id: String, rows: [CarPlaySearchRow]) in
      MainActor.assumeIsolated { CarPlaySearch.shared.resolve(id, rows: rows) }
    }.runOnQueue(.main)

    AsyncFunction("finishSelect") { (id: String) in
      MainActor.assumeIsolated { CarPlaySearch.shared.finishSelect(id) }
    }.runOnQueue(.main)
  }
}
