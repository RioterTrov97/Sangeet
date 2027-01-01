import ExpoModulesCore
import WidgetKit

public class HomeWidgetsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HomeWidgets")
    AsyncFunction("update") { (json: String) in try await WidgetStore.shared.save(json) }
  }
}
