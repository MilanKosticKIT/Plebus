import XCTest
@testable import PlebusKit

final class GameDriverTests: XCTestCase {
    var bridge = FakeBridge()
    var sockets: [FakeTransport] = []
    var memory = MemoryStore()
    var driver: GameDriver!

    override func setUp() {
        bridge = FakeBridge()
        sockets = []
        memory = MemoryStore()
        let connection = GameConnection(url: ServerConfig.url(.prod), makeTransport: { [unowned self] in
            let t = FakeTransport()
            self.sockets.append(t)
            return t
        }, scheduler: FakeScheduler())
        driver = GameDriver(bridge: bridge, sessions: SessionStore(memory), connection: connection, clock: { 1234 })
    }

    func testStartCreatesShowsAndConnects() {
        var views = 0
        driver.onView = { _ in views += 1 }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        XCTAssertTrue(bridge.calls[0].hasPrefix("create {"))
        XCTAssertTrue(bridge.calls[0].contains("\"manualBase\":\"https://plebus.milan-kostic.ch/manual/\""))
        XCTAssertEqual(bridge.calls[1], "view")
        XCTAssertEqual(views, 1)
        XCTAssertEqual(sockets.count, 1)
    }

    func testOnlineSendsWhatTheCoreWants() throws {
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        bridge.nextOutput = try Fixture.decode(CoreOutput.self, "output-connection")
        sockets[0].onOpen!()
        XCTAssertEqual(bridge.calls.suffix(2), ["connection true", "view"])
        XCTAssertEqual(sockets[0].sent, ["{\"t\":\"listGames\"}"])
    }

    func testServerMessagesGoToTheCoreAndScenesMerge() throws {
        var scenes: [SceneView] = []
        var terrains = 0
        driver.onScene = { scenes.append($0) }
        driver.onTerrain = { _ in terrains += 1 }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        sockets[0].onOpen!()
        bridge.nextOutput = CoreOutput(viewChanged: true, sceneChanged: true, terrainChanged: true)
        sockets[0].onText!("{\"t\":\"map\"}")
        XCTAssertTrue(bridge.calls.contains("server {\"t\":\"map\"}"))
        XCTAssertEqual(terrains, 1)
        XCTAssertEqual(scenes.count, 1)
        XCTAssertNil(bridge.sceneKnown.last!)
        // A delta: the heavy parts come from the scene before.
        bridge.sceneFixture = "scene-placing"
        bridge.nextOutput = CoreOutput(sceneChanged: true)
        sockets[0].onText!("{\"t\":\"state\"}")
        XCTAssertEqual(bridge.sceneKnown.last!, scenes[0].versions)
        XCTAssertEqual(scenes.count, 2)
        XCTAssertNotNil(scenes[1].wilds)
        XCTAssertEqual(scenes[1].wilds, scenes[0].wilds)
        XCTAssertEqual(scenes[1].placing?.type, "woodcutter")
        XCTAssertEqual(terrains, 1)
    }

    func testEventsStoreHapticsCameraOpen() throws {
        var haptics: [Haptic] = []
        var cameras: [CameraCommand] = []
        var opened: [URL] = []
        var views = 0
        driver.onHaptic = { haptics.append($0) }
        driver.onCamera = { cameras.append($0) }
        driver.onOpen = { opened.append($0) }
        driver.onView = { _ in views += 1 }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        bridge.nextOutput = try CoreJSON.decode(CoreOutput.self, """
            {"send":[],"store":[{"set":"nerd","value":true}],"haptic":"success","open":{"url":"https://example.org/x"},
             "camera":{"centerOn":{"x":3,"y":4},"zoomBy":null,"seq":1},"viewChanged":false,"sceneChanged":false,"terrainChanged":false}
            """)
        driver.send(.object(["e": .string("button"), "id": .string("menu.nerd")]))
        XCTAssertEqual(bridge.calls.last, "event {\"e\":\"button\",\"id\":\"menu.nerd\"}")
        XCTAssertTrue(SessionStore(memory).nerd)
        XCTAssertEqual(haptics, [.success])
        XCTAssertEqual(cameras.first?.centerOn?.x, 3)
        XCTAssertEqual(opened, [URL(string: "https://example.org/x")!])
        XCTAssertEqual(views, 1) // only the start: viewChanged was false
        driver.tick()
        XCTAssertEqual(bridge.calls.last, "event {\"e\":\"tick\"}")
    }

    func testLostConnectionTellsTheCore() {
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        sockets[0].onOpen!()
        sockets[0].onClose!(1006)
        XCTAssertEqual(bridge.calls.last, "connection false")
    }
}
