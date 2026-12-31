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
    factory.rootViewFactory.initializeReactHost(
      launchOptions: nil, bundleConfiguration: factory.bundleConfiguration,
      devMenuConfiguration: factory.devMenuConfiguration ?? RCTDevMenuConfiguration.default())
  }
}
`;

const INTENTS_FILE = 'SangeetAudioIntents.swift';

function withAudioIntents(config) {
  config = withDangerousMod(config, ['ios', (c) => {
    const dir = path.join(c.modRequest.platformProjectRoot, c.modRequest.projectName);
    fs.copyFileSync(path.join(__dirname, INTENTS_FILE), path.join(dir, INTENTS_FILE));
    return c;
  }]);
  return withXcodeProject(config, (c) => {
    const filepath = `${c.modRequest.projectName}/${INTENTS_FILE}`;
    if (!c.modResults.hasFile(filepath) && !c.modResults.hasFile(INTENTS_FILE)) {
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
 *  - SangeetAudioIntents.swift in the app target (with the entitlement): Siri audio search on iOS 27. App Intents are only
 *    found in the app target itself, so this file cannot live in the pod.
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
  if (entitlement) config = withAudioIntents(config);
  return config;
};
