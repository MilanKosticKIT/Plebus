import PlebusKit
import SpriteKit
import UIKit

// Port of client/src/terrain.ts (drawTerrainChunk, variantAt, hash) and the terrain part of
// scene.ts setMap (meadow tiling, chunks of CHUNK cells, shoreline). Same numbers, same order.

/// Terrain is built in square chunks of this many cells; only visible chunks are shown (scene.ts CHUNK).
let mapChunk = 32

private let atlasCell = 160
private let variants = 4
/// Rows of the atlases, from top to bottom (terrain.ts MOUNTAIN_ROWS / VEGETATION_ROWS).
private enum MountainRow: Int { case isolated = 0, summit = 1, saddle = 2, spur = 3 }
private enum VegetationRow: Int { case deciduous = 0, mixed = 1, detail = 2 }

/// Cheap deterministic hash in [0, 1) for per-tile variation (terrain.ts hash).
func terrainHash(_ x: Double, _ y: Double) -> Double {
    let h = sin(x * 127.1 + y * 311.7) * 43758.5453
    return h - h.rounded(.down)
}

/// The terrain atlases cut into 160 px cells (terrain.ts loadTerrainArt).
@MainActor
private struct TerrainArt {
    let mountains: [[SKTexture?]]
    let vegetation: [[SKTexture?]]

    init() {
        mountains = (0..<4).map { row in
            (0..<variants).map { col in MapArt.cell("medieval-mountains.webp", col: col, row: row, cell: atlasCell) }
        }
        vegetation = (0..<3).map { row in
            (0..<variants).map { col in MapArt.cell("medieval-vegetation.webp", col: col, row: row, cell: atlasCell) }
        }
    }

    func mountain(_ feature: MountainRow, _ x: Int, _ y: Int) -> SKTexture? {
        let row = feature.rawValue
        return variantAt(mountains[row], Double(x) + Double(row) * 0.37, Double(y))
    }

    func vegetation(_ feature: VegetationRow, _ x: Int, _ y: Int) -> SKTexture? {
        variantAt(vegetation[feature.rawValue], Double(x) + 0.28, Double(y) + 0.73)
    }

    private func variantAt(_ row: [SKTexture?], _ x: Double, _ y: Double) -> SKTexture? {
        let i = Int((terrainHash(x, y) * Double(row.count)).rounded(.down))
        return row[max(0, min(row.count - 1, i))]
    }
}

/// The map's ground, ridges and features, built once per map (`TerrainView.key`).
@MainActor
final class TerrainBuilder {
    struct Chunk {
        let ground: SKNode
        let ridges: SKNode
        let features: SKNode
        /// Top-left corner in world points (browser coordinates).
        let x: Double
        let y: Double
    }

    private let groundLayer: SKNode
    private let ridgeLayer: SKNode
    private let featureLayer: SKNode
    private var art: TerrainArt?

    private(set) var chunks: [Chunk] = []
    /// The map's tree sprites by cell index, for ForestNodes (thinner, hidden).
    private(set) var treesByCell: [Int: SKSpriteNode] = [:]
    private(set) var width = 0
    private(set) var height = 0
    private(set) var tiles: [UInt8] = []
    /// Bumps per map; background shore painting for an older map is dropped.
    private var generation = 0
    /// Told how many shore chunks a new map waits for and when each is on the map, so the map
    /// can stay covered until the coast is complete (Auftrag 38).
    var shoreGate: ReadyGate?

    init(groundLayer: SKNode, ridgeLayer: SKNode, featureLayer: SKNode) {
        self.groundLayer = groundLayer
        self.ridgeLayer = ridgeLayer
        self.featureLayer = featureLayer
    }

    func clear() {
        generation += 1
        groundLayer.removeAllChildren()
        ridgeLayer.removeAllChildren()
        featureLayer.removeAllChildren()
        chunks = []
        treesByCell = [:]
        width = 0
        height = 0
        tiles = []
    }

