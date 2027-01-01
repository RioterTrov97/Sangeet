const fs = require('fs');
const path = require('path');
const { withInfoPlist, withEntitlementsPlist, withDangerousMod, withXcodeProject, IOSConfig } = require('@expo/config-plugins');

const TARGET = 'SangeetWidgets';
const INTENTS = 'SangeetWidgetIntents.swift';
const SOURCES = ['SangeetWidgets.swift', INTENTS];
const FONTS = ['500Medium/Figtree_500Medium.ttf', '700Bold/Figtree_700Bold.ttf'];

const plist = (body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${body}
</dict>
</plist>
`;

const infoPlist = (group) => plist(`  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleDisplayName</key><string>Sangeet</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key><string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key><string>$(CURRENT_PROJECT_VERSION)</string>
  <key>NSExtension</key><dict><key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string></dict>
  <key>SangeetAppGroup</key><string>${group}</string>
  <key>UIAppFonts</key><array>${FONTS.map((f) => `<string>${path.basename(f)}</string>`).join('')}</array>`);

const entitlements = (group) => plist(`  <key>com.apple.security.application-groups</key><array><string>${group}</string></array>`);

/** Adds the extension target once; later prebuilds only refresh its build settings. */
function addTarget(project, { projectName, bundleId, version, teamId }) {
  const id = `${bundleId}.widgets`;
  let target = project.pbxTargetByName(TARGET) || project.pbxTargetByName(`"${TARGET}"`);
  if (!target) {
    // addTarget() silently skips the dependency when the project has no such sections yet.
    project.hash.project.objects.PBXTargetDependency ??= {};
    project.hash.project.objects.PBXContainerItemProxy ??= {};
    const added = project.addTarget(TARGET, 'app_extension', TARGET, id);
    target = added.pbxNativeTarget;
    const group = project.addPbxGroup([], TARGET, TARGET);
    project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);
    project.addBuildPhase([], 'PBXSourcesBuildPhase', 'Sources', added.uuid);
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', added.uuid);
    project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', added.uuid);
    for (const file of SOURCES) project.addSourceFile(file, { target: added.uuid }, group.uuid);
    for (const font of FONTS) {
      // addResourceFile() needs a "Resources" group, which Expo projects do not have.
      const file = project.addFile(path.basename(font), group.uuid, { target: added.uuid, lastKnownFileType: 'file' });
      file.uuid = project.generateUuid();
      file.target = added.uuid;
      project.addToPbxBuildFileSection(file);
      project.addToPbxResourcesBuildPhase(file);
    }
    // The app compiles the button intents too: iOS runs them there.
    IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath: `${projectName}/${INTENTS}`, groupName: projectName, project });
  }
  const list = project.pbxXCConfigurationList()[target.buildConfigurationList];
  for (const { value } of list.buildConfigurations) {
    Object.assign(project.pbxXCBuildConfigurationSection()[value].buildSettings, {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CLANG_ENABLE_MODULES: 'YES',
      CODE_SIGN_ENTITLEMENTS: `${TARGET}/${TARGET}.entitlements`,
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: '1',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `${TARGET}/Info.plist`,
      IPHONEOS_DEPLOYMENT_TARGET: '17.0',
      MARKETING_VERSION: version,
      PRODUCT_BUNDLE_IDENTIFIER: `"${id}"`,
      SWIFT_ACTIVE_COMPILATION_CONDITIONS: 'SANGEET_WIDGET',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1"',
      ...(teamId ? { DEVELOPMENT_TEAM: teamId } : {}),
    });
  }
}

/**
 * Home Screen widgets: the SangeetWidgets extension (widget/), an App Group shared with the app, and the button intents in the
 * app target. SANGEET_WIDGETS=0 or SANGEET_FREE_TEAM=1 builds without them.
 */
module.exports = function withHomeWidgets(config) {
  if (process.env.SANGEET_WIDGETS === '0' || process.env.SANGEET_FREE_TEAM === '1') return config;
  const bundleId = config.ios.bundleIdentifier;
  const group = `group.${bundleId}`;
  config = withInfoPlist(config, (c) => {
    c.modResults.SangeetAppGroup = group;
    return c;
  });
  config = withEntitlementsPlist(config, (c) => {
    c.modResults['com.apple.security.application-groups'] = [group];
    return c;
  });
  config = withDangerousMod(config, ['ios', (c) => {
    const { platformProjectRoot: ios, projectRoot, projectName } = c.modRequest;
    const dir = path.join(ios, TARGET);
    fs.mkdirSync(dir, { recursive: true });
    for (const file of SOURCES) fs.copyFileSync(path.join(__dirname, 'widget', file), path.join(dir, file));
    for (const font of FONTS) fs.copyFileSync(path.join(projectRoot, 'node_modules/@expo-google-fonts/figtree', font), path.join(dir, path.basename(font)));
    fs.writeFileSync(path.join(dir, 'Info.plist'), infoPlist(group));
    fs.writeFileSync(path.join(dir, `${TARGET}.entitlements`), entitlements(group));
    fs.copyFileSync(path.join(__dirname, 'widget', INTENTS), path.join(ios, projectName, INTENTS));
    return c;
  }]);
  return withXcodeProject(config, (c) => {
    addTarget(c.modResults, { projectName: c.modRequest.projectName, bundleId, version: c.version, teamId: c.ios.appleTeamId });
    return c;
  });
};
module.exports.addTarget = addTarget;
