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
    /// The core asks to switch servers (#108); the app starts over with the other transport.
    public var onServer: (ServerSwitch) -> Void = { _ in }
    public var onError: (Error) -> Void = { _ in }

    public let bridge: CoreBridge
    public let sessions: SessionStore
    public let connection: GameConnection
    /// Monotonic milliseconds; the core's `now`.
    private let clock: () -> Double
    /// The last full scene, to merge the core's deltas into.
    public private(set) var scene: SceneView?
    /// Core exceptions while handling server messages within `crashWindowMs` (#102).
    private var crashes: [Double] = []
    static let crashLimit = 3
    static let crashWindowMs = 10_000.0
    /// What `start` got, to create the core again after repeated exceptions.
    private var startArgs: (version: String, randomSeed: Int, epochMs: Double, keyboard: Bool)?
    /// Screenshot mode (#101): open this game at start, no nerd panel. Only for the first core.
    private var storeGame: String?
    /// How often the core was created again (nerd mode, tests).
    public private(set) var reloads = 0

    public init(bridge: CoreBridge, sessions: SessionStore, connection: GameConnection, clock: @escaping () -> Double) {
        self.bridge = bridge
        self.sessions = sessions
        self.connection = connection
        self.clock = clock
        connection.onMessage = { [weak self] raw in self?.server(raw) }
        connection.onStatus = { [weak self] online in self?.status(online) }
        connection.onRetry = { [weak self] seconds in
            self?.send(.object(["e": .string("reconnect"), "inMs": .number((seconds * 1000).rounded())]))
        }
    }

    /// Creates the core with the stored sessions, shows the first view and connects.
    /// `storeGame`: App Store screenshots (`-plebus.game <id>`): watch that game at once and
    /// keep nerd mode off.
    public func start(version: String, randomSeed: Int, epochMs: Double, keyboard: Bool = false, storeGame: String? = nil) {
        startArgs = (version, randomSeed, epochMs, keyboard)
        self.storeGame = storeGame
        create()
        connection.connect()
    }

    private func create() {
        guard let args = startArgs else { return }
        var data = sessions.initData(version: args.version, randomSeed: args.randomSeed, epochMs: args.epochMs, nowMs: clock(), keyboard: args.keyboard)
        if let game = storeGame {
            data.openGame = game
            data.nerd = false
            storeGame = nil
        }
        do {
            try bridge.create(CoreJSON.encode(data))
            showView(try bridge.view(now: clock()))
        } catch {
            onError(error)
        }
    }

    /// Pulls the view and the whole scene again, e.g. back from the background.
    public func refresh() {
        let now = clock()
        do {
            showView(try bridge.view(now: now))
            guard scene != nil else { return }
            let full = try bridge.scene(known: nil)
            scene = full
            onScene(full)
        } catch {
            onError(error)
        }
    }

    private func showView(_ view: AppView) {
        // The login and the game watch a game: the server sends its state 5× a second there.
        connection.watching = view.screen == .game || view.screen == .login
        onView(view)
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

    /// A message the core cannot handle is skipped and the connection kept. After
    /// `crashLimit` exceptions within `crashWindowMs` the core starts over with the stored
    /// sessions and, if online, watches or resumes its game again (#102).
    private func server(_ raw: String) {
        let now = clock()
        do {
            try apply(bridge.server(raw, now: now), now: now)
        } catch {
            onError(error)
            crashes = crashes.filter { now - $0 < Self.crashWindowMs } + [now]
            guard crashes.count >= Self.crashLimit else { return }
            crashes = []
            reloads += 1
            scene = nil
            create()
            if connection.isOpen { status(true) }
        }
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
            var next = try (out.scene ?? bridge.scene(known: scene?.versions)).merged(over: scene)
            // The inlined delta was made against what the bundle last handed out; if that is not
            // what this driver has (an error in between), take the whole scene once.
            if !next.isComplete { next = try bridge.scene(known: nil) }
            scene = next
            onScene(next)
        }
        if out.viewChanged { showView(try out.view ?? bridge.view(now: now)) }
        if let haptic = out.haptic { onHaptic(haptic) }
        if let camera = out.camera { onCamera(camera) }
        if let open = out.open, let url = URL(string: open.url) { onOpen(url) }
        if let server = out.server, server != .unknown { onServer(server) }
    }
}
