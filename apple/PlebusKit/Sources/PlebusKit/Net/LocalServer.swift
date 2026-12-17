import Foundation

// Offline play (#108): the real lobby and game server (apple/local-server, plebus-server.js)
// in a second JavaScriptCore context. The core talks to it with the same JSON messages as over
// the WebSocket; only the transport differs.

/// A file the local server asks to write or delete, in `<dir>/<id>.json` (local-server `StoreOp`).
public struct LocalStoreOp: Codable, Equatable, Sendable {
    /// "saves" or "running".
    public let dir: String
    public let save: String?
    /// The file's content when saving.
    public let json: String?
    public let delete: String?

    public init(dir: String, save: String? = nil, json: String? = nil, delete: String? = nil) {
        self.dir = dir
        self.save = save
        self.json = json
        self.delete = delete
    }
}

/// What `drain()` returns: messages for the clients, files to write, log lines.
public struct LocalDrain: Codable, Equatable, Sendable {
    public struct Out: Codable, Equatable, Sendable {
        public let clientId: Int
        public let raw: String

        public init(clientId: Int, raw: String) {
            self.clientId = clientId
            self.raw = raw
        }
    }

    public let out: [Out]
    public let store: [LocalStoreOp]
    public let log: [String]

    public init(out: [Out] = [], store: [LocalStoreOp] = [], log: [String] = []) {
        self.out = out
        self.store = store
        self.log = log
    }
}

/// A save file as the local server's `create` takes it.
public struct LocalSaveFile: Codable, Equatable, Sendable {
    public let id: String
    public let json: String

    public init(id: String, json: String) {
        self.id = id
        self.json = json
    }
}

/// The local server's `create` data.
public struct LocalServerInit: Codable, Equatable, Sendable {
    public let saves: [LocalSaveFile]
    public let running: [LocalSaveFile]
    public let uuidSeed: Int
}

/// `globalThis.PlebusLocalServer` (JSLocalServer in the app, a fake in tests).
public protocol LocalServerBridge: AnyObject {
    func create(_ initJSON: String) throws
    func connect() throws -> Int
    func message(client: Int, raw: String) throws
    func disconnect(client: Int) throws
    func tick(dtMs: Double, nowMs: Double) throws
    func saveAll() throws
    func drain() throws -> LocalDrain
}

/// Where the local server's files live: `saves/` and `running/` with one JSON file per game.
public protocol LocalSaveStore: AnyObject {
    func files(in dir: String) -> [LocalSaveFile]
    func apply(_ op: LocalStoreOp)
}

/// `LocalSaveStore` in a folder (the app's Documents): `<root>/saves/<id>.json`, `<root>/running/<id>.json`.
public final class FileSaveStore: LocalSaveStore {
    private let root: URL
    private let fm = FileManager.default
    /// Only these folders and file-safe ids (the server's SAVE_ID_PATTERN).
    static let dirs: Set<String> = ["saves", "running"]

    public init(root: URL) {
        self.root = root
    }

    static func validId(_ id: String) -> Bool {
        !id.isEmpty && id.count <= 80 && id.unicodeScalars.allSatisfy { ("a"..."z").contains($0) || ("0"..."9").contains($0) || $0 == "-" }
    }

    private func url(_ dir: String, _ id: String) -> URL? {
        guard Self.dirs.contains(dir), Self.validId(id) else { return nil }
        return root.appendingPathComponent(dir, isDirectory: true).appendingPathComponent("\(id).json")
    }

    public func files(in dir: String) -> [LocalSaveFile] {
        guard Self.dirs.contains(dir) else { return [] }
        let folder = root.appendingPathComponent(dir, isDirectory: true)
        let names = (try? fm.contentsOfDirectory(atPath: folder.path)) ?? []
        return names.sorted().compactMap { name in
            guard name.hasSuffix(".json") else { return nil }
            let id = String(name.dropLast(5))
            guard Self.validId(id), let data = fm.contents(atPath: folder.appendingPathComponent(name).path),
                  let json = String(data: data, encoding: .utf8) else { return nil }
            return LocalSaveFile(id: id, json: json)
        }
    }

    public func apply(_ op: LocalStoreOp) {
        if let id = op.save, let json = op.json, let file = url(op.dir, id) {
            try? fm.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            // Atomic: a game killed mid-write keeps its last good file.
            try? Data(json.utf8).write(to: file, options: .atomic)
        } else if let id = op.delete, let file = url(op.dir, id) {
            try? fm.removeItem(at: file)
        }
    }
}

/// Runs the local server: creates it from the stored files, ticks it every 200 ms (the server's
/// TICK_MS) while the app is active, hands its messages to the connected transports and its
/// files to the store. In the background it stands still and saves, like a server nobody plays on.
public final class LocalServerHost {
    /// The server's TICK_MS.
    public static let tickSeconds = 0.2

