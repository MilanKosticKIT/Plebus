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
    /// The last camera command of the core; the map acts on a new `seq`.
    var camera: CameraCommand?
    /// The server this app talks to (hidden switch: long press on the version text).
    private(set) var server: ServerChoice

    @ObservationIgnored private var driver: GameDriver?
    @ObservationIgnored private var bridge: JSCoreBridge?
    @ObservationIgnored private var timer: Timer?
    @ObservationIgnored private let sessions = SessionStore(UserDefaultsStore())
    @ObservationIgnored private let lightImpact = UIImpactFeedbackGenerator(style: .light)
    @ObservationIgnored private let notification = UINotificationFeedbackGenerator()

    /// The core's clock: milliseconds, monotonic (like `performance.now()`).
    static func now() -> Double { CACurrentMediaTime() * 1000 }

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
            let connection = GameConnection(url: AppModel.urlOverride ?? ServerConfig.url(server), makeTransport: { URLSessionWebSocketTransport() })
            let driver = GameDriver(bridge: bridge, sessions: sessions, connection: connection, clock: AppModel.now)
            driver.onView = { [weak self] in self?.view = $0 }
            driver.onScene = { [weak self] in self?.scene = $0 }
            driver.onTerrain = { [weak self] in self?.terrain = $0 }
            driver.onHaptic = { [weak self] in self?.play($0) }
            driver.onCamera = { [weak self] in self?.camera = $0 }
            driver.onOpen = { url in UIApplication.shared.open(url) }
            driver.onError = { [weak self] error in
                print("[app] core error: \(error)")
                self?.coreError = "\(error)"
            }
            self.driver = driver
            let catalog = try bridge.art()
            art = catalog
            ArtStore.shared.catalog = catalog
            // "2.0.0-dev.257" like the browser (apple/scripts/version.ts); the plain version as fallback.
            let info = Bundle.main.infoDictionary
            let version = (info?["PlebusVersionLabel"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? info?["CFBundleShortVersionString"] as? String ?? "0"
            driver.start(version: version, randomSeed: Int.random(in: 0..<1_000_000), epochMs: Date().timeIntervalSince1970 * 1000)
            timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated { self?.driver?.tick() }
            }
        } catch {
            coreError = "\(error)"
        }
    }

    /// Switches between prod and dev; starts over with the stored sessions.
    func switchServer(to choice: ServerChoice) {
        guard choice != server else { return }
        sessions.server = choice
        server = choice
        timer?.invalidate()
        driver?.connection.close()
        driver = nil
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

    func tapCell(x: Int, y: Int) {
        send(.object(["e": .string("tapCell"), "x": .number(Double(x)), "y": .number(Double(y))]))
    }

    func pressCell(x: Int, y: Int) {
        send(.object(["e": .string("pressCell"), "x": .number(Double(x)), "y": .number(Double(y))]))
    }

    func pressEnd() {
        send(.object(["e": .string("pressEnd")]))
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
        send(.object(event))
    }

    func setActive(_ active: Bool) {
        driver?.setActive(active)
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
