import XCTest
@testable import PlebusKit

/// Every fixture of the core decodes into its Swift type: the contract view.ts ↔ View/*.swift.
final class FixtureTests: XCTestCase {
    func testEveryFixtureDecodes() throws {
        let names = try Fixture.names()
        XCTAssertGreaterThanOrEqual(names.count, 20)
        for name in names {
            let text = try Fixture.text(name)
            do {
                switch name {
                case let n where n.hasPrefix("appview-"): _ = try CoreJSON.decode(AppView.self, text)
                case let n where n.hasPrefix("scene-"): _ = try CoreJSON.decode(SceneView.self, text)
                case let n where n.hasPrefix("scenes-"): _ = try CoreJSON.decode(SceneSequence.self, text)
                case let n where n.hasPrefix("terrain-"): _ = try CoreJSON.decode(TerrainView.self, text)
                case let n where n.hasPrefix("art"): _ = try CoreJSON.decode(ArtCatalog.self, text)
                case let n where n.hasPrefix("output-"): _ = try CoreJSON.decode(CoreOutput.self, text)
                default: XCTFail("No type for fixture \(name)")
                }
            } catch {
                XCTFail("\(name): \(error)")
            }
        }
    }

    /// Nothing the core sends is lost: decoding and encoding again gives the same JSON
    /// (nulls and absent keys count the same).
    func testRoundTripKeepsEverything() throws {
        for name in try Fixture.names() where name.hasPrefix("appview-") || name.hasPrefix("output-") || name.hasPrefix("scene-placing") || name == "art.json" {
            let text = try Fixture.text(name)
            let encoded: String
            switch name {
            case let n where n.hasPrefix("appview-"): encoded = CoreJSON.encode(try CoreJSON.decode(AppView.self, text))
            case let n where n.hasPrefix("output-"): encoded = CoreJSON.encode(try CoreJSON.decode(CoreOutput.self, text))
            case let n where n.hasPrefix("scene-"): encoded = CoreJSON.encode(try CoreJSON.decode(SceneView.self, text))
            default: encoded = CoreJSON.encode(try CoreJSON.decode(ArtCatalog.self, text))
            }
            let a = JSONValue.parse(text).droppingNulls()
            let b = JSONValue.parse(encoded).droppingNulls()
            if a != b { XCTFail("\(name) changes in a round trip: \(firstDifference(a, b) ?? "?")") }
        }
    }

    private func firstDifference(_ a: JSONValue, _ b: JSONValue, path: String = "$") -> String? {
        switch (a, b) {
        case (.object(let x), .object(let y)):
            for k in Set(x.keys).union(y.keys).sorted() {
                guard let xv = x[k] else { return "\(path).\(k) only after" }
                guard let yv = y[k] else { return "\(path).\(k) lost" }
                if let d = firstDifference(xv, yv, path: "\(path).\(k)") { return d }
            }
            return nil
        case (.array(let x), .array(let y)):
            if x.count != y.count { return "\(path) count \(x.count) vs \(y.count)" }
            for (i, (xv, yv)) in zip(x, y).enumerated() {
                if let d = firstDifference(xv, yv, path: "\(path)[\(i)]") { return d }
            }
            return nil
        default:
            return a == b ? nil : "\(path): \(a) vs \(b)"
        }
    }

    func testMainMenu() throws {
        let v = try Fixture.decode(AppView.self, "appview-main")
        XCTAssertEqual(v.screen, .main)
        XCTAssertNil(v.overlay)
        XCTAssertEqual(v.mainMenu?.title, "Plebus")
        XCTAssertEqual(v.mainMenu?.games.count, 1)
        XCTAssertEqual(v.mainMenu?.games.first?.open.action["id"], .string("game.open:g1"))
        XCTAssertNil(v.game)
    }

    func testNewGameAndLoadAndLogin() throws {
        let n = try Fixture.decode(AppView.self, "appview-newgame")
        XCTAssertEqual(n.screen, .newgame)
        XCTAssertEqual(n.newGame?.preview.width, 128)
        XCTAssertEqual(n.newGame?.preview.tiles.count, 128 * (n.newGame?.preview.height ?? 0))
        XCTAssertFalse(n.newGame?.groups.isEmpty ?? true)
        let l = try Fixture.decode(AppView.self, "appview-load")
        XCTAssertEqual(l.load?.saves.first?.name, "Coast 12/16/26, 6:00 PM")
        let login = try Fixture.decode(AppView.self, "appview-login")
        XCTAssertEqual(login.screen, .login)
        XCTAssertEqual(login.login?.continueAs.map(\.id), ["login.continue:tok-old"])
        XCTAssertEqual(login.login?.nameMax, 16)
    }

