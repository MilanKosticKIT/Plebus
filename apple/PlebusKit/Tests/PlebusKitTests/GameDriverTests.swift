import XCTest
@testable import PlebusKit

final class GameDriverTests: XCTestCase {
    var bridge = FakeBridge()
    var sockets: [FakeTransport] = []
    var memory = MemoryStore()
    var driver: GameDriver!
    var scheduler = FakeScheduler()
    var now = 1234.0

    override func setUp() {
        bridge = FakeBridge()
        scheduler = FakeScheduler()
        now = 1234
        sockets = []
        memory = MemoryStore()
        let connection = GameConnection(url: ServerConfig.url(.prod), makeTransport: { [unowned self] in
            let t = FakeTransport()
            self.sockets.append(t)
            return t
        }, scheduler: scheduler)
        driver = GameDriver(bridge: bridge, sessions: SessionStore(memory), connection: connection, clock: { [unowned self] in self.now })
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

    func testServerSwitchReachesTheApp() throws {
        var switches: [ServerSwitch] = []
        driver.onServer = { switches.append($0) }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        for value in ["\"offline\"", "\"online\"", "\"somewhereElse\"", "null"] {
            bridge.nextOutput = try CoreJSON.decode(CoreOutput.self, "{\"send\":[],\"store\":[],\"viewChanged\":false,\"sceneChanged\":false,\"terrainChanged\":false,\"server\":\(value)}")
            driver.send(.object(["e": .string("button"), "id": .string("main.offline")]))
        }
        XCTAssertEqual(switches, [.offline, .online])
    }

    func testLostConnectionTellsTheCore() {
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        sockets[0].onOpen!()
        sockets[0].onClose!(1006)
        // Then the countdown to the next try (#102).
        XCTAssertEqual(bridge.calls.suffix(2).first, "connection false")
    }

    // MARK: - #102

    func testCoreExceptionsKeepTheConnectionAndReloadAfterThree() {
        var errors = 0
        driver.onError = { _ in errors += 1 }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        sockets[0].onOpen!()
        bridge.throwOnServer = true
        sockets[0].onText!("{\"t\":\"state\"}")
        now += 6_000
        sockets[0].onText!("{\"t\":\"state\"}")
        // The first one is older than 10 s by now: still two in the window.
        now += 6_000
        sockets[0].onText!("{\"t\":\"state\"}")
        XCTAssertEqual(errors, 3)
        XCTAssertEqual(driver.reloads, 0)
        XCTAssertFalse(sockets[0].closed)
        let creates = bridge.calls.filter { $0.hasPrefix("create ") }.count
        now += 1_000
        sockets[0].onText!("{\"t\":\"state\"}")
        XCTAssertEqual(driver.reloads, 1)
        XCTAssertEqual(bridge.calls.filter { $0.hasPrefix("create ") }.count, creates + 1)
        // The new core hears it is online, so it watches or resumes its game again.
        XCTAssertEqual(bridge.calls.suffix(3), ["create \(bridge.calls.last { $0.hasPrefix("create ") }!.dropFirst(7))", "view", "connection true"])
        XCTAssertFalse(sockets[0].closed)
        XCTAssertEqual(sockets.count, 1)
    }

    func testRetryCountdownGoesToTheCore() {
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        sockets[0].onClose!(1006)
        XCTAssertTrue(bridge.calls.contains { $0.hasPrefix("event {\"e\":\"reconnect\",\"inMs\":") })
    }

    func testWatchingFollowsTheScreen() {
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        XCTAssertFalse(driver.connection.watching)
        bridge.viewFixture = "appview-game"
        bridge.nextOutput = CoreOutput(viewChanged: true)
        driver.tick()
        XCTAssertTrue(driver.connection.watching)
        bridge.viewFixture = "appview-main"
        driver.tick()
        XCTAssertFalse(driver.connection.watching)
    }

    func testRefreshPullsTheWholeScene() {
        var scenes: [SceneView] = []
        driver.onScene = { scenes.append($0) }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        driver.refresh()
        XCTAssertTrue(scenes.isEmpty, "no scene yet, nothing to refresh")
        bridge.nextOutput = CoreOutput(sceneChanged: true)
        driver.tick()
        driver.refresh()
        XCTAssertEqual(scenes.count, 2)
        XCTAssertNil(bridge.sceneKnown.last!)
        XCTAssertEqual(bridge.calls.suffix(2), ["view", "scene"])
    }

    // MARK: - #103

    func testInlinedViewAndSceneNeedNoMoreCalls() throws {
        var scenes: [SceneView] = []
        var views = 0
        driver.onScene = { scenes.append($0) }
        driver.onView = { _ in views += 1 }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        sockets[0].onOpen!()
        let full = try Fixture.decode(SceneView.self, "scene-midgame")
        bridge.nextOutput = CoreOutput(viewChanged: true, sceneChanged: true, view: try Fixture.decode(AppView.self, "appview-game"), scene: full)
        bridge.calls = []
        sockets[0].onText!("{\"t\":\"state\"}")
        XCTAssertEqual(bridge.calls, ["server {\"t\":\"state\"}"])
        XCTAssertEqual(scenes.last, full)
        XCTAssertTrue(driver.connection.watching)
        // A delta merges over it.
        bridge.nextOutput = CoreOutput(sceneChanged: true, scene: try Fixture.decode(SceneView.self, "scene-placing"))
        sockets[0].onText!("{\"t\":\"state\"}")
        XCTAssertEqual(bridge.calls.last, "server {\"t\":\"state\"}")
        XCTAssertEqual(scenes.last?.wilds, full.wilds)
        XCTAssertEqual(scenes.last?.placing?.type, "woodcutter")
    }

    func testADeltaThatDoesNotFitFetchesTheWholeScene() throws {
        var scenes: [SceneView] = []
        driver.onScene = { scenes.append($0) }
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0)
        sockets[0].onOpen!()
        // A delta while the driver has no scene (e.g. after an error): parts missing.
        bridge.nextOutput = CoreOutput(sceneChanged: true, scene: try Fixture.decode(SceneView.self, "scene-placing"))
        sockets[0].onText!("{\"t\":\"state\"}")
        XCTAssertEqual(bridge.calls.last, "scene")
        XCTAssertNil(bridge.sceneKnown.last!)
        XCTAssertTrue(scenes.last!.isComplete)
    }

    // MARK: - #101

    func testStoreModeOpensTheGameWithoutNerdMode() {
        SessionStore(memory).apply(.nerd(true))
        driver.start(version: "1.8.1", randomSeed: 3, epochMs: 0, storeGame: "g7")
        XCTAssertTrue(bridge.calls[0].contains("\"openGame\":\"g7\""))
        XCTAssertTrue(bridge.calls[0].contains("\"nerd\":false"))
    }
}
