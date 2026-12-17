import XCTest
@testable import PlebusKit

/// A local server that records calls and answers from queues.
final class FakeLocalServer: LocalServerBridge {
    var calls: [String] = []
    var initJSON = ""
    var next = 1
    var pending = LocalDrain()
    var throwOnMessage = false
    struct Boom: Error {}

    func create(_ initJSON: String) throws { self.initJSON = initJSON; calls.append("create") }
    func connect() throws -> Int { calls.append("connect"); defer { next += 1 }; return next }
    func message(client: Int, raw: String) throws {
        if throwOnMessage { throw Boom() }
        calls.append("message \(client) \(raw)")
    }
    func disconnect(client: Int) throws { calls.append("disconnect \(client)") }
    func tick(dtMs: Double, nowMs: Double) throws { calls.append("tick \(Int(dtMs))") }
    func saveAll() throws { calls.append("saveAll") }
    func drain() throws -> LocalDrain { defer { pending = LocalDrain() }; return pending }
}

final class MemorySaveStore: LocalSaveStore {
    var stored: [String: [LocalSaveFile]] = [:]
    var ops: [LocalStoreOp] = []
    func files(in dir: String) -> [LocalSaveFile] { stored[dir] ?? [] }
    func apply(_ op: LocalStoreOp) { ops.append(op) }
}

final class LocalServerTests: XCTestCase {
    var server = FakeLocalServer()
    var files = MemorySaveStore()
    var scheduler = FakeScheduler()
    var ms = 0.0

    func makeHost() throws -> LocalServerHost {
        try LocalServerHost(bridge: server, files: files, scheduler: scheduler, clock: { [unowned self] in self.ms }, uuidSeed: 42)
    }

    func testCreatePassesTheStoredFiles() throws {
        files.stored = ["saves": [LocalSaveFile(id: "a-1", json: "{}")], "running": [LocalSaveFile(id: "g", json: "{\"x\":1}")]]
        _ = try makeHost()
        let init_ = try CoreJSON.decode(LocalServerInit.self, server.initJSON)
        XCTAssertEqual(init_, LocalServerInit(saves: [LocalSaveFile(id: "a-1", json: "{}")], running: [LocalSaveFile(id: "g", json: "{\"x\":1}")], uuidSeed: 42))
    }

    func testTransportOpensSendsAndReceivesOnLaterTurns() throws {
        let host = try makeHost()
        let t = LocalServerTransport(host: host, scheduler: scheduler)
        var opened = false
        var texts: [String] = []
        t.onOpen = { opened = true }
        t.onText = { texts.append($0) }
        t.connect(to: ServerConfig.url(.offline))
        XCTAssertFalse(opened, "opens on the next turn, like a socket")
        server.pending = LocalDrain(out: [.init(clientId: 1, raw: "{\"t\":\"games\",\"games\":[]}"), .init(clientId: 9, raw: "other")])
        scheduler.advance(0)
        XCTAssertTrue(opened)
        XCTAssertEqual(texts, ["{\"t\":\"games\",\"games\":[]}"])
        t.send("{\"t\":\"listGames\"}")
        XCTAssertEqual(server.calls.last, "message 1 {\"t\":\"listGames\"}")
        server.pending = LocalDrain(out: [.init(clientId: 1, raw: "answer")])
        XCTAssertEqual(texts.count, 1, "never back into the core during send")
        scheduler.advance(0)
        XCTAssertEqual(texts.last, "answer")
    }

    func testTicksEvery200msWithTheTimePassedAndStoresFiles() throws {
        let host = try makeHost()
        let t = LocalServerTransport(host: host, scheduler: scheduler)
        t.connect(to: ServerConfig.url(.offline))
        scheduler.advance(0)
        ms = 200
        server.pending = LocalDrain(store: [LocalStoreOp(dir: "running", save: "g", json: "{}")], log: ["New game"])
        var log: [String] = []
        host.onLog = { log.append($0) }
        scheduler.advance(0.2)
        ms = 450
        scheduler.advance(0.2)
        XCTAssertEqual(server.calls.filter { $0.hasPrefix("tick") }, ["tick 200", "tick 250"])
        XCTAssertEqual(files.ops, [LocalStoreOp(dir: "running", save: "g", json: "{}")])
        XCTAssertEqual(log, ["New game"])
    }

