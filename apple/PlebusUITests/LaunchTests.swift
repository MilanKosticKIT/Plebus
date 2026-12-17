import XCTest

/// The phone parts of tests/ui.mjs, against the dev server only (`-plebus.server dev`).
/// Results are checked through the game state the server sends, not through screenshots.
final class LaunchTests: XCTestCase {
    let player = "iphone-app"
    var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments += ["-plebus.server", "dev"]
        XCUIDevice.shared.orientation = .portrait
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func element(_ id: String) -> XCUIElement {
        app.descendants(matching: .any)[id]
    }

    private func tap(_ id: String, timeout: TimeInterval = 8) {
        let e = element(id)
        XCTAssertTrue(e.waitForExistence(timeout: timeout), "\(id) exists")
        e.tap()
    }

    /// The map's camera from its accessibility value: "zoom 0.750 cx 64.0 cy 40.0".
    private func camera() -> (zoom: Double, cx: Double, cy: Double) {
        let parts = (element("map").value as? String ?? "").split(separator: " ")
        func number(after key: String) -> Double {
            guard let i = parts.firstIndex(of: Substring(key)), i + 1 < parts.count else { return 0 }
            return Double(parts[i + 1]) ?? 0
        }
        return (number(after: "zoom"), number(after: "cx"), number(after: "cy"))
    }

    /// The screen point of a cell's centre (1 cell = 32 pt × zoom; view centre = camera centre).
    private func point(cellX: Int, cellY: Int) -> XCUICoordinate {
        let map = element("map")
        let cam = camera()
        let dx = (Double(cellX) + 0.5 - cam.cx) * 32 * cam.zoom
        let dy = (Double(cellY) + 0.5 - cam.cy) * 32 * cam.zoom
        return map.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).withOffset(CGVector(dx: dx, dy: dy))
    }

    private func waitForBuildings(_ count: Int) -> Bool {
        for _ in 0..<20 {
            if DevServer.buildingCount(player: player) >= count { return true }
            Thread.sleep(forTimeInterval: 0.15)
        }
        return false
    }

    func testPhoneFlow() throws {
        app.launch()

        // 1. Main menu with the version.
        let version = element("version")
        XCTAssertTrue(version.waitForExistence(timeout: 15))
        XCTAssertNotNil((version.label).range(of: #"^Version \d+\.\d+\.\d+(-dev(\.\d+)?)?$"#, options: .regularExpression), version.label)
        shot("1-main")

        // 2. New game with seed 4242; Start game on screen without scrolling.
        tap("main.new")
        let seed = element("field.seed")
        XCTAssertTrue(seed.waitForExistence(timeout: 5))
        seed.tap()
        let current = seed.value as? String ?? ""
        seed.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: current.count) + "4242")
        let start = element("newgame.start")
        XCTAssertTrue(start.waitForExistence(timeout: 5))
        XCTAssertTrue(start.isHittable, "Start game is on screen")
        shot("2-new-game")
        start.tap()

        // 3. Login: name, first free colour, Join.
        let name = element("field.name")
        XCTAssertTrue(name.waitForExistence(timeout: 10))
        name.tap()
        name.typeText(player)
        let swatch = app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'login.color:' AND enabled == true")).firstMatch
        if swatch.exists { swatch.tap() }
        tap("login.join")

        // 4. The main base is suggested; Build places it.
        XCTAssertTrue(element("buildbar").waitForExistence(timeout: 15))
        // The map is uncovered once its coast is painted (Auftrag 38).
        XCTAssertTrue(element("map.loading").waitForNonExistence(timeout: 8))
        let confirmText = element("confirm.text")
        XCTAssertTrue(confirmText.waitForExistence(timeout: 8))
        XCTAssertTrue(confirmText.label.contains("Main base"), confirmText.label)
        shot("2b-main-base")
        var before = DevServer.buildingCount(player: player)
        tap("confirm.build")
        let baseBuilt = waitForBuildings(before + 1)
        XCTAssertTrue(baseBuilt, "main base built")
        if element("placing.stop").exists { element("placing.stop").tap() }
        shot("3-game")

        // 5. Build bar tabs share one height; the build menu opens; two taps place a woodcutter.
        let tabs = app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'build.tab:'"))
        let heights = Set((0..<tabs.count).map { Int(tabs.element(boundBy: $0).frame.height.rounded()) })
        XCTAssertEqual(tabs.count, 6)
        XCTAssertEqual(heights.count, 1, "build tabs share one height \(heights)")
        tap("build.tab:raw")
        XCTAssertTrue(element("buildmenu").waitForExistence(timeout: 5))
        XCTAssertTrue(element("build.pick:woodcutter").isHittable)
        shot("3b-build-menu")
        let game = try XCTUnwrap(DevServer.gameSync(player: player), "game state")
        let spot = try XCTUnwrap(DevServer.freeSpot(in: game, player: player), "a free spot")
        before = game.buildings.count
        tap("build.pick:woodcutter")
        XCTAssertTrue(element("placing").waitForExistence(timeout: 5))
        point(cellX: spot.x, cellY: spot.y).tap()
        XCTAssertTrue(element("confirm").waitForExistence(timeout: 3))
        XCTAssertTrue(element("confirm.text").label.contains("here?"))
        let notYet = DevServer.buildingCount(player: player)
        XCTAssertEqual(notYet, before, "first tap shows the spot instead of building")
        shot("4-confirm")
        point(cellX: spot.x, cellY: spot.y).tap()
        let built = waitForBuildings(before + 1)
        XCTAssertTrue(built, "woodcutter built")
        tap("placing.stop")

        // 6. The panel opens fully on screen; Upgrade sends.
        point(cellX: spot.x, cellY: spot.y).tap()
        let panel = element("panel")
        XCTAssertTrue(panel.waitForExistence(timeout: 5))
        XCTAssertTrue(app.frame.contains(panel.frame), "panel fully on screen")
        shot("5-panel")
        if element("panel.upgrade").exists, element("panel.upgrade").isEnabled { element("panel.upgrade").tap() }
        app.descendants(matching: .any)["map"].coordinate(withNormalizedOffset: CGVector(dx: 0.1, dy: 0.5)).tap()

        // 7. Pinch zooms.
        let zoomBefore = camera().zoom
        element("map").pinch(withScale: 1.6, velocity: 2)
        XCTAssertNotEqual(camera().zoom, zoomBefore, "pinch zooms")
        shot("6-zoomed")

        // 8. Landscape and back.
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(element("buildbar").waitForExistence(timeout: 5))
        shot("7-landscape")
        XCUIDevice.shared.orientation = .portrait

        // 9. Nerd mode on and off from the settings in the pause menu (Auftrag 35).
        tap("top.menu")
        XCTAssertTrue(element("menu").waitForExistence(timeout: 5))
        tap("menu.settings")
        XCTAssertTrue(element("settings").waitForExistence(timeout: 5))
        tap("menu.nerd")
        tap("settings.close")
        tap("menu.close")
        XCTAssertTrue(element("nerd").waitForExistence(timeout: 5))
        shot("8-nerd")
        tap("top.menu")
        tap("menu.settings")
        tap("menu.nerd")
        tap("settings.close")
        tap("menu.close")
        XCTAssertFalse(element("nerd").waitForExistence(timeout: 2))
    }
}