    /// scene.ts setMap (terrain part): meadow, then per chunk shore + details, ridges, features.
    func build(_ terrain: TerrainView) {
        clear()
        if art == nil { art = TerrainArt() }
        guard let art else { return }
        width = terrain.width
        height = terrain.height
        var codes = Array(terrain.tiles.utf8)
        // Defensive: a short string reads as ocean like the browser's `tiles[i] ?? 'ocean'`.
        if codes.count < width * height {
            codes.append(contentsOf: [UInt8](repeating: TerrainCode.ocean, count: width * height - codes.count))
        }
        tiles = codes

        // The meadow under everything, repeating across the map (TilingSprite, scale 1).
        if let meadow = MapArt.plain("medieval-meadow.webp") {
            let node = tiledNode(
                texture: meadow, pixelSize: MapArt.pixelSize("medieval-meadow.webp"), scale: 1,
                x: 0, y: 0, width: Double(width) * mapTile, height: Double(height) * mapTile)
            node.zPosition = 0
            groundLayer.addChild(node)
        }

        let ocean = MapArt.plain("medieval-ocean.webp")
        let oceanPixels = MapArt.pixelSize("medieval-ocean.webp")
        let water = PixelImage.load(ArtStore.shared.atlas("medieval-ocean.webp"))
        let sand = PixelImage.load(ArtStore.shared.atlas("medieval-sand.webp"))
        var painter: ShorePainter?
        if let water, let sand {
            painter = ShorePainter(width: width, height: height, tiles: tiles, water: water, sand: sand)
        }

        // Shore squares to paint off the main thread, per chunk.
        var jobs: [(chunk: Int, squares: [ShoreSquare])] = []
        var index = 0
        var cy = 0
        while cy < height {
            var cx = 0
            while cx < width {
                let right = min(cx + mapChunk, width)
                let bottom = min(cy + mapChunk, height)
                let chunk = drawChunk(art, cx, cy, right, bottom, index: index)
                if let painter {
                    let squares = painter.squares(x0: cx, y0: cy, x1: right, y1: bottom)
                    // Deep water at once (shared ocean texture at 2×), shore bitmaps later.
                    for square in squares where square.deep {
                        if let ocean {
                            let node = tiledNode(
                                texture: ocean, pixelSize: oceanPixels, scale: 2,
                                x: square.px, y: square.py, width: square.width, height: square.height)
                            node.zPosition = 1
                            chunk.ground.addChild(node)
                        }
                    }
                    let shore = squares.filter { !$0.deep }
                    if !shore.isEmpty { jobs.append((chunk: index, squares: shore)) }
                }
                groundLayer.addChild(chunk.ground)
                ridgeLayer.addChild(chunk.ridges)
                featureLayer.addChild(chunk.features)
                chunks.append(chunk)
                index += 1
                cx += mapChunk
            }
            cy += mapChunk
        }
        let round = shoreGate?.start(jobs: painter == nil ? 0 : jobs.count) ?? 0
        if let painter { paintShore(painter, jobs, round: round) }
    }

    /// Paints the shore bitmaps in the background and adds them chunk by chunk.
    private func paintShore(_ painter: ShorePainter, _ jobs: [(chunk: Int, squares: [ShoreSquare])], round: Int) {
        let token = generation
        for job in jobs {
            let chunkIndex = job.chunk
            let squares = job.squares
            Task.detached(priority: .userInitiated) { [weak self] in
                // Shore painting per chunk (#103): a signpost here, the time recorded on main.
                let state = Log.signposter.beginInterval("part", id: Log.signposter.makeSignpostID(), "map.shore")
                let start = CACurrentMediaTime()
                var painted: [PaintedShore] = []
                for square in squares {
                    if let image = painter.paint(square) { painted.append(PaintedShore(square: square, image: image)) }
                }
                Log.signposter.endInterval("part", state)
                let ms = (CACurrentMediaTime() - start) * 1000
                let result = painted
                await self?.addShore(result, chunk: chunkIndex, token: token, ms: ms, round: round)
            }
        }
    }

    private func addShore(_ painted: [PaintedShore], chunk index: Int, token: Int, ms: Double, round: Int) {
        Measure.record("map.shore", ms: ms)
        // After this chunk's sprites are in (defer), the gate may uncover the map.
        defer { shoreGate?.done(round: round) }
        guard token == generation, index < chunks.count else { return }
        let ground = chunks[index].ground
        for item in painted {
            let full = SKTexture(cgImage: item.image)
            full.filteringMode = .linear
            let cw = CGFloat(item.image.width)
            let ch = CGFloat(item.image.height)
            // The frame (1, 1, w, h) of the canvas: one sample cut off on each side.
            let texture = SKTexture(rect: CGRect(x: 1 / cw, y: 1 / ch, width: (cw - 2) / cw, height: (ch - 2) / ch), in: full)
            let sprite = topLeftSprite(texture, x: item.square.px, y: item.square.py, width: item.square.width, height: item.square.height)
            sprite.zPosition = 1
            ground.addChild(sprite)
        }
    }

    // MARK: - drawTerrainChunk

    private func code(_ x: Int, _ y: Int) -> UInt8 {
        let i = y * width + x
        return i >= 0 && i < tiles.count ? tiles[i] : TerrainCode.ocean
    }