    public var onLog: (String) -> Void = { _ in }
    public var onError: (Error) -> Void = { _ in }

    private let bridge: LocalServerBridge
    private let files: LocalSaveStore
    private let scheduler: Scheduler
    private let clock: () -> Double
    private var clients: [Int: (String) -> Void] = [:]
    private var timer: Cancellable?
    private var flushPending: Cancellable?
    private var lastTick: Double
    private var active = true

    /// `clock` in milliseconds; `uuidSeed` random per launch so ids never repeat.
    public init(bridge: LocalServerBridge, files: LocalSaveStore, scheduler: Scheduler = MainQueueScheduler(), clock: @escaping () -> Double, uuidSeed: Int = Int.random(in: 1..<Int(Int32.max))) throws {
        self.bridge = bridge
        self.files = files
        self.scheduler = scheduler
        self.clock = clock
        lastTick = clock()
        let initData = LocalServerInit(saves: files.files(in: "saves"), running: files.files(in: "running"), uuidSeed: uuidSeed)
        try bridge.create(String(decoding: try JSONEncoder().encode(initData), as: UTF8.self))
        try deliver()
    }

    /// A new client; `onText` gets its messages (later, never during this call).
    func connect(onText: @escaping (String) -> Void) throws -> Int {
        let id = try bridge.connect()
        clients[id] = onText
        scheduleFlush()
        startTicking()
        return id
    }

    func message(client: Int, raw: String) throws {
        try bridge.message(client: client, raw: raw)
        // Answers go out on the next turn: never back into the core while it is still sending.
        scheduleFlush()
    }

    func disconnect(client: Int) {
        clients[client] = nil
        try? bridge.disconnect(client: client)
        if clients.isEmpty {
            timer?.cancel()
            timer = nil
        }
        try? deliver()
    }

    /// Scene phase: in the background no ticks (the games stand still) and everything is saved.
    public func setActive(_ isActive: Bool) {
        guard isActive != active else { return }
        active = isActive
        if isActive {
            // The time in the background does not count.
            lastTick = clock()
            startTicking()
        } else {
            timer?.cancel()
            timer = nil
            saveAll()
        }
    }

    /// Writes every running game now.
    public func saveAll() {
        do {
            try bridge.saveAll()
            try deliver()
        } catch {
            onError(error)
        }
    }

    private func startTicking() {
        guard timer == nil, active, !clients.isEmpty else { return }
        lastTick = clock()
        timer = scheduler.after(seconds: Self.tickSeconds) { [weak self] in self?.tick() }
    }

    private func tick() {
        timer = nil
        let now = clock()
        do {
            try bridge.tick(dtMs: now - lastTick, nowMs: now)
            lastTick = now
            try deliver()
        } catch {
            onError(error)
        }
        guard active, !clients.isEmpty else { return }
        timer = scheduler.after(seconds: Self.tickSeconds) { [weak self] in self?.tick() }
    }

    private func scheduleFlush() {
        guard flushPending == nil else { return }
        flushPending = scheduler.after(seconds: 0) { [weak self] in
            guard let self else { return }
            self.flushPending = nil
            do { try self.deliver() } catch { self.onError(error) }
        }
    }

    private func deliver() throws {
        let d = try bridge.drain()
        for op in d.store { files.apply(op) }
        for line in d.log { onLog(line) }
        for o in d.out { clients[o.clientId]?(o.raw) }
    }
}

/// `WebSocketTransport` to the local server: open on the next turn, messages in and out as text.
public final class LocalServerTransport: WebSocketTransport {
    public var onOpen: (() -> Void)?
    public var onText: ((String) -> Void)?
    public var onClose: ((_ code: Int) -> Void)?

    private let host: LocalServerHost
    private let scheduler: Scheduler
    private var client: Int?
    private var opening: Cancellable?

    public init(host: LocalServerHost, scheduler: Scheduler = MainQueueScheduler()) {
        self.host = host
        self.scheduler = scheduler
    }

    /// The URL is ignored: the server is in the app.
    public func connect(to url: URL) {
        opening = scheduler.after(seconds: 0) { [weak self] in
            guard let self else { return }
            self.opening = nil
            do {
                self.client = try self.host.connect { [weak self] text in self?.onText?(text) }
                self.onOpen?()
            } catch {
                self.host.onError(error)
                self.onClose?(1011)
            }
        }
    }

    public func send(_ text: String) {
        guard let client else { return }
        do {
            try host.message(client: client, raw: text)
        } catch {
            host.onError(error)
            close()
            onClose?(1011)
        }
    }

    public func close() {
        opening?.cancel()
        opening = nil
        if let client { host.disconnect(client: client) }
        client = nil
    }
}
