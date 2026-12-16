import PlebusKit
import SpriteKit
import UIKit

// COORDINATES: all map code works in browser coordinates (x right, y DOWN, 1 cell = TILE = 32 pt,
// origin at the map's top-left corner), exactly like client/src/scene.ts. SpriteKit's y points up,
// so every position goes through `mapPoint(x, y)` (y negated) and every path through `flippedPath`.
// A browser anchor (ax, ay) is the SpriteKit anchor (ax, 1 − ay): (0.5, 1) "standing on its foot"
// becomes (0.5, 0), and a top-left positioned sprite (0, 0) becomes (0, 1).

/// One cell in world points (client/src/art.ts TILE).
let mapTile: Double = 32
/// Building art box: 2 × 2 cells (scene.ts SIZE = TILE · FOOTPRINT).
let mapBuildingSize: Double = 64

/// Browser world point → SpriteKit point.
func mapPoint(_ x: Double, _ y: Double) -> CGPoint {
    CGPoint(x: x, y: -y)
}

/// A path drawn in browser coordinates, mirrored for SpriteKit (y up).
func flippedPath(_ path: CGPath) -> CGPath {
    var flip = CGAffineTransform(scaleX: 1, y: -1)
    return path.copy(using: &flip) ?? path
}

/// A rounded rectangle like Pixi's `roundRect` (circular corners), browser coordinates.
func roundRectPath(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ r: Double) -> CGPath {
    let radius = max(0, min(r, w / 2, h / 2))
    return CGPath(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerWidth: radius, cornerHeight: radius, transform: nil)
}

/// A sprite whose top-left corner sits at browser (x, y).
func topLeftSprite(_ texture: SKTexture?, x: Double, y: Double, width: Double, height: Double) -> SKSpriteNode {
    let sprite = SKSpriteNode(texture: texture, size: CGSize(width: width, height: height))
    sprite.anchorPoint = CGPoint(x: 0, y: 1)
    sprite.position = mapPoint(x, y)
    return sprite
}

/// A shape node with a browser-coordinate path.
func shapeNode(_ path: CGPath, fill: UIColor?, stroke: UIColor?, lineWidth: Double = 1) -> SKShapeNode {
    let node = SKShapeNode(path: flippedPath(path))
    node.fillColor = fill ?? .clear
    node.strokeColor = stroke ?? .clear
    node.lineWidth = stroke == nil ? 0 : CGFloat(lineWidth)
    node.isAntialiased = true
    return node
}

extension UIColor {
    /// `#rrggbb` (or `#rgb`) from the core; anything unreadable is the browser's fallback `#888888`.
    convenience init(css: String, alpha: Double = 1) {
        var text = css.trimmingCharacters(in: .whitespaces)
        if text.hasPrefix("#") { text.removeFirst() }
        if text.count == 3 { text = text.map { "\($0)\($0)" }.joined() }
        let value = UInt32(text, radix: 16) ?? 0x888888
        let ok = text.count == 6
        let v = ok ? value : 0x888888
        self.init(
            red: CGFloat((v >> 16) & 0xff) / 255,
            green: CGFloat((v >> 8) & 0xff) / 255,
            blue: CGFloat(v & 0xff) / 255,
            alpha: CGFloat(alpha))
    }
}

/// Small drawings (plates, badges, signs, bars) rendered once into textures, so the map has
/// sprites instead of many shape nodes. Drawn in browser coordinates (UIKit is y-down too).
@MainActor
enum MapTextures {
    /// Pixels per point: zoom 3 on a 3× screen wants 9, 6 keeps them crisp enough and small.
    nonisolated static let detailScale: CGFloat = 6

    static func render(width: Double, height: Double, scale: CGFloat = detailScale, draw: (CGContext) -> Void) -> SKTexture {
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        format.opaque = false
        let image = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format).image { context in
            draw(context.cgContext)
        }
        let texture = SKTexture(image: image)
        texture.filteringMode = .linear
        return texture
    }

    static func fill(_ ctx: CGContext, _ path: CGPath, _ color: UIColor) {
        ctx.addPath(path)
        ctx.setFillColor(color.cgColor)
        ctx.fillPath()
    }

    static func stroke(_ ctx: CGContext, _ path: CGPath, _ color: UIColor, width: Double) {
        ctx.addPath(path)
        ctx.setStrokeColor(color.cgColor)
        ctx.setLineWidth(width)
        ctx.strokePath()
    }

    static func circle(_ x: Double, _ y: Double, _ r: Double) -> CGPath {
        CGPath(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r), transform: nil)
    }
}

