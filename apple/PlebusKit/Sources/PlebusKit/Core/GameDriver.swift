import Foundation

/// The glue that is the same for every UI: feeds server messages, events and the connection
/// status into the core, sends what the core wants sent, persists its store ops, and pulls the
/// view, scene and terrain only when they changed.
public final class GameDriver {
    public var onView: (AppView) -> Void = { _ in }
    public var onScene: (SceneView) -> Void = { _ in }
    public var onTerrain: (TerrainView) -> Void = { _ in }
    public var onHaptic: (Haptic) -> Void = { _ in }
    public var onCamera: (CameraCommand) -> Void = { _ in }
    public var onOpen: (URL) -> Void = { _ in }
    public var onError: (Error) -> Void = { _ in }

    public let bridge: CoreBridge
    public let sessions: SessionStore
    public let connection: GameConnection
    /// Monotonic milliseconds; the core's `now`.
    private let clock: () -> Double
    /// The last full scene, to merge the core's deltas into.
    public private(set) var scene: SceneView?

    public init(bridge: CoreBridge, sessions: SessionStore, connection: GameConnection, clock: @escaping () -> Double) {
        self.bridge = bridge
        self.sessions = sessions
        self.connection = connection
        self.clock = clock
        connection.onMessage = { [weak self] raw in self?.server(raw) }
        connection.onStatus = { [weak self] online in self?.status(online) }
    }

    /// Creates the core with the stored sessions, shows the first view and connects.
    public func start(version: String, randomSeed: Int, epochMs: Double, keyboard: Bool = false) {
        let data = sessions.initData(version: version, randomSeed: randomSeed, epochMs: epochMs, nowMs: clock(), keyboard: keyboard)
        do {
            try bridge.create(CoreJSON.encode(data))
            onView(try bridge.view(now: clock()))
        } catch {
            onError(error)
        }
        connection.connect()
    }

    /// A UI event, e.g. `button.action`.
    public func send(_ event: JSONValue) {
        run { try bridge.event(event, now: $0) }
    }

    /// Called about four times a second by the app (toasts, countdowns, nerd numbers).
    public func tick() {
        send(.object(["e": .string("tick")]))
    }

    public func setActive(_ active: Bool) {
        connection.setActive(active)
    }

    private func server(_ raw: String) {
        run { try bridge.server(raw, now: $0) }
    }

    private func status(_ online: Bool) {
        run { try bridge.connection(online: online, now: $0) }
    }

    private func run(_ call: (Double) throws -> CoreOutput) {
        let now = clock()
        do {
            try apply(call(now), now: now)
        } catch {
            onError(error)
        }
    }

    private func apply(_ out: CoreOutput, now: Double) throws {
        for msg in out.send { connection.send(msg.jsonString()) }
        for op in out.store { sessions.apply(op) }
        if out.terrainChanged {
            scene = nil
            onTerrain(try bridge.terrain())
        }
        if out.sceneChanged || out.terrainChanged {
            let next = try bridge.scene(known: scene?.versions).merged(over: scene)
            scene = next
            onScene(next)
        }
        if out.viewChanged { onView(try bridge.view(now: now)) }
        if let haptic = out.haptic { onHaptic(haptic) }
        if let camera = out.camera { onCamera(camera) }
        if let open = out.open, let url = URL(string: open.url) { onOpen(url) }
    }
}
