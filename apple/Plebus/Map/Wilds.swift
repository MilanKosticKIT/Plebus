import PlebusKit
import SpriteKit
import UIKit

// Port of scene.ts drawPatches / drawGround and fields.ts placeWild (the layout itself comes
// from the core: SceneView.wilds and SceneView.ground).
//
// drawGround fills each kind's calm outlines with its ground texture (world-anchored, like
// Pixi's `textureSpace: 'global'`) in three fading layers. Here that is painted once per change
// into bitmaps, one per 32 × 32-cell chunk that has patch ground (only the part covered by
// shapes, 1 px per point = the texture's own resolution), then shown as plain sprites.

/// One painted piece of patch ground.
private struct GroundPiece: @unchecked Sendable {
    let rect: CGRect
    let image: CGImage
}

/// A ground image for the background painter.
private struct GroundSource: @unchecked Sendable {
    let image: CGImage
    let layers: [GroundLayer]
}

@MainActor
final class WildNodes {
    private let layer: SKNode
    private let groundNode = SKNode()
    private let spriteNode = SKNode()
    /// Bumps per change; background painting for an older one is dropped.
    private var generation = 0

    init(layer: SKNode) {
        self.layer = layer
        groundNode.zPosition = 0
        spriteNode.zPosition = 1
        layer.addChild(groundNode)
        layer.addChild(spriteNode)
    }

    func clear() {
        generation += 1
        groundNode.removeAllChildren()
        spriteNode.removeAllChildren()
    }

    /// The wild plants and animals (placeWild): anchor (0.5, anchorY) with y down, flipped by flipX.
    func applyWilds(_ wilds: [WildSprite]) {
        spriteNode.removeAllChildren()
        for (i, wild) in wilds.enumerated() {
            guard let texture = MapArt.texture(wild.art) else { continue }
            let sprite = SKSpriteNode(texture: texture, size: CGSize(width: wild.size, height: wild.size))
            sprite.anchorPoint = CGPoint(x: 0.5, y: 1 - wild.anchorY)
            sprite.position = mapPoint(wild.x, wild.y)
            if wild.flipX { sprite.xScale = -1 }
            // Pixi draws them in insertion order.
            sprite.zPosition = CGFloat(i) * 0.00001
            spriteNode.addChild(sprite)
        }
    }

    /// drawGround: paints the ground of every kind in the background, then swaps the sprites.
    func applyGround(_ ground: [GroundKind], mapWidth: Int, mapHeight: Int) {
        generation += 1
        let token = generation
        var sources: [GroundSource] = []
        for kind in ground where !kind.layers.isEmpty {
            guard let image = ArtStore.shared.atlas(kind.file)?.cgImage else { continue }
            sources.append(GroundSource(image: image, layers: kind.layers))
        }
        if sources.isEmpty {
            groundNode.removeAllChildren()
            return
        }
        let width = mapWidth
        let height = mapHeight
        Task.detached(priority: .userInitiated) { [weak self] in
            let pieces = WildNodes.paintGround(sources, mapWidth: width, mapHeight: height)
            await self?.showGround(pieces, token: token)
        }
    }

    private func showGround(_ pieces: [GroundPiece], token: Int) {
        guard token == generation else { return }
        groundNode.removeAllChildren()
        for piece in pieces {
            let texture = SKTexture(cgImage: piece.image)
            texture.filteringMode = .linear
            let sprite = topLeftSprite(
                texture, x: Double(piece.rect.minX), y: Double(piece.rect.minY),
                width: Double(piece.rect.width), height: Double(piece.rect.height))
            groundNode.addChild(sprite)
        }
    }

