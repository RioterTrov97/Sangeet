const fs = require('fs');
const path = require('path');
const { withInfoPlist, withEntitlementsPlist, withAppDelegate, withDangerousMod, withXcodeProject, IOSConfig } = require('@expo/config-plugins');

const MARK = '// sangeet-siri-media';
const SNIPPET = `
${MARK}
import Intents
internal import SiriMedia

extension AppDelegate {
  /// INPlayMediaIntent handled in-app. Expo's app-delegate subscribers do not forward INIntent selectors, so the
  /// selector is implemented on the app delegate itself and handed to the SiriMedia module's queue.
  @objc(application:handleIntent:completionHandler:)
  public func application(_ application: UIApplication, handle intent: INIntent, completionHandler: @escaping (INIntentResponse) -> Void) {
    startReactIfNeeded()
    SiriIntentBridge.shared.handle(intent, completion: completionHandler)
  }

  /// Siri can launch the app with no scene, and only a scene (or CarPlay) starts React Native. The phone UI reuses this host.
  func startReactIfNeeded() {
    // The host's type is not visible to Swift, hence the lookup by name.
    guard let factory = reactNativeFactory, factory.rootViewFactory.responds(to: NSSelectorFromString("reactHost")),
      factory.rootViewFactory.value(forKey: "reactHost") == nil
    else { return }
    // Called through the Objective-C runtime: release builds have no dev menu configuration, and Swift crashes on that nil.
    let selector = NSSelectorFromString("initializeReactHostWithLaunchOptions:bundleConfiguration:devMenuConfiguration:")
    guard factory.rootViewFactory.responds(to: selector) else { return }
    typealias Initialize = @convention(c) (AnyObject, Selector, NSDictionary?, AnyObject?, AnyObject?) -> Void
    unsafeBitCast(factory.rootViewFactory.method(for: selector), to: Initialize.self)(
      factory.rootViewFactory, selector, nil, factory.bundleConfiguration, factory.devMenuConfiguration)
  }
}
`;

/** Shortcuts actions (every build) and Siri's iOS 27 audio search (only with the entitlement). */
const SHORTCUTS_FILE = 'SangeetShortcuts.swift';
const INTENTS_FILE = 'SangeetAudioIntents.swift';

function withAppSource(config, file) {
  config = withDangerousMod(config, ['ios', (c) => {
    const dir = path.join(c.modRequest.platformProjectRoot, c.modRequest.projectName);
    fs.copyFileSync(path.join(__dirname, file), path.join(dir, file));
    return c;
  }]);
  return withXcodeProject(config, (c) => {
    const filepath = `${c.modRequest.projectName}/${file}`;
    if (!c.modResults.hasFile(filepath) && !c.modResults.hasFile(file)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath, groupName: c.modRequest.projectName, project: c.modResults });
    }
    return c;
  });
}

/**
 * Siri media intents (in-app handling):
 *  - Info.plist: NSSiriUsageDescription, INIntentsSupported = [INPlayMediaIntent]
 *  - entitlement com.apple.developer.siri (skipped with SANGEET_SIRI=0 or SANGEET_FREE_TEAM=1: a free Personal Team cannot sign it)
 *  - AppDelegate: application(_:handle:completionHandler:)
 *  - SangeetShortcuts.swift in the app target: the actions in the Shortcuts app
 *  - SangeetAudioIntents.swift in the app target (with the entitlement): Siri audio search on iOS 27
 *    App Intents are only found in the app target itself, so these files cannot live in the pod.
 */
module.exports = function withSiriMedia(config) {
  const entitlement = process.env.SANGEET_SIRI !== '0' && process.env.SANGEET_FREE_TEAM !== '1';
  config = withInfoPlist(config, (c) => {
    c.modResults.NSSiriUsageDescription = 'Sangeet uses Siri so you can ask it to play songs, artists and playlists.';
    c.modResults.INIntentsSupported = ['INPlayMediaIntent'];
    // Read by SiriMediaModule: Intents APIs (INVocabulary) throw an uncatchable ObjC exception without the entitlement.
    c.modResults.SangeetSiriEntitled = entitlement;
    return c;
  });
  if (entitlement) {
    config = withEntitlementsPlist(config, (c) => {
      c.modResults['com.apple.developer.siri'] = true;
      return c;
    });
  }
  config = withAppDelegate(config, (c) => {
    if (c.modResults.language !== 'swift') return c;
    // Always the last block of the file: replaced, so an incremental prebuild picks up changes.
    c.modResults.contents = `${c.modResults.contents.split(MARK)[0].trimEnd()}\n${SNIPPET}`;
    return c;
  });
  config = withAppSource(config, SHORTCUTS_FILE);
  if (entitlement) config = withAppSource(config, INTENTS_FILE);
  return config;
};