/// The painted art for the map: atlas cells from `ArtStore`, with mipmaps on their atlases
/// (zoomed out, the GPU reads small copies instead of whole atlases — the lesson of #76).
@MainActor
enum MapArt {
    private static var mipmapped: Set<String> = []
    private static var cells: [String: SKTexture] = [:]

    /// An atlas texture with mipmaps switched on.
    static func atlas(_ file: String) -> SKTexture? {
        guard let texture = ArtStore.shared.atlasTexture(file) else { return nil }
        if !mipmapped.contains(file) {
            texture.usesMipmaps = true
            texture.filteringMode = .linear
            mipmapped.insert(file)
        }
        return texture
    }

    /// A cell of an atlas listed in the core's catalog (buildings, traders, ore, regrowth, wilds).
    static func texture(_ cell: ArtCell) -> SKTexture? {
        _ = atlas(cell.file)
        return ArtStore.shared.texture(cell)
    }

    /// A cell of an atlas the catalog does not list (terrain atlases: 160 px cells).
    static func cell(_ file: String, col: Int, row: Int, cell size: Int) -> SKTexture? {
        let key = "\(file)|\(col)|\(row)|\(size)"
        if let t = cells[key] { return t }
        guard let atlas = atlas(file), let cg = ArtStore.shared.atlas(file)?.cgImage else { return nil }
        let w = CGFloat(cg.width)
        let h = CGFloat(cg.height)
        let s = CGFloat(size)
        // SpriteKit's texture rects are unit coordinates with the origin at the bottom left.
        let rect = CGRect(x: CGFloat(col) * s / w, y: 1 - CGFloat(row + 1) * s / h, width: s / w, height: s / h)
        let t = SKTexture(rect: rect, in: atlas)
        cells[key] = t
        return t
    }

    /// A standalone image (meadow, ocean, ground) as a texture without mipmaps (tiled seamlessly).
    static func plain(_ file: String) -> SKTexture? {
        guard let texture = ArtStore.shared.atlasTexture(file) else { return nil }
        texture.filteringMode = .linear
        return texture
    }

    /// Pixel size of an image file in the bundle.
    static func pixelSize(_ file: String) -> CGSize {
        guard let cg = ArtStore.shared.atlas(file)?.cgImage else { return CGSize(width: 512, height: 512) }
        return CGSize(width: cg.width, height: cg.height)
    }
}

/// Covers a rectangle (browser coordinates) with a repeating texture, anchored at the world origin
/// like Pixi's TilingSprite (`tilePosition = −position`): one sprite per repetition, cut at the
/// edges. Stands in for the tiling shader — every tile is a plain sprite of the same texture, so
/// SpriteKit batches them, and there is no seam or shader risk. With the sizes on this map the
/// meadow is ~100 sprites and a deep-water square exactly one (squares start at 512 pt steps).
@MainActor
func tiledNode(texture: SKTexture, pixelSize: CGSize, scale: Double, x: Double, y: Double, width: Double, height: Double) -> SKNode {
    let node = SKNode()
    let pw = Double(pixelSize.width) * scale
    let ph = Double(pixelSize.height) * scale
    guard pw > 0, ph > 0 else { return node }
    var ty = (y / ph).rounded(.down) * ph
    while ty < y + height {
        var tx = (x / pw).rounded(.down) * pw
        while tx < x + width {
            let left = max(x, tx)
            let right = min(x + width, tx + pw)
            let top = max(y, ty)
            let bottom = min(y + height, ty + ph)
            if right > left, bottom > top {
                let u0 = (left - tx) / pw
                let u1 = (right - tx) / pw
                let v0 = (top - ty) / ph
                let v1 = (bottom - ty) / ph
                let full = u0 == 0 && u1 == 1 && v0 == 0 && v1 == 1
                // v counts from the image's top; SpriteKit's rect origin is bottom-left.
                let piece = full ? texture : SKTexture(rect: CGRect(x: u0, y: 1 - v1, width: u1 - u0, height: v1 - v0), in: texture)
                node.addChild(topLeftSprite(piece, x: left, y: top, width: right - left, height: bottom - top))
            }
            tx += pw
        }
        ty += ph
    }
    return node
}
