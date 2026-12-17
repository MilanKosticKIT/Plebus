import Foundation

/// Applies the core's `store` ops and gives the core its `create` data. Values are JSON.
public final class SessionStore {
    public enum Key {
        public static let known = "plebus.known"
        public static let current = "plebus.current"
        public static let nerd = "plebus.nerd"
        public static let fps = "plebus.fps"
        public static let renderer = "plebus.renderer"
        public static let buildBar = "plebus.buildbar"
        public static let server = "plebus.server"
    }

    private let store: KeyValueStore

    public init(_ store: KeyValueStore) {
        self.store = store
    }

    private func read<T: Decodable>(_ type: T.Type, _ key: String) -> T? {
        guard let data = store.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    private func write<T: Encodable>(_ value: T, _ key: String) {
        store.set(try? JSONEncoder().encode(value), forKey: key)
    }

    public var known: [KnownSession] { read([KnownSession].self, Key.known) ?? [] }
    public var current: CurrentSession? { read(CurrentSession.self, Key.current) }
    public var nerd: Bool { read(Bool.self, Key.nerd) ?? false }
    /// nil until the player picks one; the core then uses its default.
    public var fps: Int? { read(Int.self, Key.fps) }
    /// The map renderer (#99), "2d" or "3d"; nil until chosen.
    public var renderer: String? { read(String.self, Key.renderer) }
    /// The browser's build bar starts open.
    public var buildBarOpen: Bool { read(Bool.self, Key.buildBar) ?? true }

    public var server: ServerChoice {
        get { read(ServerChoice.self, Key.server) ?? .prod }
        set { write(newValue, Key.server) }
    }

    public func apply(_ op: StoreOp) {
        switch op {
        case .known(let v): write(v, Key.known)
        case .current(let v):
            if let v { write(v, Key.current) } else { store.set(nil, forKey: Key.current) }
        case .nerd(let v): write(v, Key.nerd)
        case .fps(let v): write(v, Key.fps)
        case .renderer(let v): write(v, Key.renderer)
        case .buildBarOpen(let v): write(v, Key.buildBar)
        case .unknown: break
        }
    }

    public func initData(version: String, randomSeed: Int, epochMs: Double, nowMs: Double, keyboard: Bool = false) -> InitData {
        InitData(version: version, known: known, current: current, nerd: nerd, fps: fps, renderer: renderer, keyboard: keyboard, buildBarOpen: buildBarOpen, manualBase: ServerConfig.manualBase(server), randomSeed: randomSeed, epochMs: epochMs, nowMs: nowMs)
    }
}
