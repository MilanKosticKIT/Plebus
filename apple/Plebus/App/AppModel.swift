import Foundation
import Observation
import PlebusKit
import QuartzCore
import SwiftUI
import UIKit

/// The app's state: what the core last said, and the one way back into it (`send`).
@MainActor
@Observable
final class AppModel {
    var view: AppView?
    var scene: SceneView?
    var terrain: TerrainView?
    var art: ArtCatalog?
    var coreError: String?
    /// False while a new map paints its coast; the map stays covered until then (Auftrag 38).
    var mapReady = true
    /// The last camera command of the core; the map acts on a new `seq`.
    var camera: CameraCommand?
    /// The server this app talks to (hidden switch: long press on the version text); `offline`
    /// is the app's own server (#108), chosen with "Play offline".
    private(set) var server: ServerChoice
    /// The app is in the foreground; in the background the map and the tick stand still (#102).
    private(set) var active = true

    @ObservationIgnored private var driver: GameDriver?
    @ObservationIgnored private var bridge: JSCoreBridge?
    /// The app's own game server while playing offline (#108).
    @ObservationIgnored private var localHost: LocalServerHost?
    @ObservationIgnored private var timer: Timer?
    @ObservationIgnored private let sessions = SessionStore(UserDefaultsStore())
    @ObservationIgnored private let lightImpact = UIImpactFeedbackGenerator(style: .light)
    @ObservationIgnored private let notification = UINotificationFeedbackGenerator()

    /// The core's clock: milliseconds, monotonic (like `performance.now()`).
    static func now() -> Double { CACurrentMediaTime() * 1000 }

    /// The value after a launch argument, e.g. `-plebus.game g3` (App Store screenshots, #101).
    static func launchArgument(_ name: String) -> String? {
        let args = ProcessInfo.processInfo.arguments
        guard let index = args.firstIndex(of: name), index + 1 < args.count else { return nil }
        return args[index + 1]
    }

    /// Duration of the last core call, for nerd mode.
    var lastCoreCallMs: Double { bridge?.lastCallMs ?? 0 }

    init() {
        server = sessions.server
        // UI tests pick the server: launch argument `-plebus.server dev`.
        if let index = ProcessInfo.processInfo.arguments.firstIndex(of: "-plebus.server"),
           index + 1 < ProcessInfo.processInfo.arguments.count,
           let choice = ServerChoice(rawValue: ProcessInfo.processInfo.arguments[index + 1]) {
            server = choice
        }
        start()
    }

    /// Checks against a local server with a prepared game (debug builds only):
    /// launch argument `-plebus.url ws://localhost:8090/ws`.
    private static var urlOverride: URL? {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if let index = args.firstIndex(of: "-plebus.url"), index + 1 < args.count {
            return URL(string: args[index + 1])
        }
        #endif
        return nil
    }