    func testBackgroundStopsTicksAndSaves() throws {
        let host = try makeHost()
        let t = LocalServerTransport(host: host, scheduler: scheduler)
        t.connect(to: ServerConfig.url(.offline))
        scheduler.advance(0)
        host.setActive(false)
        XCTAssertEqual(server.calls.last, "saveAll")
        ms = 60_000
        scheduler.advance(60)
        XCTAssertTrue(server.calls.filter { $0.hasPrefix("tick") }.isEmpty)
        host.setActive(true)
        ms = 60_200
        scheduler.advance(0.2)
        XCTAssertEqual(server.calls.filter { $0.hasPrefix("tick") }, ["tick 200"], "the time in the background does not count")
    }

    func testCloseDisconnectsAndStopsTicking() throws {
        let host = try makeHost()
        let t = LocalServerTransport(host: host, scheduler: scheduler)
        t.connect(to: ServerConfig.url(.offline))
        scheduler.advance(0)
        t.close()
        XCTAssertEqual(server.calls.last, "disconnect 1")
        scheduler.advance(1)
        XCTAssertTrue(server.calls.filter { $0.hasPrefix("tick") }.isEmpty)
    }

    func testAFailingServerClosesTheTransport() throws {
        let host = try makeHost()
        let t = LocalServerTransport(host: host, scheduler: scheduler)
        var codes: [Int] = []
        var errors = 0
        host.onError = { _ in errors += 1 }
        t.onClose = { codes.append($0) }
        t.connect(to: ServerConfig.url(.offline))
        scheduler.advance(0)
        server.throwOnMessage = true
        t.send("x")
        XCTAssertEqual(codes, [1011])
        XCTAssertEqual(errors, 1)
    }

    func testGameConnectionOverTheLocalServer() throws {
        let host = try makeHost()
        let connection = GameConnection(url: ServerConfig.url(.offline), makeTransport: { [scheduler] in LocalServerTransport(host: host, scheduler: scheduler) }, scheduler: scheduler)
        var status: [Bool] = []
        var messages: [String] = []
        connection.onStatus = { status.append($0) }
        connection.onMessage = { messages.append($0) }
        connection.connect()
        server.pending = LocalDrain(out: [.init(clientId: 1, raw: "hello")])
        scheduler.advance(0)
        XCTAssertEqual(status, [true])
        XCTAssertEqual(messages, ["hello"])
        // Watching, the server's states keep the silence watchdog quiet.
        connection.watching = true
        for i in 1...100 {
            server.pending = LocalDrain(out: [.init(clientId: 1, raw: "state \(i)")])
            ms += 200
            scheduler.advance(0.2)
        }
        XCTAssertTrue(connection.isOpen)
        XCTAssertEqual(messages.count, 101)
    }

    func testFileSaveStoreWritesReadsAndDeletes() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent("plebus-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: root) }
        let store = FileSaveStore(root: root)
        XCTAssertEqual(store.files(in: "saves"), [])
        store.apply(LocalStoreOp(dir: "saves", save: "my-town-20261217", json: "{\"a\":1}"))
        store.apply(LocalStoreOp(dir: "running", save: "g1", json: "{}"))
        // Not a folder or id of the server: ignored.
        store.apply(LocalStoreOp(dir: "..", save: "x", json: "{}"))
        store.apply(LocalStoreOp(dir: "saves", save: "../evil", json: "{}"))
        XCTAssertEqual(store.files(in: "saves"), [LocalSaveFile(id: "my-town-20261217", json: "{\"a\":1}")])
        XCTAssertEqual(FileSaveStore(root: root).files(in: "running"), [LocalSaveFile(id: "g1", json: "{}")])
        store.apply(LocalStoreOp(dir: "running", delete: "g1"))
        XCTAssertEqual(store.files(in: "running"), [])
        XCTAssertFalse(FileManager.default.fileExists(atPath: root.deletingLastPathComponent().appendingPathComponent("x.json").path))
    }

    func testDrainDecodesTheBundlesJSON() throws {
        let d = try CoreJSON.decode(LocalDrain.self, """
            {"out":[{"clientId":1,"raw":"{}"}],"store":[{"dir":"saves","save":"a","json":"{}"},{"dir":"running","delete":"b"}],"log":["x"]}
            """)
        XCTAssertEqual(d.store, [LocalStoreOp(dir: "saves", save: "a", json: "{}"), LocalStoreOp(dir: "running", delete: "b")])
    }
}
