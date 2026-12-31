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
  private let images = NSCache<NSString, UIImage>()

  /// Audio apps may show a search template from iOS 27; earlier versions throw.
  nonisolated static var supported: Bool {
    if #available(iOS 27.0, *) { return true }
    return false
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
    let size = CPListItem.maximumImageSize
    let symbol = row.image.flatMap { UIImage(systemName: $0) } ?? UIImage(systemName: "music.note")
    let key = row.image ?? ""
    let item = CPListItem(text: row.title, detailText: row.subtitle, image: images.object(forKey: key as NSString) ?? symbol)
    item.userInfo = row.id
    if images.object(forKey: key as NSString) == nil, let image = row.image, let url = URL(string: image), url.scheme == "https" {
      URLSession.shared.dataTask(with: url) { [weak self, weak item] data, _, _ in
        guard let data, let loaded = UIImage(data: data)?.preparingThumbnail(of: CGSize(width: size.width * 3, height: size.height * 3)) else { return }
        DispatchQueue.main.async {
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
    Events("onQuery", "onSelect", "onSubmit", "onRefused")

    Constant("supported") { CarPlaySearch.supported }

    OnCreate {
      DispatchQueue.main.async { [weak self] in
        CarPlaySearch.shared.emit = { name, body in self?.sendEvent(name, body) }
      }
    }

    AsyncFunction("prepare") { () in MainActor.assumeIsolated { CarPlaySearch.shared.prepare() } }.runOnQueue(.main)

    AsyncFunction("open") { () -> String in MainActor.assumeIsolated { CarPlaySearch.shared.open() } }.runOnQueue(.main)

    AsyncFunction("resolve") { (id: String, rows: [CarPlaySearchRow]) in
      MainActor.assumeIsolated { CarPlaySearch.shared.resolve(id, rows: rows) }
    }.runOnQueue(.main)

    AsyncFunction("finishSelect") { (id: String) in
      MainActor.assumeIsolated { CarPlaySearch.shared.finishSelect(id) }
    }.runOnQueue(.main)
  }
}