    private func start() {
        do {
            let bridge = try JSCoreBridge()
            self.bridge = bridge
            let connection: GameConnection
            if server == .offline {
                let host = try makeLocalHost()
                connection = GameConnection(url: ServerConfig.url(.offline), makeTransport: { LocalServerTransport(host: host) })
            } else {
                localHost = nil
                connection = GameConnection(url: AppModel.urlOverride ?? ServerConfig.url(server), makeTransport: { URLSessionWebSocketTransport() })
            }
            let driver = GameDriver(bridge: bridge, sessions: sessions, connection: connection, clock: AppModel.now)
            driver.onView = { [weak self] view in
                // Key hints ({key} parts) only with a hardware keyboard (#98).
                RichText.showKeys = view.keyboard
                self?.announceToasts(view.toasts)
                self?.view = view
                // The ambient track (#37): on while the sound is on and the app is active.
                AmbientPlayer.shared.update(soundOn: view.sound, active: self?.active ?? false)
            }
            driver.onScene = { [weak self] in self?.scene = $0 }
            driver.onTerrain = { [weak self] in self?.terrain = $0 }
            driver.onHaptic = { [weak self] in self?.play($0) }
            driver.onCamera = { [weak self] in self?.camera = $0 }
            driver.onOpen = { url in UIApplication.shared.open(url) }
            driver.onServer = { [weak self] target in
                // After the core call that asked for it has finished: the driver is replaced.
                DispatchQueue.main.async { self?.switchServer(to: target == .offline ? .offline : self?.sessions.onlineServer ?? .prod) }
            }
            driver.onError = { [weak self] error in
                Log.core.error("core error: \(String(describing: error), privacy: .public)")
                self?.coreError = "\(error)"
            }
            self.driver = driver
            let catalog = try bridge.art()
            art = catalog
            ArtStore.shared.catalog = catalog
            // "2.0.0-dev.257" like the browser (apple/scripts/version.ts); the plain version as fallback.
            let info = Bundle.main.infoDictionary
            let version = (info?["PlebusVersionLabel"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? info?["CFBundleShortVersionString"] as? String ?? "0"
            driver.start(version: version, randomSeed: Int.random(in: 0..<1_000_000), epochMs: Date().timeIntervalSince1970 * 1000, keyboard: KeyboardWatcher.shared.present, storeGame: AppModel.launchArgument("-plebus.game"))
            KeyboardWatcher.shared.onChange = { [weak self] present in self?.keyboard(present: present) }
            // Game keys whatever has the focus (Auftrag 36); only while a game is on screen.
            PlebusApplication.keyHandler = { [weak self] name in
                guard let self, self.view?.screen == .game else { return false }
                self.key(name)
                return true
            }
            // #102: no network → no tries, back → at once; memory warning → drop cached art.
            // The app's own server needs no network.
            if server.isOnline { connection.setReachable(SystemWatcher.shared.reachable) }
            SystemWatcher.shared.onReachable = { [weak self] ok in
                Log.net.log("network \(ok ? "back" : "gone", privacy: .public)")
                guard let self, self.server.isOnline else { return }
                self.driver?.connection.setReachable(ok)
            }
            SystemWatcher.shared.onMemoryWarning = { [weak self] in self?.memoryWarning() }
            startTimer()
        } catch {
            coreError = "\(error)"
        }
    }

    /// The app's own server (#108), kept while playing offline; its files in Documents/saves and
    /// Documents/running.
    private func makeLocalHost() throws -> LocalServerHost {
        if let localHost { return localHost }
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let host = try LocalServerHost(bridge: JSLocalServer(), files: FileSaveStore(root: documents), clock: AppModel.now)
        host.onLog = { line in Log.server.log("\(line, privacy: .public)") }
        host.onError = { error in Log.server.error("\(String(describing: error), privacy: .public)") }
        host.setActive(active)
        localHost = host
        return host
    }

    /// Switches between prod, dev and the app's own server; starts over with that server's sessions.
    func switchServer(to choice: ServerChoice) {
        guard choice != server else { return }
        sessions.server = choice
        server = choice
        timer?.invalidate()
        driver?.connection.close()
        driver = nil
        // Leaving offline play: the running games are written before the server goes.
        localHost?.saveAll()
        localHost = nil
        view = nil
        scene = nil
        terrain = nil
        start()
    }

    // MARK: - Into the core

    /// The one entry point of every button: `Button { model.send(button.action) }`.
    func send(_ action: JSONValue) {
        driver?.send(action)
    }

    /// `pointer`: a mouse/trackpad click, which builds at once like the browser's mouse click.
    func tapCell(x: Int, y: Int, pointer: Bool = false) {
        var event: [String: JSONValue] = ["e": .string("tapCell"), "x": .number(Double(x)), "y": .number(Double(y))]
        if pointer { event["pointer"] = .bool(true) }
        send(.object(event))
    }

    // MARK: - Keyboard and pointer (#98)

    /// The mouse/trackpad pointer moved onto a cell (main.ts onHover).
    func hoverCell(x: Int, y: Int) {
        send(.object(["e": .string("hoverCell"), "x": .number(Double(x)), "y": .number(Double(y))]))
    }

    /// The pointer left the map.
    func hoverEnd() {
        send(.object(["e": .string("hoverEnd")]))
    }

    /// A hardware key, named like the browser's `KeyboardEvent.key`.
    func key(_ name: String) {
        send(.object(["e": .string("key"), "key": .string(name)]))
    }

    /// A hardware keyboard connected or went away.
    func keyboard(present: Bool) {
        send(.object(["e": .string("keyboard"), "present": .bool(present)]))
    }

    func pressCell(x: Int, y: Int) {
        send(.object(["e": .string("pressCell"), "x": .number(Double(x)), "y": .number(Double(y))]))
    }

    func pressEnd() {
        send(.object(["e": .string("pressEnd")]))
    }

    /// A right click on the map (Auftrag 37): the browser's onCancel, not the Esc cascade.
    func rightClick() {
        send(.object(["e": .string("rightClick")]))
    }

    func cancel() {
        send(.object(["e": .string("cancel")]))
    }

    /// A local zoom of the map's +/− buttons (`ZOOM_STEP` around the screen centre, never via
    /// the core); the map acts on a new `seq`.
    struct LocalZoom: Equatable {
        let factor: Double
        let seq: Int
    }

    var localZoom: LocalZoom?

    /// Where the map camera is, published by the map at gesture ends and after camera commands
    /// (not every frame): the tooltip uses it to sit over its cell.
    var mapCamera = MapCamera()

    func zoom(by factor: Double) {
        localZoom = LocalZoom(factor: factor, seq: (localZoom?.seq ?? 0) + 1)
    }

    /// A text field changed; `commit` when it is left or return is pressed. `key` names the good
    /// for `reserve`, `autoSellKeep` and `autoSellMax`.
    func input(field: String, value: String, commit: Bool = false, key: String? = nil) {
        var event: [String: JSONValue] = ["e": .string("input"), "field": .string(field), "value": .string(value)]
        if commit { event["commit"] = .bool(true) }
        if let key { event["key"] = .string(key) }
        send(.object(event))
    }

    /// Render numbers of the map, once a second (nerd mode).
    func nerdClient(fps: Double, frameMs: Double, nodes: Int, drawCalls: Int?) {
        var event: [String: JSONValue] = [
            "e": .string("nerdClient"), "fps": .number(fps), "frameMs": .number(frameMs),
            "nodes": .number(Double(nodes)), "jsMs": .number(lastCoreCallMs),
        ]
        if let drawCalls { event["drawCalls"] = .number(Double(drawCalls)) }
        // Rolling averages per measured part (#103).
        event["parts"] = .object(Measure.averages().mapValues { .number(($0 * 100).rounded() / 100) })
        send(.object(event))
    }

    /// Scene phase (#102): in the background the tick stops and the map pauses; back in the
    /// foreground the connection tries at once if it was waiting, and view and scene are
    /// pulled fresh.
    func setActive(_ active: Bool) {
        guard active != self.active else { return }
        self.active = active
        driver?.setActive(active)
        // Offline games stand still in the background and are saved (#108).
        localHost?.setActive(active)
        AmbientPlayer.shared.update(soundOn: view?.sound ?? false, active: active)
        if active {
            startTimer()
            driver?.refresh()
        } else {
            timer?.invalidate()
            timer = nil
        }
    }

    private func startTimer() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.driver?.tick() }
        }
    }

    /// VoiceOver reads each new toast once (#100).
    @ObservationIgnored private var announcedToast = -1

    private func announceToasts(_ toasts: [Toast]) {
        for toast in toasts where toast.id > announcedToast {
            announcedToast = toast.id
            if UIAccessibility.isVoiceOverRunning {
                UIAccessibility.post(notification: .announcement, argument: toast.text)
            }
        }
    }

    private func memoryWarning() {
        Log.ui.warning("memory warning: dropping cached art")
        ArtStore.shared.dropCaches()
        send(.object(["e": .string("memoryWarning")]))
    }

    // MARK: - Camera restoration (#102)

    /// The map camera of the last game, so a cold start in the same game puts it back.
    private static let cameraKey = "plebus.camera"

    func saveCamera(_ camera: MapCamera) {
        guard let key = terrain?.key else { return }
        UserDefaults.standard.set(["key": key, "zoom": camera.zoom, "cx": camera.cx, "cy": camera.cy], forKey: Self.cameraKey)
    }

    func savedCamera(for terrainKey: String) -> MapCamera? {
        guard let d = UserDefaults.standard.dictionary(forKey: Self.cameraKey), d["key"] as? String == terrainKey,
              let zoom = d["zoom"] as? Double, let cx = d["cx"] as? Double, let cy = d["cy"] as? Double else { return nil }
        return MapCamera(zoom: zoom, cx: cx, cy: cy)
    }

    // MARK: - Haptics

    private func play(_ haptic: Haptic) {
        switch haptic {
        case .light: lightImpact.impactOccurred()
        case .success: notification.notificationOccurred(.success)
        case .warning: notification.notificationOccurred(.warning)
        case .error: notification.notificationOccurred(.error)
        case .unknown: break
        }
    }
}

/// The map camera as the HUD sees it (AppModel.mapCamera).
struct MapCamera: Equatable {
    var zoom = 0.75
    /// The camera centre (= the map view's centre) in cells.
    var cx = 0.0
    var cy = 0.0

    /// Screen point of a cell position in a map view of `size` (1 cell = 32 pt × zoom).
    func screenPoint(cellX: Double, cellY: Double, in size: CGSize) -> CGPoint {
        CGPoint(
            x: Double(size.width) / 2 + (cellX - cx) * 32 * zoom,
            y: Double(size.height) / 2 + (cellY - cy) * 32 * zoom)
    }
}
