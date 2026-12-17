import PlebusKit
import SpriteKit
import UIKit

// Port of scene.ts setState / createBuildingView / animate / animateTrader, art.ts drawPlate,
// drawPause and drawWarning. The values (art, bar formula, colour, status, berth, trader) come
// from the core's SceneBuilding; here they are only shown.

private let size = mapBuildingSize
private let barWidth: Double = 44

/// Order of the parts inside a building (Pixi child order: berth, ship, plate, art, badge+level, bar, status).
private enum PartZ {
    static let berth: CGFloat = 0
    static let ship: CGFloat = 0.0001
    static let plate: CGFloat = 0.0002
    static let art: CGFloat = 0.0003
    static let badge: CGFloat = 0.0004
    static let track: CGFloat = 0.0005
    static let fill: CGFloat = 0.0006
    static let status: CGFloat = 0.0007
}

/// The drawn parts, rendered once per colour / level into textures.
@MainActor
private enum BuildingTextures {
    static var plates: [String: SKTexture] = [:]
    static var berths: [String: SKTexture] = [:]
    static var badges: [String: SKTexture] = [:]
    static var trackTexture: SKTexture?
    static var fillTexture: SKTexture?
    static var pauseTexture: SKTexture?
    static var warningTexture: SKTexture?

    /// art.ts drawPlate: a shadow and the owner's coloured plate.
    static func plate(_ color: String) -> SKTexture {
        if let t = plates[color] { return t }
        let c = UIColor(css: color)
        let t = MapTextures.render(width: size, height: size) { ctx in
            MapTextures.fill(ctx, roundRectPath(4, 6, size - 6, size - 6, 10), UIColor.black.withAlphaComponent(0.25))
            let plate = roundRectPath(2, 2, size - 4, size - 4, 10)
            MapTextures.fill(ctx, plate, c.withAlphaComponent(0.28))
            MapTextures.stroke(ctx, plate, c.withAlphaComponent(0.9), width: 2)
        }
        plates[color] = t
        return t
    }

    /// The berth: the 2 × 2 the ship or wagon keeps free beside the post, in the owner's colour.
    static func berth(_ color: String) -> SKTexture {
        if let t = berths[color] { return t }
        let c = UIColor(css: color)
        let t = MapTextures.render(width: size, height: size) { ctx in
            let path = roundRectPath(4, 4, size - 8, size - 8, 10)
            MapTextures.fill(ctx, path, c.withAlphaComponent(0.12))
            MapTextures.stroke(ctx, path, c.withAlphaComponent(0.55), width: 2)
        }
        berths[color] = t
        return t
    }

    /// The level badge: circle r 9 (fill #0f172a, 2 pt stroke in the owner's colour), bold 11 pt
    /// white number. Drawn in a 22 × 22 box centred on (SIZE − 10, 10).
    static func badge(level: Int, color: String) -> SKTexture {
        let key = "\(level)|\(color)"
        if let t = badges[key] { return t }
        let c = UIColor(css: color)
        let t = MapTextures.render(width: 22, height: 22) { ctx in
            let circle = MapTextures.circle(11, 11, 9)
            MapTextures.fill(ctx, circle, UIColor(css: "#0f172a"))
            MapTextures.stroke(ctx, circle, c, width: 2)
            let text = NSAttributedString(string: String(level), attributes: [
                .font: UIFont.systemFont(ofSize: 11, weight: .bold),
                .foregroundColor: UIColor.white,
            ])
            let box = text.size()
            text.draw(at: CGPoint(x: 11 - box.width / 2, y: 11 - box.height / 2))
        }
        badges[key] = t
        return t
    }

    /// The bar's dark track.
    static func track() -> SKTexture {
        if let t = trackTexture { return t }
        let t = MapTextures.render(width: barWidth, height: 5) { ctx in
            MapTextures.fill(ctx, roundRectPath(0, 0, barWidth, 5, 2.5), UIColor.black.withAlphaComponent(0.55))
        }
        trackTexture = t
        return t
    }

    /// The bar's white fill, tinted and scaled per frame.
    static func fill() -> SKTexture {
        if let t = fillTexture { return t }
        let t = MapTextures.render(width: barWidth, height: 5) { ctx in
            MapTextures.fill(ctx, roundRectPath(0, 0, barWidth, 5, 2.5), UIColor.white)
        }
        fillTexture = t
        return t
    }

