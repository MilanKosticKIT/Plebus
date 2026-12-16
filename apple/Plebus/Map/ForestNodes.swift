import PlebusKit
import SpriteKit
import UIKit

// Port of scene.ts updateTree, placeRegrowth, setForest (drawn fallback) and setOre. Which tree is
// hidden or thinner, which regrowth picture and which ore vein: all from the core's SceneView.

@MainActor
final class ForestNodes {
    private let layer: SKNode
    /// Cells whose map tree is currently not full (hidden or thinner).
    private var changedTrees: Set<Int> = []

    init(layer: SKNode) {
        self.layer = layer
    }

    func clear() {
        layer.removeAllChildren()
        changedTrees = []
    }

    /// scene.ts updateTree: a map tree shows how much wood its cell still holds (full, 0.82, 0.64)
    /// or is hidden. Cells that left the list are back to full.
    func applyTrees(_ trees: [TreeLook], treesByCell: [Int: SKSpriteNode]) {
        var now = Set<Int>()
        for look in trees {
            now.insert(look.cell)
            guard let tree = treesByCell[look.cell] else { continue }
            tree.isHidden = !look.visible
            // `size` stays the base size; the scale thins the tree towards its foot (anchor at the bottom).
            tree.setScale(CGFloat(look.factor))
        }
        for cell in changedTrees where !now.contains(cell) {
            guard let tree = treesByCell[cell] else { continue }
            tree.isHidden = false
            tree.setScale(1)
        }
        changedTrees = now
    }

    /// scene.ts placeRegrowth (painted stage per changed cell, nearer cells in front) or the drawn
    /// shapes of setForest when the picture is missing.
    func applyMarks(_ marks: [ForestMark], mapWidth: Int) {
        layer.removeAllChildren()
        guard mapWidth > 0 else { return }
        for mark in marks {
            let col = Double(mark.cell % mapWidth)
            let row = Double(mark.cell / mapWidth)
            if let art = mark.art, let texture = MapArt.texture(art) {
                // As big as a map tree (terrain.ts), standing on the cell's bottom edge (REGROWTH_FOOT 152/160).
                let x = col * mapTile + mapTile / 2
                let y = row * mapTile + mapTile - 2
                let sprite = SKSpriteNode(texture: texture, size: CGSize(width: 40, height: 40))
                sprite.anchorPoint = CGPoint(x: 0.5, y: 1 - 152.0 / 160.0)
                sprite.position = mapPoint(x, y)
                // zIndex = y in the browser; the cell index sorts by y, then x.
                sprite.zPosition = 0.1 + CGFloat(mark.cell) * 0.00001
                layer.addChild(sprite)
            } else if let shape = mark.shape {
                let node = fallbackShape(shape, wood: mark.wood, cx: col * mapTile + mapTile / 2, cy: row * mapTile + mapTile / 2)
                node.zPosition = 0
                layer.addChild(node)
            }
        }
    }

    // ART-FALLBACK: stumps, seedlings and young forest drawn with shapes (scene.ts setForest),
    // only when medieval-forest-regrowth.webp cannot be read — the browser's own fallback.
    private func fallbackShape(_ shape: ForestMark.Shape, wood: Double, cx: Double, cy: Double) -> SKNode {
        let node = SKNode()
        func add(_ path: CGPath, _ color: UIColor) {
            node.addChild(shapeNode(path, fill: color, stroke: nil))
        }
        func circle(_ x: Double, _ y: Double, _ r: Double) -> CGPath { MapTextures.circle(x, y, r) }
        func ellipse(_ x: Double, _ y: Double, _ rx: Double, _ ry: Double) -> CGPath {
            CGPath(ellipseIn: CGRect(x: x - rx, y: y - ry, width: 2 * rx, height: 2 * ry), transform: nil)
        }
        switch shape {
        case .seedlings:
            // Seedlings in dug soil.
            add(ellipse(cx, cy + 6, 11, 6), UIColor(css: "#5b4126", alpha: 0.75))
            for d in [(-5.0, 4.0), (4.0, 6.0), (0.0, 1.0)] {
                add(CGPath(rect: CGRect(x: cx + d.0 - 0.75, y: cy + d.1 - 5, width: 1.5, height: 5), transform: nil), UIColor(css: "#6b4f2a"))
                add(circle(cx + d.0, cy + d.1 - 6, 2.6), UIColor(css: "#6fbf4a"))
            }
        case .stumps:
            // Stumps on a clearing.
            for s in [(-7.0, -3.0, 3.4), (5.0, -6.0, 2.8), (2.0, 6.0, 3.2), (-4.0, 8.0, 2.4)] {
                add(circle(cx + s.0, cy + s.1 + 1.5, s.2), UIColor(css: "#3b2a18", alpha: 0.8))
                add(circle(cx + s.0, cy + s.1, s.2), UIColor(css: "#9a7448"))
                add(circle(cx + s.0, cy + s.1, s.2 * 0.45), UIColor(css: "#c79e6a"))
            }
        case .young:
            // Young forest planted on meadow: the map has no tree sprite there.
            let r = 4 + wood
            add(ellipse(cx, cy + 9, r, r * 0.4), UIColor.black.withAlphaComponent(0.2))
            add(circle(cx - 4, cy + 2, r * 0.8), UIColor(css: "#2f6b2c"))
            add(circle(cx + 4, cy, r * 0.85), UIColor(css: "#3d8a36"))
            add(circle(cx, cy - 4, r * 0.75), UIColor(css: "#4fa443"))
        case .unknown:
            break
        }
        // Children keep their insertion order inside the mark.
        for (i, child) in node.children.enumerated() { child.zPosition = CGFloat(i) * 0.0001 }
        return node
    }
}

/// scene.ts setOre: a vein over its mountain cell, row 0 with ore, row 1 empty.
@MainActor
final class OreNodes {
    private let layer: SKNode

    init(layer: SKNode) {
        self.layer = layer
    }

    func clear() {
        layer.removeAllChildren()
    }

    func apply(_ ore: [OreMark], mapWidth: Int) {
        layer.removeAllChildren()
        guard mapWidth > 0 else { return }
        for (i, mark) in ore.enumerated() {
            let cell = ArtCell(file: "terrain-ore.webp", col: mark.variant, row: mark.full ? 0 : 1)
            guard let texture = MapArt.texture(cell) else { continue }
            let side = mapTile * 2.2
            // Larger than the cell so it reads on the mountain, standing on its bottom edge.
            let sprite = SKSpriteNode(texture: texture, size: CGSize(width: side, height: side))
            sprite.anchorPoint = CGPoint(x: 0.5, y: 1 - 150.0 / 192.0) // the rock's foot in the 192 px cell
            sprite.position = mapPoint(
                Double(mark.cell % mapWidth) * mapTile + mapTile / 2,
                Double(mark.cell / mapWidth) * mapTile + mapTile * 0.95)
            sprite.zPosition = CGFloat(i) * 0.0001
            layer.addChild(sprite)
        }
    }
}
