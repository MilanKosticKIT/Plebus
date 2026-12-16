# 03 · PlebusKit: connection, sessions, view types, contract tests (#79)

## Goal
A Swift package with **Foundation only** (builds and tests on Linux and Apple platforms) that
contains everything of the app that is not UI: the WebSocket connection with the browser's
reconnect behaviour, session persistence, the bridge protocol to the core, and the Codable
mirror of `apple/core/src/view.ts`, proven by decoding the core's fixtures.

## Files (`apple/PlebusKit/Sources/PlebusKit/`)

### `Net/Backoff.swift`
Port of `client/src/backoff.ts` (`reconnectDelay(attempt, restart)`), same numbers. Test with
the same cases as `client/test/reconnect.test.ts`.

### `Net/ServerConfig.swift`
```swift
public enum ServerChoice: String, Codable, CaseIterable { case prod, dev }
public struct ServerConfig {
  public static func url(_ c: ServerChoice) -> URL   // wss://plebus.milan-kostic.ch/ws, wss://plebus-dev.milan-kostic.ch/ws
  public static func encyclopedia(_ c: ServerChoice, page: String?) -> URL  // https://…/manual/<page or index.html>
}
```

### `Net/WebSocketTransport.swift`
```swift
public protocol WebSocketTransport: AnyObject {
  var onOpen: (() -> Void)? { get set }
  var onText: ((String) -> Void)? { get set }
  var onClose: ((_ code: Int) -> Void)? { get set }
  func connect(to url: URL)
  func send(_ text: String)
  func close()
}
```
`URLSessionWebSocketTransport` implements it with `URLSessionWebSocketTask` (receive loop that
re-arms after every message; on error/close call `onClose` once with the close code, 1006 if
unknown). Guard with `#if canImport(FoundationNetworking) import FoundationNetworking #endif`.
If `URLSessionWebSocketTask` is not available on the Linux toolchain, wrap the class in
`#if !os(Linux)` and test only through a fake.

### `Net/GameConnection.swift`
Port of `client/src/net.ts` `Connection`:
- `connect()`, `send(_ json: String)` (drops when not open, like the browser), `onMessage(String)`,
  `onStatus(Bool)`, `onLost()`, `onRaw(Int)` (characters, for nerd mode).
- Reconnect with `Backoff` after a close; close code **1012** = service restart.
- **App lifecycle instead of `visibilitychange`**: `setActive(false)` (scene phase background)
  closes nothing but stops retrying; `setActive(true)` reconnects at once if waiting — exactly
  the `document.hidden` logic of `net.ts`. (iOS suspends sockets in the background anyway.)
- Timer via an injectable `Scheduler` protocol (`after(seconds:_:) -> Cancellable`) so tests run
  without waiting; the default uses `DispatchQueue.main.asyncAfter`.

### `Store/KeyValueStore.swift`, `Store/SessionStore.swift`
`KeyValueStore` protocol (`data(forKey:)`, `set(_:forKey:)`) with a `UserDefaults` and an
in-memory implementation. `SessionStore` applies the core's `store` ops and gives the core its
`init` data: known sessions, current session, nerd flag, build bar open flag, server choice.
Keys: `plebus.known`, `plebus.current`, `plebus.nerd`, `plebus.buildbar`, `plebus.server`.

### `Core/JSONValue.swift`
A `Codable` enum (`null`, `bool`, `number(Double)`, `string`, `array`, `object`) to carry
pass-through JSON such as `Button.action` and `Output.send` entries without modelling them.
`func jsonString() -> String` for sending.

### `Core/CoreBridge.swift`
```swift
public protocol CoreBridge: AnyObject {
  func create(_ initJSON: String) throws
  func server(_ raw: String, now: Double) throws -> CoreOutput
  func event(_ event: JSONValue, now: Double) throws -> CoreOutput
  func connection(online: Bool, now: Double) throws -> CoreOutput
  func view(now: Double) throws -> AppView
  func scene() throws -> SceneView
  func terrain() throws -> TerrainView
  func art() throws -> ArtCatalog
}
public struct CoreOutput: Decodable { public let send: [JSONValue]; public let store: [StoreOp]?; public let haptic: String?; public let open: OpenURL?; public let camera: CameraCommand?; public let viewChanged: Bool; public let sceneChanged: Bool }
```
(Exact fields = `apple/core/src/view.ts`; keep them identical.)

### `Core/GameDriver.swift`
The small glue that is the same for every UI: owns a `GameConnection`, a `CoreBridge`, a
`SessionStore`; feeds messages/events/status into the bridge, sends `Output.send`, applies
`store`, and exposes callbacks `onView(AppView)`, `onScene(SceneView)`, `onTerrain(TerrainView)`,
`onHaptic(String)`, `onCamera(CameraCommand)`, `onOpen(URL)`. Pulls `view()` only when
`viewChanged`, `scene()` only when `sceneChanged`, `terrain()` after a `map` message changed
the game. A `tick()` method (called ~4×/s by the app) forwards `{e:'tick'}`.
Testable on Linux with a fake bridge and a fake transport.

### `View/*.swift`
One Swift file per group of view types, mirroring `apple/core/src/view.ts` exactly:
`Rich.swift` (enum `Part` with a custom `init(from:)` that looks at which key is present),
`AppView.swift`, `Menus.swift`, `Hud.swift`, `Panel.swift`, `Research.swift`, `Market.swift`,
`Stats.swift`, `Nerd.swift`, `Scene.swift`, `Terrain.swift`, `Art.swift`. All `Decodable,
Equatable`; enums for closed string sets (`Tone`, `Screen`, overlay, …) with an `unknown`
fallback case so a newer server/core value never crashes decoding.

## Tests (`apple/PlebusKit/Tests/PlebusKitTests/`)
- `BackoffTests`, `GameConnectionTests` (fake transport + fake scheduler: reconnects with the
  right delays, 1012 fast path, inactive → no retry, active → immediate connect, send dropped
  while closed).
- `SessionStoreTests` (store ops round trip).
- `FixtureTests`: decodes **every** file in `Fixtures/` into its type (by file name prefix:
  `appview-*` → `AppView`, `scene-*` → `SceneView`, `terrain-*` → `TerrainView`, `art*` →
  `ArtCatalog`, `output-*` → `CoreOutput`); re-encodes nothing, but asserts a few known values
  per fixture so an accidentally empty decode fails.
- `GameDriverTests` (fake bridge returning fixture JSON).

## Done when
`swift build && swift test` green on Linux (or noted in STATUS.md that no toolchain was
available, with the code reviewed twice), all fixtures decode.
