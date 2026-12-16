# 01 · Skeleton: folders, XcodeGen spec, configs, README (#77)

## Goal
The folder structure of PLAN §2 exists, `xcodegen` on the Mac turns `apple/project.yml` into a
working Xcode project with an app target, a UI-test target and the local `PlebusKit` package,
and an empty app (dark screen with "Plebus" and the version) builds and runs.

## Deliverables

### `apple/project.yml`
```yaml
name: Plebus
options:
  bundleIdPrefix: ch.milan-kostic
  deploymentTarget:
    iOS: "18.0"
  createIntermediateGroups: true
  generateEmptyDirectories: true
configFiles:
  Debug: Config/Base.xcconfig
  Release: Config/Base.xcconfig
packages:
  PlebusKit:
    path: PlebusKit
targets:
  Plebus:
    type: application
    platform: iOS
    sources:
      - path: Plebus
        excludes: ["Resources/Assets.xcassets/README.md"]
      - path: ../client/src/assets        # the browser's painted art, single source
        type: folder                       # → Plebus.app/assets/*.webp
        buildPhase: resources
    dependencies:
      - package: PlebusKit
      - sdk: JavaScriptCore.framework
      - sdk: SpriteKit.framework
      - sdk: WebKit.framework
    info:
      path: Plebus/Info.plist
      properties:
        CFBundleDisplayName: Plebus
        CFBundleShortVersionString: "$(MARKETING_VERSION)"
        CFBundleVersion: "$(CURRENT_PROJECT_VERSION)"
        UILaunchScreen:
          UIColorName: LaunchBackground
        UISupportedInterfaceOrientations:
          - UIInterfaceOrientationPortrait
          - UIInterfaceOrientationLandscapeLeft
          - UIInterfaceOrientationLandscapeRight
        UIRequiresFullScreen: true
        UIStatusBarHidden: false
        UIUserInterfaceStyle: Dark
        ITSAppUsesNonExemptEncryption: false
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: ch.milan-kostic.plebus
        TARGETED_DEVICE_FAMILY: "1"
        SWIFT_VERSION: "5.0"
        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon
        ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME: AccentColor
        ENABLE_PREVIEWS: YES
  PlebusUITests:
    type: bundle.ui-testing
    platform: iOS
    sources: [PlebusUITests]
    dependencies:
      - target: Plebus
    settings:
      base:
        TEST_TARGET_NAME: Plebus
        SWIFT_VERSION: "5.0"
schemes:
  Plebus:
    build:
      targets:
        Plebus: all
        PlebusUITests: [test]
    run:
      config: Debug
    test:
      config: Debug
      targets: [PlebusUITests]
```
(If a key turns out wrong on the Mac tonight, fix it there; keep this file the source.)

### `apple/Config/Base.xcconfig`
```
MARKETING_VERSION = 1.8.1
CURRENT_PROJECT_VERSION = 1
SWIFT_VERSION = 5.0
IPHONEOS_DEPLOYMENT_TARGET = 18.0
CODE_SIGN_STYLE = Automatic
#include? "Local.xcconfig"
```
`MARKETING_VERSION` follows `package.json` (the browser version the app matches).

### `apple/Config/Local.xcconfig.example`
```
// Copy to Local.xcconfig (git-ignored) and fill in.
DEVELOPMENT_TEAM = XXXXXXXXXX
```

### `apple/README.md` (English)
How to build on a Mac, step by step:
1. `brew install xcodegen` (once).
2. `cp apple/Config/Local.xcconfig.example apple/Config/Local.xcconfig`, set the team id
   (Xcode → Settings → Accounts, or developer.apple.com → Membership).
3. `cd apple && xcodegen && open Plebus.xcodeproj`.
4. Scheme Plebus, destination iPhone 17 Pro Max (simulator) or the connected iPhone; Run.
5. Command line: `xcodebuild -project apple/Plebus.xcodeproj -scheme Plebus -destination
   'platform=iOS Simulator,name=iPhone 17 Pro Max' build`.
6. After changing `apple/core`: `npm run build:core` (needs Node; the bundle is committed, so
   only needed when the core changed).
Plus a short architecture paragraph pointing to PLAN.md.

### Minimal app sources (so the skeleton builds)
- `Plebus/App/PlebusApp.swift`: `@main struct PlebusApp: App` with a `WindowGroup` showing
  `RootView()`, `.preferredColorScheme(.dark)`.
- `Plebus/App/RootView.swift`: for now a `ZStack` with `Color(hex: 0x0b1220)` and "Plebus" +
  version from `Bundle.main.infoDictionary["CFBundleShortVersionString"]`.
- `Plebus/UI/Theme.swift`: the colour tokens of PLAN §6 as `extension Color` (`.plebusBg`,
  `.plebusGlass`, `.plebusText`, `.plebusMuted`, `.plebusAccent`, `.plebusGood`,
  `.plebusBad`), `Color(hex:)` and `Color(css: "#rrggbb")` initialisers, `Theme.gap = 12`,
  `Theme.radius = 14`.
- `Plebus/Resources/Assets.xcassets/` with `Contents.json`, `AppIcon.appiconset/Contents.json`
  (single 1024 universal entry; image added in task 15), `AccentColor.colorset` (#38bdf8),
  `LaunchBackground.colorset` (#0b1220). Write the JSON by hand (format below).
- `PlebusUITests/LaunchTests.swift`: launches the app and asserts the text "Plebus" exists.
- `PlebusKit/Package.swift` + one source file + one test (task 03 fills it):
  ```swift
  // swift-tools-version: 5.10
  import PackageDescription
  let package = Package(
    name: "PlebusKit",
    platforms: [.iOS(.v18), .macOS(.v15)],
    products: [.library(name: "PlebusKit", targets: ["PlebusKit"])],
    targets: [
      .target(name: "PlebusKit"),
      .testTarget(name: "PlebusKitTests", dependencies: ["PlebusKit"], resources: [.copy("Fixtures")]),
    ]
  )
  ```

Asset catalog JSON formats (Xcode accepts hand-written ones):
```json
// Assets.xcassets/Contents.json
{ "info" : { "author" : "xcode", "version" : 1 } }
// AccentColor.colorset/Contents.json
{ "colors" : [ { "color" : { "color-space" : "srgb", "components" : { "red" : "0.220", "green" : "0.741", "blue" : "0.973", "alpha" : "1.000" } }, "idiom" : "universal" } ], "info" : { "author" : "xcode", "version" : 1 } }
// AppIcon.appiconset/Contents.json
{ "images" : [ { "idiom" : "universal", "platform" : "ios", "size" : "1024x1024" } ], "info" : { "author" : "xcode", "version" : 1 } }
```

### Repository changes
- `.gitignore`: lines from PLAN §2.
- `apple/STATUS.md` exists (already there) — tick 01 as `[~]` (not built yet).

## Done when
- All files exist, YAML is valid (`python3 -c 'import yaml,sys; yaml.safe_load(open("apple/project.yml"))'`
  or `npx yaml`), JSON files are valid.
- On the Mac (tonight): `xcodegen` succeeds and the app shows the dark screen with "Plebus 1.8.1".