    /// scene.ts drawPause, in a 24 × 24 box at the building's top-left.
    static func pause() -> SKTexture {
        if let t = pauseTexture { return t }
        let t = MapTextures.render(width: 24, height: 24) { ctx in
            MapTextures.fill(ctx, MapTextures.circle(12, 12, 9), UIColor(css: "#0f172a", alpha: 0.85))
            MapTextures.fill(ctx, CGPath(rect: CGRect(x: 8, y: 7, width: 3, height: 10), transform: nil), UIColor(css: "#e2e8f0"))
            MapTextures.fill(ctx, CGPath(rect: CGRect(x: 13, y: 7, width: 3, height: 10), transform: nil), UIColor(css: "#e2e8f0"))
        }
        pauseTexture = t
        return t
    }

    /// scene.ts drawWarning.
    static func warning() -> SKTexture {
        if let t = warningTexture { return t }
        let t = MapTextures.render(width: 24, height: 24) { ctx in
            MapTextures.fill(ctx, MapTextures.circle(12, 12, 9), UIColor(css: "#dc2626"))
            MapTextures.fill(ctx, CGPath(rect: CGRect(x: 10.5, y: 6, width: 3, height: 8), transform: nil), UIColor.white)
            MapTextures.fill(ctx, MapTextures.circle(12, 17, 1.6), UIColor.white)
        }
        warningTexture = t
        return t
    }
}

/// One building on the map (scene.ts BuildingView).
@MainActor
private final class BuildingNode {
    let root = SKNode()
    let art: SKSpriteNode
    let badge: SKSpriteNode
    let bar = SKNode()
    let fill: SKSpriteNode
    let status: SKSpriteNode
    let key: String
    var ship: SKSpriteNode?
    var data: SceneBuilding
    var artCell: ArtCell
    var level: Int
    var statusKind: SceneBuilding.Status?
    var shipTexture: SKTexture?

    init(_ b: SceneBuilding) {
        data = b
        key = b.key
        artCell = b.art
        level = b.level
        // All stored properties first (from locals), then the tree is put together.
        let artSprite = topLeftSprite(MapArt.texture(b.art), x: 0, y: 0, width: size, height: size)
        art = artSprite
        let badgeSprite = SKSpriteNode(texture: BuildingTextures.badge(level: b.level, color: b.color), size: CGSize(width: 22, height: 22))
        badge = badgeSprite
        // The bar: a dark track and a white fill at full width, tinted and scaled per frame.
        let x = (size - barWidth) / 2
        let fillSprite = topLeftSprite(BuildingTextures.fill(), x: x, y: size - 9, width: barWidth, height: 5)
        fill = fillSprite
        let statusSprite = topLeftSprite(nil, x: 0, y: 0, width: 24, height: 24)
        status = statusSprite

        root.position = mapPoint(Double(b.x) * mapTile, Double(b.y) * mapTile)

        let plate = topLeftSprite(BuildingTextures.plate(b.color), x: 0, y: 0, width: size, height: size)
        plate.zPosition = PartZ.plate
        root.addChild(plate)

        artSprite.zPosition = PartZ.art
        root.addChild(artSprite)

        badgeSprite.position = mapPoint(size - 10, 10)
        badgeSprite.zPosition = PartZ.badge
        root.addChild(badgeSprite)

        let track = topLeftSprite(BuildingTextures.track(), x: x, y: size - 9, width: barWidth, height: 5)
        track.zPosition = PartZ.track
        fillSprite.zPosition = PartZ.fill
        fillSprite.colorBlendFactor = 1
        bar.addChild(track)
        bar.addChild(fillSprite)
        bar.isHidden = true
        root.addChild(bar)

        statusSprite.zPosition = PartZ.status
        statusSprite.isHidden = true
        root.addChild(statusSprite)
    }
}

/// All buildings; rebuilt per state, animated per frame (bars, traders).
@MainActor
final class BuildingNodes {
    private let layer: SKNode
    private var views: [Int: BuildingNode] = [:]
    /// Views with a bar or a trader: the only ones touched per frame.
    private var animated: [BuildingNode] = []

    init(layer: SKNode) {
        self.layer = layer
    }

    func clear() {
        layer.removeAllChildren()
        views = [:]
        animated = []
    }