    /// The bitmaps: per chunk the bounding box of the shapes in it, all kinds and layers painted
    /// in order (outer 0.4, middle 0.45, inner 0.6 over each other), holes left open (even-odd).
    nonisolated private static func paintGround(_ sources: [GroundSource], mapWidth: Int, mapHeight: Int) -> [GroundPiece] {
        let chunkSize = Double(mapChunk) * mapTile
        let mapRect = CGRect(x: 0, y: 0, width: Double(mapWidth) * mapTile, height: Double(mapHeight) * mapTile)
        // Which part of each chunk the shapes cover.
        var boxes: [Int: CGRect] = [:]
        let columns = max(1, Int((mapRect.width / chunkSize).rounded(.up)))
        for source in sources {
            for layer in source.layers {
                for shape in layer.shapes {
                    let box = bounds(shape.outer).intersection(mapRect)
                    if box.isNull || box.isEmpty { continue }
                    let c0 = Int((Double(box.minX) / chunkSize).rounded(.down))
                    let c1 = Int((Double(box.maxX) / chunkSize).rounded(.down))
                    let r0 = Int((Double(box.minY) / chunkSize).rounded(.down))
                    let r1 = Int((Double(box.maxY) / chunkSize).rounded(.down))
                    for r in r0...r1 {
                        for c in c0...c1 {
                            let chunk = CGRect(x: Double(c) * chunkSize, y: Double(r) * chunkSize, width: chunkSize, height: chunkSize)
                            let part = box.intersection(chunk)
                            if part.isNull || part.isEmpty { continue }
                            let key = r * columns + c
                            boxes[key] = boxes[key].map { $0.union(part) } ?? part
                        }
                    }
                }
            }
        }
        var pieces: [GroundPiece] = []
        guard let space = CGColorSpace(name: CGColorSpace.sRGB) else { return pieces }
        for key in boxes.keys.sorted() {
            guard let box = boxes[key] else { continue }
            // Whole points, one pixel each.
            let rect = CGRect(
                x: box.minX.rounded(.down), y: box.minY.rounded(.down),
                width: (box.maxX.rounded(.up) - box.minX.rounded(.down)),
                height: (box.maxY.rounded(.up) - box.minY.rounded(.down)))
            let w = Int(rect.width)
            let h = Int(rect.height)
            guard w > 0, h > 0,
                  let ctx = CGContext(
                    data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { continue }
            let ox = Double(rect.minX)
            let oy = Double(rect.minY)
            let H = Double(h)
            // Browser world point → this bitmap (CG's y up): bx = x − ox, by = H − (y − oy).
            func point(_ p: CellPoint) -> CGPoint {
                CGPoint(x: p[0] * mapTile - ox, y: H - (p[1] * mapTile - oy))
            }
            func addLoop(_ path: CGMutablePath, _ loop: [CellPoint]) {
                var first = true
                for p in loop where p.count >= 2 {
                    if first {
                        path.move(to: point(p))
                        first = false
                    } else {
                        path.addLine(to: point(p))
                    }
                }
                if !first { path.closeSubpath() }
            }
            for source in sources {
                let tw = Double(source.image.width)
                let th = Double(source.image.height)
                // The tile whose top-left is the world origin: x −ox, top edge at by = H + oy.
                let tileRect = CGRect(x: -ox, y: H + oy - th, width: tw, height: th)
                for layer in source.layers {
                    let path = CGMutablePath()
                    for shape in layer.shapes {
                        addLoop(path, shape.outer)
                        // Meadow inside a patch (a hole) stays meadow.
                        for hole in shape.holes { addLoop(path, hole) }
                    }
                    if path.isEmpty { continue }
                    ctx.saveGState()
                    ctx.addPath(path)
                    ctx.clip(using: .evenOdd)
                    ctx.setAlpha(CGFloat(layer.alpha))
                    ctx.draw(source.image, in: tileRect, byTiling: true)
                    ctx.restoreGState()
                }
            }
            if let image = ctx.makeImage() {
                pieces.append(GroundPiece(rect: rect, image: image))
            }
        }
        return pieces
    }

    /// Bounding box of a loop in world points.
    nonisolated private static func bounds(_ loop: [CellPoint]) -> CGRect {
        var minX = Double.infinity
        var minY = Double.infinity
        var maxX = -Double.infinity
        var maxY = -Double.infinity
        for p in loop where p.count >= 2 {
            minX = min(minX, p[0] * mapTile)
            maxX = max(maxX, p[0] * mapTile)
            minY = min(minY, p[1] * mapTile)
            maxY = max(maxY, p[1] * mapTile)
        }
        if minX > maxX { return .null }
        return CGRect(x: minX, y: minY, width: maxX - minX, height: maxY - minY)
    }
}
