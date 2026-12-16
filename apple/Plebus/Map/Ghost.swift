import PlebusKit
import SpriteKit
import UIKit

// Port of scene.ts updateGhost: the placing preview (plate green/red, the berth of a trade post,
// neighbour hints, the building's art at 70 %). Where it stands and whether it fits come from
// the core (SceneView.placing.ghost).

@MainActor
final class GhostNode {
    private let root = SKNode()
    private let berthNode = SKNode()
    private let plateNode = SKNode()
    private let art: SKSpriteNode
    /// The look (ok, berth, hints): only a new look redraws the shapes; moving is a position change.
    private var key = ""
    private var artCell: ArtCell?

    init(layer: SKNode) {
        art = topLeftSprite(nil, x: 0, y: 0, width: mapBuildingSize, height: mapBuildingSize)
        art.alpha = 0.7
        berthNode.zPosition = 0
        plateNode.zPosition = 0.5
        art.zPosition = 0.6
        root.addChild(berthNode)
        root.addChild(plateNode)
        root.addChild(art)
        root.isHidden = true
        layer.addChild(root)
    }

    func apply(_ ghost: GhostView?) {
        guard let ghost else {
            root.isHidden = true
            return
        }
        root.isHidden = false
        root.position = mapPoint(Double(ghost.x) * mapTile, Double(ghost.y) * mapTile)
        if artCell != ghost.art {
            artCell = ghost.art
            art.texture = MapArt.texture(ghost.art)
        }
        let berthKey = ghost.berth.map { "\($0)" } ?? "-"
        let hintsKey = ghost.hints.map { "\($0.dx),\($0.dy),\($0.ok)" }.joined(separator: ";")
        let look = "\(ghost.ok)|\(berthKey)|\(hintsKey)"
        if look == key { return }
        key = look
        redraw(ghost)
    }

    private func redraw(_ ghost: GhostView) {
        let size = mapBuildingSize
        plateNode.removeAllChildren()
        plateNode.addChild(shapeNode(
            roundRectPath(1, 1, size - 2, size - 2, 10),
            fill: UIColor(css: ghost.ok ? "#22c55e" : "#ef4444", alpha: 0.3),
            stroke: UIColor(css: ghost.ok ? "#4ade80" : "#f87171"), lineWidth: 2))

        berthNode.removeAllChildren()
        var order: CGFloat = 0
        // A trade post shows the berth it would keep free for the ship or wagon.
        if let berth = ghost.berth, berth.count == 2 {
            let dx = Double(berth[0])
            let dy = Double(berth[1])
            let node = shapeNode(
                roundRectPath(dx * size + 3, dy * size + 3, size - 6, size - 6, 10),
                fill: UIColor(css: "#22c55e", alpha: 0.12), stroke: UIColor(css: "#4ade80", alpha: 0.8), lineWidth: 2)
            node.zPosition = order
            order += 0.0001
            berthNode.addChild(node)
        }
        // Water or mountains a fishery or quarry needs next to it; red ring when there are none.
        for hint in ghost.hints {
            let hx = Double(hint.dx) * mapTile
            let hy = Double(hint.dy) * mapTile
            let node = shapeNode(
                roundRectPath(hx + 2, hy + 2, mapTile - 4, mapTile - 4, 5),
                fill: UIColor(css: hint.ok ? "#22c55e" : "#ef4444", alpha: hint.ok ? 0.28 : 0.1),
                stroke: UIColor(css: hint.ok ? "#4ade80" : "#f87171", alpha: hint.ok ? 0.95 : 0.6), lineWidth: 2)
            node.zPosition = order
            order += 0.0001
            berthNode.addChild(node)
        }
    }
}