    func testGameHud() throws {
        let v = try Fixture.decode(AppView.self, "appview-game")
        XCTAssertEqual(v.screen, .game)
        XCTAssertNil(v.overlay)
        let hud = try XCTUnwrap(v.game)
        XCTAssertFalse(hud.topBar.groups.isEmpty)
        XCTAssertFalse(hud.buildBar.tabs.isEmpty)
        XCTAssertEqual(hud.zoom.home.id, "zoom.home")
        let wc = try Fixture.decode(AppView.self, "appview-game-woodcutter-selected")
        XCTAssertEqual(wc.game?.panel?.title, "Woodcutter · Level 5/5")
        XCTAssertEqual(wc.game?.panel?.type, "woodcutter")
        XCTAssertFalse(wc.game?.panel?.rows.isEmpty ?? true)
        let house = try Fixture.decode(AppView.self, "appview-game-house-demolish")
        XCTAssertEqual(house.game?.panel?.title, "House · Level 3/5")
        let menu = try Fixture.decode(AppView.self, "appview-game-buildmenu")
        XCTAssertFalse(menu.game?.buildMenu?.cards.isEmpty ?? true)
        let placing = try Fixture.decode(AppView.self, "appview-game-placing")
        XCTAssertEqual(placing.game?.placingPill?.type, "woodcutter")
        XCTAssertTrue(placing.game?.confirm?.text.hasPrefix("Woodcutter here?") ?? false)
        let tip = try Fixture.decode(AppView.self, "appview-game-nerd-tip")
        XCTAssertEqual(tip.game?.nerd?.title, "Nerd mode")
        XCTAssertNotNil(tip.game?.tip)
    }

    func testKeyboard() throws {
        XCTAssertFalse(try Fixture.decode(AppView.self, "appview-menu").keyboard)
        let v = try Fixture.decode(AppView.self, "appview-menu-keyboard")
        XCTAssertTrue(v.keyboard)
        XCTAssertEqual(v.menu?.controlsTitle, "Controls")
        XCTAssertEqual(v.commands.newGame.enabled, false)
        XCTAssertEqual(v.commands.pause.id, "top.pause")
        XCTAssertTrue(try Fixture.decode(AppView.self, "appview-main").commands.newGame.enabled)
        XCTAssertTrue(CoreJSON.encode(InitData(version: "1", known: [], current: nil, nerd: false, keyboard: true, buildBarOpen: true, manualBase: "", randomSeed: 1, epochMs: 0, nowMs: 0)).contains("\"keyboard\":true"))
    }

    func testOverlays() throws {
        XCTAssertEqual(try Fixture.decode(AppView.self, "appview-menu").menu?.title, "Menu")
        XCTAssertEqual(try Fixture.decode(AppView.self, "appview-stats").stats?.title, "Statistics")
        let research = try Fixture.decode(AppView.self, "appview-research")
        XCTAssertEqual(research.overlay, .research)
        XCTAssertEqual(research.research?.title, "Research book")
        XCTAssertFalse(research.research?.groups.isEmpty ?? true)
        let market = try Fixture.decode(AppView.self, "appview-market")
        XCTAssertEqual(market.overlay, .market)
        XCTAssertFalse(market.market?.goods.isEmpty ?? true)
        let help = try Fixture.decode(AppView.self, "appview-help")
        XCTAssertEqual(help.help?.url, "https://plebus.milan-kostic.ch/manual/building-caravan.html")
        XCTAssertEqual(help.help?.open, true)
        let victory = try Fixture.decode(AppView.self, "appview-victory-paused")
        XCTAssertEqual(victory.overlay, .victory)
        XCTAssertEqual(victory.victory?.title, "You win!")
        XCTAssertNotNil(victory.game?.pauseBanner)
        XCTAssertTrue(try Fixture.decode(AppView.self, "appview-offline").offline)
    }

    func testScene() throws {
        let s = try Fixture.decode(SceneView.self, "scene-midgame")
        XCTAssertEqual(s.width, 128)
        XCTAssertEqual(s.height, 80)
        XCTAssertEqual(s.myId, "bot")
        XCTAssertGreaterThan(s.buildings.count, 50)
        XCTAssertNotNil(s.wilds)
        XCTAssertNotNil(s.ground)
        XCTAssertNotNil(s.territories)
        XCTAssertNotNil(s.selection)
        let bar = try XCTUnwrap(s.buildings.compactMap(\.bar).first)
        XCTAssertGreaterThanOrEqual(bar.fraction(now: s.at, at: s.at, pace: s.pace), 0)
        let delta = try Fixture.decode(SceneView.self, "scene-placing")
        XCTAssertNil(delta.wilds)
        XCTAssertEqual(delta.placing?.type, "woodcutter")
        let merged = delta.merged(over: s)
        XCTAssertEqual(merged.wilds, s.wilds)
        XCTAssertEqual(merged.ground, s.ground)
        XCTAssertEqual(merged.territories, s.territories)
        XCTAssertEqual(merged.forest, s.forest)
        XCTAssertEqual(merged.placing, delta.placing)
    }