    private func inside(_ x: Int, _ y: Int) -> Bool { x >= 0 && y >= 0 && x < width && y < height }
    private func isMountain(_ x: Int, _ y: Int) -> Bool { inside(x, y) && code(x, y) == TerrainCode.mountain }
    private func isForest(_ x: Int, _ y: Int) -> Bool { inside(x, y) && code(x, y) == TerrainCode.forest }

    /// Draws the details and raised terrain originating in this chunk's cells.
    private func drawChunk(_ art: TerrainArt, _ x0: Int, _ y0: Int, _ x1: Int, _ y1: Int, index: Int) -> Chunk {
        let ground = SKNode()
        let ridges = SKNode()
        let features = SKNode()
        // Pixi draws in insertion order and chunk after chunk; with `ignoresSiblingOrder` the
        // same order comes from zPosition: chunk offset + a tiny step per sprite.
        ridges.zPosition = CGFloat(index) * 0.05
        features.zPosition = CGFloat(index) * 0.05
        var groundCount = 0
        var ridgeCount = 0
        var featureCount = 0
        let step: CGFloat = 0.00002

        for y in y0..<y1 {
            for x in x0..<x1 {
                let t = code(x, y)
                if TerrainCode.isWater(t) { continue }
                let px = Double(x) * mapTile
                let py = Double(y) * mapTile
                let h = terrainHash(Double(x), Double(y))
                let centerX = px + mapTile / 2
                let baseY = py + mapTile - 2
                let relief = terrainHash(Double(x) + 0.57, Double(y) + 0.31) - 0.5
                if t == TerrainCode.mountain {
                    let east = isMountain(x + 1, y)
                    let south = isMountain(x, y + 1)
                    let inRange = east || south || isMountain(x - 1, y) || isMountain(x, y - 1)

                    // Each shared edge belongs to one chunk, even when its other cell is in a different chunk.
                    if east {
                        let s = terrainSprite(art.mountain(.saddle, x, y), px + mapTile, baseY - 1, 47, 66)
                        s.zPosition = CGFloat(ridgeCount) * step
                        ridgeCount += 1
                        ridges.addChild(s)
                    }
                    if south {
                        let s = terrainSprite(art.mountain(.spur, x, y), centerX, baseY + mapTile / 2, 37, 51)
                        s.zPosition = CGFloat(ridgeCount) * step
                        ridgeCount += 1
                        ridges.addChild(s)
                    }
                    let peak = terrainSprite(
                        art.mountain(inRange ? .summit : .isolated, x, y),
                        centerX + relief * 5, baseY + relief * 3, (inRange ? 45 : 40) + relief * 5, 56 + relief * 16)
                    peak.zPosition = CGFloat(featureCount) * step
                    featureCount += 1
                    features.addChild(peak)
                } else if t == TerrainCode.forest {
                    var neighbors = 0
                    if isForest(x - 1, y) { neighbors += 1 }
                    if isForest(x + 1, y) { neighbors += 1 }
                    if isForest(x, y - 1) { neighbors += 1 }
                    if isForest(x, y + 1) { neighbors += 1 }
                    let canopy = art.vegetation(h < 0.6 ? .deciduous : .mixed, x, y)
                    let size = 33 + 2 * Double(neighbors) + relief * 8
                    let tree = terrainSprite(canopy, centerX + relief * 8, baseY + (h - 0.5) * 6, size, size + 5)
                    tree.zPosition = CGFloat(featureCount) * step
                    featureCount += 1
                    features.addChild(tree)
                    treesByCell[y * width + x] = tree
                } else if h > 0.78 {
                    let detail = terrainSprite(art.vegetation(.detail, x, y), centerX + relief * 10, py + 22 + relief * 8, 23, 19)
                    // Above the shore (z 1) of the same chunk, like `addChildAt(shore, 0)`.
                    detail.zPosition = 2 + CGFloat(groundCount) * step
                    groundCount += 1
                    ground.addChild(detail)
                }
            }
        }
        return Chunk(ground: ground, ridges: ridges, features: features, x: Double(x0) * mapTile, y: Double(y0) * mapTile)
    }

    /// terrain.ts terrainSprite: anchor (0.5, 1) in the browser = (0.5, 0) here.
    private func terrainSprite(_ texture: SKTexture?, _ x: Double, _ y: Double, _ width: Double, _ height: Double) -> SKSpriteNode {
        let sprite = SKSpriteNode(texture: texture, size: CGSize(width: width, height: height))
        sprite.anchorPoint = CGPoint(x: 0.5, y: 0)
        sprite.position = mapPoint(x, y)
        return sprite
    }
}
