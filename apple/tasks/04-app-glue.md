# 04 · App glue: JavaScriptCore bridge, AppModel, RootView (#80)

## Goal
The app loads `plebus-core.js` into a `JSContext`, drives it through `PlebusKit.GameDriver`,
and shows the screen the core asks for. After this task the app connects to the server and
shows the raw main menu (task 05 makes it pretty).

## Files (`apple/Plebus/`)

### `Bridge/JSCoreBridge.swift` (implements `PlebusKit.CoreBridge`)
- `init()`: `JSContext()`, set `exceptionHandler` to record the last exception (message +
  `stack`) and `print` it; install a `console` object (`log`/`warn`/`error` → `print` with a
  `[core]` prefix) **before** evaluating the bundle; evaluate
  `Bundle.main.url(forResource: "plebus-core", withExtension: "js")` with `sourceURL` set so
  stack traces show file/line.
- Fetch `PlebusCore` once: `context.objectForKeyedSubscript("PlebusCore")`; call functions via
  `invokeMethod(_:withArguments:)`. Arguments: strings and numbers only (JSON strings for
  objects). Every call returns a JSON string → decode with `JSONDecoder` into the PlebusKit
  types. After each call check the recorded exception → throw `CoreError.js(message, stack)`.
- All calls on the main thread (`@MainActor` class). Measure call time; expose
  `lastCallMs` for nerd mode.

### `App/AppModel.swift`
`@MainActor @Observable final class AppModel`:
- `var view: AppView?`, `var scene: SceneView?`, `var terrain: TerrainView?`,
  `var art: ArtCatalog?`, `var coreError: String?`.
- Owns `GameDriver` (with `URLSessionWebSocketTransport`, `JSCoreBridge`,
  `SessionStore(UserDefaults.standard)`), wires its callbacks to the properties above.
- `func send(_ action: JSONValue)` → `driver.event(action)` — the one entry point every
  SwiftUI button uses (`Button { model.send(button.action) }`).
- `func tapCell(x:y:)`, `pressCell(x:y:)`, `pressEnd()`, `cancel()`, `input(field:value:)`.
- A `Timer` (0.25 s) for `driver.tick()`; `scenePhase` changes → `driver.setActive(_:)`.
- Haptics: map `light|success|warning|error` to `UIImpactFeedbackGenerator(style: .light)` /
  `UINotificationFeedbackGenerator`.
- Camera commands are forwarded to the map (task 06) through a `PassthroughSubject`-free
  simple callback or an `@Observable` `cameraCommand` with a sequence number.
- `open` URLs: `UIApplication.shared.open` (external links only; the encyclopedia uses
  `view.help`).

### `App/RootView.swift`
```swift
struct RootView: View {
  @State var model = AppModel()
  var body: some View {
    ZStack {
      Color.plebusBg.ignoresSafeArea()
      if let view = model.view {
        switch view.screen {
        case .main: MainMenuView(model: model, view: view.mainMenu!)
        case .newgame: NewGameView(…)
        case .load: LoadView(…)
        case .login: LoginView(…)
        case .game: GameView(model: model, view: view)
        default: EmptyView()
        }
        overlays (menu, stats, research, market, help, victory) as full-screen sheets/ZStack layers
        ToastsView(toasts: view.toasts)
        if view.offline { OfflineBanner() }
      } else if let error = model.coreError { CoreErrorView(error) }   // shows the JS error text
    }
    .preferredColorScheme(.dark)
  }
}
```
Until tasks 05–14 exist, each screen may be a placeholder that lists its buttons generically
(`ForEach(buttons) { Button(…) }`) — that already makes the app usable for a first test.

### `UI/RichTextView.swift`
Renders `Rich` as one SwiftUI `Text` by concatenation: text parts (bold/tone colour), good
icons as `Text(Image(uiImage: icon).renderingMode(.original))` scaled to the font's cap height
(see task 15 for the icons; until then a coloured SF Symbol `circle.fill`), people icon, dots
(`●` in colour), countdowns (`TimelineView(.periodic(from: .now, by: 0.25))` for the
seconds — or recompute from a `now` the parent passes in), `{key}` parts omitted.

### `UI/Glass.swift`
`.glass()` view modifier: `background(.ultraThinMaterial)`, overlay of `Color.plebusGlass`,
1 pt border `rgba(148,163,184,0.18)`, corner radius 14 — the browser's `.glass` class.

## Done when (on the Mac)
App starts, connects to prod, the main menu placeholder lists the running games; a JS error
in the core shows on screen instead of a white app.