    /// A played game's scene deltas (#104), merged one over the other as GameDriver does, end
    /// up as the core's full scene.
    func testSceneDeltasMerge() throws {
        let sequence = try Fixture.decode(SceneSequence.self, "scenes-deltas")
        XCTAssertGreaterThan(sequence.deltas.count, 10)
        XCTAssertTrue(sequence.deltas.dropFirst().contains { $0.territories != nil }, "a territory change")
        XCTAssertTrue(sequence.deltas.dropFirst().contains { $0.wilds == nil }, "deltas leave parts out")
        var scene: SceneView?
        for delta in sequence.deltas { scene = delta.merged(over: scene) }
        XCTAssertEqual(scene, sequence.expected)
    }

    /// VoiceOver labels from the core (#100): icon and number buttons get words.
    func testSpokenLabels() throws {
        let market = try XCTUnwrap(Fixture.decode(AppView.self, "appview-market").market)
        let plus = try XCTUnwrap(market.goods.flatMap(\.buy).first { $0.id.hasPrefix("market.trade:") && $0.id.hasSuffix(":10") })
        XCTAssertTrue(plus.spokenLabel.hasPrefix("Buy 10 "), plus.spokenLabel)
        let news = try XCTUnwrap(Fixture.decode(AppView.self, "appview-game").game?.topBar)
        XCTAssertEqual(news.stats.spokenLabel, "Statistics")
        XCTAssertEqual(news.speed.options.first?.a11y, "Speed 1 times")
        XCTAssertTrue(try XCTUnwrap(Fixture.decode(AppView.self, "appview-game-woodcutter-selected").game?.mapLabel).contains("Woodcutter level"))
    }

    func testTerrainArtOutput() throws {
        let t = try Fixture.decode(TerrainView.self, "terrain-small")
        XCTAssertEqual(t.tiles.count, t.width * t.height)
        XCTAssertEqual(t.seed, 4242)
        XCTAssertEqual(t.code(x: -1, y: 0), "g")
        let art = try Fixture.decode(ArtCatalog.self, "art")
        XCTAssertEqual(art.cell, 192)
        guard case .svg = art.goods["wood"] else { return XCTFail("wood is a vector good") }
        XCTAssertFalse(art.buildings.isEmpty)
        let build = try Fixture.decode(CoreOutput.self, "output-build")
        XCTAssertEqual(build.send.first?["t"], .string("build"))
        XCTAssertEqual(build.haptic, .light)
        XCTAssertTrue(build.sceneChanged)
        let store = try Fixture.decode(CoreOutput.self, "output-store")
        XCTAssertEqual(store.store, [.buildBarOpen(false)])
        let conn = try Fixture.decode(CoreOutput.self, "output-connection")
        XCTAssertEqual(conn.send.first?.jsonString(), "{\"t\":\"listGames\"}")
    }

    func testUnknownValuesDoNotFail() throws {
        let part = try CoreJSON.decode([Part].self, #"[{"text":"a","tone":"sparkly"},{"newKind":1},{"countdown":{"untilMs":2500,"at":100,"pace":1}}]"#)
        XCTAssertEqual(part[0], .text("a", bold: false, tone: .unknown))
        XCTAssertEqual(part[1], .unknown)
        guard case .countdown(let cd) = part[2] else { return XCTFail() }
        XCTAssertEqual(cd.seconds(now: 100), 3)
        XCTAssertEqual(cd.seconds(now: 1100), 2)
        XCTAssertEqual(cd.seconds(now: 9999), 0)
        XCTAssertEqual(try CoreJSON.decode(Screen.self, #""space""#), .unknown)
    }

    func testSettingsFixture() throws {
        let view = try Fixture.decode(AppView.self, "appview-settings")
        XCTAssertEqual(view.overlay, .settings)
        XCTAssertEqual(view.uiScale, 1.5)
        XCTAssertEqual(view.settings?.uiScale.options.count, 5)
        XCTAssertEqual(view.settings?.close.id, "settings.close")
        XCTAssertNil(view.menu)
    }
}

/// fixtures.test.ts scenes-deltas: what scene(known) returned after each state, and the full scene at the end.
struct SceneSequence: Decodable {
    let deltas: [SceneView]
    let expected: SceneView
}
