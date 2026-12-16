import PlebusKit
import SpriteKit
import UIKit

// Port of scene.ts setTerritories, drawCarpet, setArea, drawSelection and the grid of setMap.
// Every node is rebuilt only when its input changed (MapScene calls on version changes).

@MainActor
final class Overlays {
    private let carpetLayer: SKNode
    private let gridLayer: SKNode
    private let borderLayer: SKNode
    private let areaLayer: SKNode
    private let selectionLayer: SKNode
    private var territories: [Territory] = []
    private var lastArea: AreaView?
    private var lastSelection: SelectionView?

    init(carpet: SKNode, grid: SKNode, borders: SKNode, area: SKNode, selection: SKNode) {
        carpetLayer = carpet
        gridLayer = grid
        borderLayer = borders
        areaLayer = area
        selectionLayer = selection
    }

    func clear() {
        for layer in [carpetLayer, gridLayer, borderLayer, areaLayer, selectionLayer] { layer.removeAllChildren() }
        territories = []
        lastArea = nil
        lastSelection = nil
    }

    // MARK: - Grid

    /// The cell grid shown while placing: one path, 1 pt white at 8 %.
    func buildGrid(width: Int, height: Int) {
        gridLayer.removeAllChildren()
        let path = CGMutablePath()
        let w = Double(width) * mapTile
        let h = Double(height) * mapTile
        for x in 0...width {
            path.move(to: CGPoint(x: Double(x) * mapTile, y: 0))
            path.addLine(to: CGPoint(x: Double(x) * mapTile, y: h))
        }
        for y in 0...height {
            path.move(to: CGPoint(x: 0, y: Double(y) * mapTile))
            path.addLine(to: CGPoint(x: w, y: Double(y) * mapTile))
        }
        gridLayer.addChild(shapeNode(path, fill: nil, stroke: UIColor.white.withAlphaComponent(0.08), lineWidth: 1))
    }

    // MARK: - Territories and carpet

    /// One closed path from loops in cell units (× TILE), browser coordinates.
    private func loopsPath(_ loops: [[CellPoint]]) -> CGPath {
        let path = CGMutablePath()
        for loop in loops {
            var first = true
            for point in loop where point.count >= 2 {
                let p = CGPoint(x: point[0] * mapTile, y: point[1] * mapTile)
                if first {
                    path.move(to: p)
                    first = false
                } else {
                    path.addLine(to: p)
                }
            }
            if !first { path.closeSubpath() }
        }
        return path
    }

    /// The outline of every territory: a soft 9 pt glow and a 2.5 pt line, round joins (#35).
    func setTerritories(_ list: [Territory], placing: Bool) {
        territories = list
        borderLayer.removeAllChildren()
        for (i, territory) in list.enumerated() {
            let color = UIColor(css: territory.color)
            let path = loopsPath(territory.loops)
            let glow = shapeNode(path, fill: nil, stroke: color.withAlphaComponent(0.16), lineWidth: 9)
            glow.lineJoin = .round
            glow.zPosition = CGFloat(i) * 0.01
            let line = shapeNode(path, fill: nil, stroke: color.withAlphaComponent(0.9), lineWidth: 2.5)
            line.lineJoin = .round
            line.zPosition = CGFloat(i) * 0.01 + 0.005
            borderLayer.addChild(glow)
            borderLayer.addChild(line)
        }
        buildCarpet()
        carpetLayer.isHidden = !placing
    }

    /// While placing a building: the own territory as a carpet (own colour 14 %), the others
    /// dimmed (black 28 %). All loops of a territory in one even-odd path: holes stay open and
    /// islands in holes are filled again, like the browser's fill + cut.
    private func buildCarpet() {
        carpetLayer.removeAllChildren()
        for (i, territory) in territories.enumerated() {
            let path = loopsPath(territory.loops)
            let fill = territory.own ? UIColor(css: territory.color, alpha: 0.14) : UIColor.black.withAlphaComponent(0.28)
            let node = shapeNode(path, fill: fill, stroke: nil)
            node.zPosition = CGFloat(i) * 0.01
            carpetLayer.addChild(node)
        }
    }

    /// Grid and carpet only while placing.
    func setPlacing(_ placing: Bool) {
        gridLayer.isHidden = !placing
        carpetLayer.isHidden = !placing
    }

    // MARK: - Area

    /// Highlights cells: the selected woodcutter's reach (green), or where it can plant (yellow).
    func setArea(_ area: AreaView?, mapWidth: Int) {
        if area == lastArea, areaLayer.children.isEmpty == (area == nil) { return }
        lastArea = area
        areaLayer.removeAllChildren()
        guard let area, mapWidth > 0, !area.cells.isEmpty else { return }
        let path = CGMutablePath()
        for cell in area.cells {
            let x = Double(cell % mapWidth) * mapTile
            let y = Double(cell / mapWidth) * mapTile
            path.addRect(CGRect(x: x + 1, y: y + 1, width: mapTile - 2, height: mapTile - 2))
        }
        let color = UIColor(css: area.plant ? "#facc15" : "#4ade80")
        let node = shapeNode(path, fill: color.withAlphaComponent(area.plant ? 0.22 : 0.14), stroke: color.withAlphaComponent(0.6), lineWidth: 1)
        areaLayer.addChild(node)
    }

    // MARK: - Selection

    /// A white 3 pt rounded frame around the selected building's footprint, its berth included.
    func setSelection(_ selection: SelectionView?) {
        if selection == lastSelection, selectionLayer.children.isEmpty == (selection == nil) { return }
        lastSelection = selection
        selectionLayer.removeAllChildren()
        guard let s = selection else { return }
        let x0 = Double(s.x0) * mapTile
        let y0 = Double(s.y0) * mapTile
        let path = roundRectPath(x0 - 1, y0 - 1, Double(s.x1 + 1) * mapTile - x0 + 2, Double(s.y1 + 1) * mapTile - y0 + 2, 11)
        selectionLayer.addChild(shapeNode(path, fill: nil, stroke: UIColor.white.withAlphaComponent(0.95), lineWidth: 3))
    }
}
