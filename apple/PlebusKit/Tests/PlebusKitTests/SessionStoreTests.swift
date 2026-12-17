import XCTest
@testable import PlebusKit

final class SessionStoreTests: XCTestCase {
    func testDefaults() {
        let s = SessionStore(MemoryStore())
        XCTAssertEqual(s.known, [])
        XCTAssertNil(s.current)
        XCTAssertFalse(s.nerd)
        XCTAssertTrue(s.buildBarOpen)
        XCTAssertEqual(s.server, .prod)
    }

    func testStoreOpsRoundTrip() throws {
        let memory = MemoryStore()
        let s = SessionStore(memory)
        let ops = try CoreJSON.decode([StoreOp].self, """
            [{"set":"known","value":[{"token":"t1","name":"Milan","gameId":"g1"},{"token":"t0","name":"Old"}]},
             {"set":"current","value":{"token":"t1","gameId":"g1"}},
             {"set":"nerd","value":true},
             {"set":"buildBarOpen","value":false},
             {"set":"somethingNew","value":1}]
            """)
        ops.forEach(s.apply)
        XCTAssertEqual(ops.last, .unknown("somethingNew"))
        let again = SessionStore(memory)
        XCTAssertEqual(again.known, [KnownSession(token: "t1", name: "Milan", gameId: "g1"), KnownSession(token: "t0", name: "Old")])
        XCTAssertEqual(again.current, CurrentSession(token: "t1", gameId: "g1"))
        XCTAssertTrue(again.nerd)
        XCTAssertFalse(again.buildBarOpen)
        s.apply(.current(nil))
        XCTAssertNil(again.current)
        XCTAssertNil(memory.values[SessionStore.Key.current])
    }

    func testInitDataForTheCore() throws {
        let s = SessionStore(MemoryStore())
        s.server = .dev
        s.apply(.current(CurrentSession(token: "t", gameId: nil)))
        let json = CoreJSON.encode(s.initData(version: "1.8.1", randomSeed: 7, epochMs: 1_000, nowMs: 5))
        let value = JSONValue.parse(json)
        XCTAssertEqual(value["manualBase"], .string("https://plebus-dev.milan-kostic.ch/manual/"))
        XCTAssertEqual(value["current"], .object(["token": .string("t"), "gameId": .null]))
        XCTAssertEqual(value["buildBarOpen"], .bool(true))
        XCTAssertEqual(value["known"], .array([]))
        XCTAssertEqual(value["randomSeed"], .number(7))
    }

    func testRendererIsStoredAndSentInInit() {
        let memory = MemoryStore()
        let store = SessionStore(memory)
        XCTAssertNil(store.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0).renderer)
        store.apply(try! CoreJSON.decode(StoreOp.self, "{\"set\":\"renderer\",\"value\":\"3d\"}"))
        XCTAssertEqual(store.renderer, "3d")
        XCTAssertTrue(CoreJSON.encode(store.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0)).contains("\"renderer\":\"3d\""))
    }

    func testOfflineSessionsAreKeptApart() {
        let memory = MemoryStore()
        let s = SessionStore(memory)
        s.server = .dev
        s.apply(.current(CurrentSession(token: "online", gameId: "g1")))
        s.apply(.known([KnownSession(token: "online", name: "Ann", gameId: "g1")]))
        s.server = .offline
        XCTAssertNil(s.current, "the app's own server has its own sessions")
        XCTAssertEqual(s.known, [])
        // The core forgets a token its server does not know: that must not touch the online one.
        s.apply(.known([]))
        s.apply(.current(CurrentSession(token: "local", gameId: "l1")))
        XCTAssertTrue(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0).local)
        XCTAssertEqual(JSONValue.parse(CoreJSON.encode(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0)))["local"], .bool(true), "the core must get it")
        XCTAssertEqual(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0).manualBase, "https://plebus.milan-kostic.ch/manual/")
        XCTAssertEqual(s.onlineServer, .dev, "Play online goes back to the last online server")
        s.server = s.onlineServer
        XCTAssertEqual(s.current, CurrentSession(token: "online", gameId: "g1"))
        XCTAssertEqual(s.known.map(\.token), ["online"])
        XCTAssertFalse(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0).local)
        s.server = .offline
        XCTAssertEqual(s.current, CurrentSession(token: "local", gameId: "l1"))
        XCTAssertEqual(SessionStore(MemoryStore()).onlineServer, .prod)
    }

    func testSoundIsStoredAndSentInInit() throws {
        let memory = MemoryStore()
        let s = SessionStore(memory)
        XCTAssertFalse(s.sound)
        XCTAssertEqual(JSONValue.parse(CoreJSON.encode(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0)))["sound"], .bool(false))
        s.apply(try CoreJSON.decode(StoreOp.self, "{\"set\":\"sound\",\"value\":true}"))
        XCTAssertTrue(SessionStore(memory).sound)
        XCTAssertEqual(JSONValue.parse(CoreJSON.encode(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0)))["sound"], .bool(true))
    }

    func testInterfaceSizeIsStoredAndSentInInit() throws {
        let memory = MemoryStore()
        let s = SessionStore(memory)
        XCTAssertNil(JSONValue.parse(CoreJSON.encode(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0)))["uiScale"])
        s.apply(try CoreJSON.decode(StoreOp.self, "{\"set\":\"uiScale\",\"value\":1.5}"))
        XCTAssertEqual(SessionStore(memory).uiScale, 1.5)
        XCTAssertEqual(JSONValue.parse(CoreJSON.encode(s.initData(version: "1", randomSeed: 1, epochMs: 0, nowMs: 0)))["uiScale"], .number(1.5))
    }
}
