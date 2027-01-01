import ExpoModulesCore
import UIKit

/// Keeps the phone UI dark, whatever the phone is set to. `UIUserInterfaceStyle` in Info.plist would do the same but also
/// reaches the CarPlay scene: its background turns dark while the car, in its light look, still draws black text.
/// Set on the phone's window scene, so alerts, menus, sheets and the keyboard follow. CarPlay's scene follows the car.
public class PhoneAppearance: ExpoAppDelegateSubscriber {
  private var observer: NSObjectProtocol?

  public func application(
    _ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    application.connectedScenes.forEach(Self.darken)
    observer = NotificationCenter.default.addObserver(forName: UIScene.willConnectNotification, object: nil, queue: nil) { note in
      guard let scene = note.object as? UIScene else { return }
      MainActor.assumeIsolated { Self.darken(scene) }
    }
    return true
  }

  @MainActor
  private static func darken(_ scene: UIScene) {
    guard let phone = scene as? UIWindowScene, phone.session.role == .windowApplication else { return }
    phone.traitOverrides.userInterfaceStyle = .dark
  }
}