    /// scene.ts setState: create, update or remove the building nodes.
    func apply(_ buildings: [SceneBuilding]) {
        var seen = Set<Int>()
        for b in buildings {
            seen.insert(b.id)
            var view = views[b.id]
            if let existing = view, existing.key != b.key {
                existing.root.removeFromParent()
                view = nil
            }
            if view == nil {
                let created = BuildingNode(b)
                layer.addChild(created.root)
                views[b.id] = created
                view = created
            }
            guard let view else { continue }
            view.data = b
            if view.artCell != b.art {
                view.artCell = b.art
                view.art.texture = MapArt.texture(b.art)
            }
            if view.level != b.level {
                view.level = b.level
                view.badge.texture = BuildingTextures.badge(level: b.level, color: b.color)
            }
            if let berth = b.berth, view.ship == nil, berth.count == 2 {
                addBerth(view, b, dx: Double(berth[0]), dy: Double(berth[1]))
            }
            if view.statusKind != b.status {
                view.statusKind = b.status
                switch b.status {
                case .pause?:
                    view.status.texture = BuildingTextures.pause()
                    view.status.isHidden = false
                case .warning?:
                    view.status.texture = BuildingTextures.warning()
                    view.status.isHidden = false
                default:
                    view.status.isHidden = true
                }
            }
            view.bar.isHidden = b.bar == nil
            if let bar = b.bar { view.fill.color = UIColor(css: bar.color) }
            if b.trader == nil { view.ship?.isHidden = true }
        }
        for (id, view) in views where !seen.contains(id) {
            view.root.removeFromParent()
            views[id] = nil
        }
        // Pixi draws the buildings in the order they were added (= by id); the same with zPosition.
        let ordered = views.values.sorted { $0.data.id < $1.data.id }
        for (rank, view) in ordered.enumerated() {
            view.root.zPosition = CGFloat(rank) * 0.001
        }
        animated = ordered.filter { $0.data.bar != nil || $0.data.trader != nil }
    }

    private func addBerth(_ view: BuildingNode, _ b: SceneBuilding, dx: Double, dy: Double) {
        let berth = topLeftSprite(BuildingTextures.berth(b.color), x: dx * size, y: dy * size, width: size, height: size)
        berth.zPosition = PartZ.berth
        view.root.addChild(berth)
        let ship = topLeftSprite(traderArt(b.type, docked: true), x: dx * size, y: dy * size, width: size, height: size)
        ship.zPosition = PartZ.ship
        ship.isHidden = true
        view.root.addChild(ship)
        view.ship = ship
    }

    private func traderArt(_ type: String, docked: Bool) -> SKTexture? {
        guard let trader = ArtStore.shared.catalog?.trader else { return nil }
        let cell: ArtCell
        if type == "harbor" {
            cell = docked ? trader.shipHere : trader.shipComing
        } else {
            cell = docked ? trader.wagonHere : trader.wagonComing
        }
        return MapArt.texture(cell)
    }

    /// scene.ts animate: per frame only the bar's width/visibility and the trader's ship.
    func animate(now: Double, at: Double, pace: Double) {
        let elapsed = (now - at) * pace
        for view in animated {
            let b = view.data
            if let bar = b.bar {
                let fraction = bar.fraction(now: now, at: at, pace: pace)
                view.fill.isHidden = fraction <= 0
                view.fill.xScale = CGFloat(fraction)
            }
            if let trader = b.trader, let ship = view.ship, let berth = b.berth, berth.count == 2 {
                animateTrader(b, trader, ship: ship, view: view, dx: Double(berth[0]), dy: Double(berth[1]), elapsed: elapsed)
            }
        }
    }

    /// scene.ts animateTrader: the ship at the quay, or sailing in shortly before it arrives.
    private func animateTrader(_ b: SceneBuilding, _ trader: SceneBuilding.Trader, ship: SKSpriteNode, view: BuildingNode, dx: Double, dy: Double, elapsed: Double) {
        let left = trader.timerMs - elapsed
        let approachMs = trader.approachMs > 0 ? trader.approachMs : 12_000
        let approaching = !trader.docked && left < approachMs
        ship.isHidden = !(trader.docked || approaching)
        if ship.isHidden { return }
        let texture = traderArt(b.type, docked: trader.docked)
        if view.shipTexture !== texture {
            view.shipTexture = texture
            ship.texture = texture
        }
        // Comes in from further out, along the direction away from the post, and stops on the berth.
        // Reduce Motion (#100): no sailing in, the ship is simply at the berth.
        let moving = approaching && !UIAccessibility.isReduceMotionEnabled
        let out = moving ? 1 + (3 * max(0, left)) / approachMs : 1
        ship.position = mapPoint(dx * size * out, dy * size * out)
        ship.alpha = moving ? CGFloat(min(1, 1.5 - left / approachMs)) : 1
    }
}
