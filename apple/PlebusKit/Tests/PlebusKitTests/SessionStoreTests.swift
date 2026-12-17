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
}
