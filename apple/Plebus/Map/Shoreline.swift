import CoreGraphics
import Foundation
import UIKit

// Port of client/src/shoreline.ts: same constants, same order of operations, Double maths and
// Float32 storage of the distances like the browser's Float32Array, so the painted shore is the
// same pixel for pixel (bar the last ulp of `sin`).

private let pixelSize: Double = 2
let shoreChunk = 16
private let waterlineDetail: Double = 23
private let beachLimit: Double = 16

/// Raw RGBA8 pixels of an opaque image (ocean, sand), like the canvas `getImageData`.
struct PixelImage: Sendable {
    let width: Int
    let height: Int
    let data: [UInt8]

    /// Pixels of a bundled image; nil when it cannot be read.
    static func load(_ image: UIImage?) -> PixelImage? {
        guard let cg = image?.cgImage else { return nil }
        let w = cg.width
        let h = cg.height
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let ctx = CGContext(
                data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space,
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        guard let raw = ctx.data else { return nil }
        let pointer = raw.bindMemory(to: UInt8.self, capacity: w * h * 4)
        let data = Array(UnsafeBufferPointer(start: pointer, count: w * h * 4))
        return PixelImage(width: w, height: h, data: data)
    }
}

/// One square of the shore layer (createShoreline): deep water uses the tiled ocean texture,
/// a shore square gets a painted bitmap.
struct ShoreSquare: Sendable {
    let px: Double
    let py: Double
    let width: Double
    let height: Double
    let deep: Bool
}

/// A painted shore square: the image is (w/2 + 2) × (h/2 + 2) px, one extra sample on each side.
struct PaintedShore: @unchecked Sendable {
    let square: ShoreSquare
    let image: CGImage
}

/// Terrain codes of TerrainView.tiles.
enum TerrainCode {
    static let grass = UInt8(ascii: "g")
    static let forest = UInt8(ascii: "f")
    static let shallow = UInt8(ascii: "s")
    static let ocean = UInt8(ascii: "o")
    static let mountain = UInt8(ascii: "m")

    static func isWater(_ code: UInt8) -> Bool { code == shallow || code == ocean }
}

/// shoreline.ts createShoreline / paintShore as plain data, safe to run off the main thread.
struct ShorePainter: Sendable {
    let width: Int
    let height: Int
    let tiles: [UInt8]
    let distances: [Float]
    let water: PixelImage
    let sand: PixelImage

    init(width: Int, height: Int, tiles: [UInt8], water: PixelImage, sand: PixelImage) {
        self.width = width
        self.height = height
        self.tiles = tiles
        self.water = water
        self.sand = sand
        self.distances = ShorePainter.shoreDistances(width: width, height: height, tiles: tiles)
    }

    private func cellAt(_ x: Int, _ y: Int) -> Int {
        max(0, min(height - 1, y)) * width + max(0, min(width - 1, x))
    }

    private func distanceAt(_ x: Int, _ y: Int) -> Double { Double(distances[cellAt(x, y)]) }

    private func terrainAt(_ x: Int, _ y: Int) -> UInt8 { tiles[cellAt(x, y)] }

    /// Rounded water in land corners takes the same tint as the adjacent shallows.
    private func tintAt(_ x: Int, _ y: Int) -> Double { terrainAt(x, y) == TerrainCode.ocean ? 0 : 1 }

    /// The squares of one terrain chunk (cells x0..<x1, y0..<y1); land-only squares are left out.
    func squares(x0: Int, y0: Int, x1: Int, y1: Int) -> [ShoreSquare] {
        var out: [ShoreSquare] = []
        // Smaller squares keep the generated textures close to the shore. Deep water can use one shared texture.
        var y = y0
        while y < y1 {
            var x = x0
            while x < x1 {
                let right = min(x + shoreChunk, x1)
                let bottom = min(y + shoreChunk, y1)
                var nearestWater = Double.infinity
                var nearestLand = -Double.infinity
                var hasShallows = false
                for cy in (y - 1)...bottom {
                    for cx in (x - 1)...right {
                        let distance = distanceAt(cx, cy)
                        nearestWater = min(nearestWater, distance)
                        nearestLand = max(nearestLand, distance)
                        if terrainAt(cx, cy) == TerrainCode.shallow { hasShallows = true }
                    }
                }
                if nearestWater < beachLimit {
                    out.append(ShoreSquare(
                        px: Double(x) * mapTile, py: Double(y) * mapTile,
                        width: Double(right - x) * mapTile, height: Double(bottom - y) * mapTile,
                        deep: nearestLand < 0 && !hasShallows))
                }
                x += shoreChunk
            }
            y += shoreChunk
        }
        return out
    }

    /// Distance from cell centers to the nearest coast, positive on land and negative in water.
    static func shoreDistances(width: Int, height: Int, tiles: [UInt8]) -> [Float] {
        let tile = mapTile
        var distances = [Float](repeating: .infinity, count: width * height)
        let water = tiles.map { TerrainCode.isWater($0) }
        guard water.count == width * height else { return distances }
        for y in 0..<height {
            for x in 0..<width {
                let i = y * width + x
                let wet = water[i]
                if (x > 0 && water[i - 1] != wet) || (x + 1 < width && water[i + 1] != wet)
                    || (y > 0 && water[i - width] != wet) || (y + 1 < height && water[i + width] != wet) {
                    distances[i] = Float(tile / 2)
                }
            }
        }

        // Sweep both ways with orthogonal and diagonal steps to approximate Euclidean distance.
        let diagonal = tile * 2.0.squareRoot()
        for step in [1, -1] {
            for row in 0..<height {
                let y = step == 1 ? row : height - 1 - row
                let previousY = y - step
                for column in 0..<width {
                    let x = step == 1 ? column : width - 1 - column
                    let i = y * width + x
                    var distance = Double(distances[i])
                    if column > 0 { distance = min(distance, Double(distances[i - step]) + tile) }
                    if row > 0 {
                        let above = previousY * width + x
                        distance = min(distance, Double(distances[above]) + tile)
                        if x > 0 { distance = min(distance, Double(distances[above - 1]) + diagonal) }
                        if x + 1 < width { distance = min(distance, Double(distances[above + 1]) + diagonal) }
                    }
                    distances[i] = Float(distance)
                }
            }
        }
        for i in 0..<distances.count {
            distances[i] = Float(min(3 * tile, Double(distances[i])) * (water[i] ? -1 : 1))
        }
        return distances
    }

    /// paintShore: the bitmap of one shore square.
    func paint(_ square: ShoreSquare) -> CGImage? {
        let w = Int(square.width / pixelSize)
        let h = Int(square.height / pixelSize)
        // One extra sample on each side keeps bilinear filtering continuous across chunks at any zoom.
        let cw = w + 2
        let ch = h + 2
        var data = [UInt8](repeating: 0, count: cw * ch * 4)
        let px = square.px
        let py = square.py

        for y in 0..<ch {
            let worldY = py + (Double(y) - 0.5) * pixelSize
            let gy = worldY / mapTile - 0.5
            let rowF = gy.rounded(.down)
            let row = Int(rowF)
            let fy = gy - rowF
            for x in 0..<cw {
                let worldX = px + (Double(x) - 0.5) * pixelSize
                let gx = worldX / mapTile - 0.5
                let colF = gx.rounded(.down)
                let col = Int(colF)
                let fx = gx - colF
                // Interpolating the signed distances rounds convex corners, bays and tiny islands together.
                let distance = mix(
                    mix(distanceAt(col, row), distanceAt(col + 1, row), fx),
                    mix(distanceAt(col, row + 1), distanceAt(col + 1, row + 1), fx),
                    fy)
                if distance >= beachLimit { continue }

                let dst = (y * cw + x) * 4
                if distance < 0 {
                    // Blend colors between cell centers so the depth boundary fades across the tile edge.
                    let blend = mix(
                        mix(tintAt(col, row), tintAt(col + 1, row), fx),
                        mix(tintAt(col, row + 1), tintAt(col + 1, row + 1), fx), fy)
                    paintWater(&data, dst, worldX, worldY, -distance, smooth(0.14, 0.86, blend))
                } else {
                    paintSand(&data, dst, worldX, worldY, distance)
                }
            }
        }
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let provider = CGDataProvider(data: Data(data) as CFData) else { return nil }
        // Straight (not premultiplied) alpha, like canvas ImageData.
        return CGImage(
            width: cw, height: ch, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: cw * 4, space: space,
            bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue), provider: provider,
            decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }

    private func paintSand(_ dst: inout [UInt8], _ offset: Int, _ x: Double, _ y: Double, _ distance: Double) {
        let width = 10 + 2.6 * sin(x * 0.075 + y * 0.051) + 1.7 * sin(x * 0.17 - y * 0.12)
        let opacity = 1 - smooth(width - 3, width + 1.7, distance)
        let wet = 1 - smooth(0, 5, distance)
        let src = sampleOffset(sand, x, y)
        dst[offset] = clampByte(Double(sand.data[src]) - 39 * wet)
        dst[offset + 1] = clampByte(Double(sand.data[src + 1]) - 37 * wet)
        dst[offset + 2] = clampByte(Double(sand.data[src + 2]) - 27 * wet)
        dst[offset + 3] = clampByte(255 * opacity)
    }

    private func paintWater(_ dst: inout [UInt8], _ offset: Int, _ x: Double, _ y: Double, _ depth: Double, _ shallow: Double) {
        let sea = water
        let src = sampleOffset(sea, x, y)
        let tint = shallow * (1 - 0.17 * smooth(2, mapTile, depth))
        let shore = shallow > 0 && depth < waterlineDetail
        let ripple = shore ? sin(x * 0.14 + y * 0.11) : 0
        let wash = shore ? (1 - smooth(1, 9, depth)) * 0.31 * shallow : 0
        var foam = 0.0
        if shore {
            let first = (1 - smooth(0.4, 2.5, abs(depth - 3.8 - ripple * 1.55)))
                * (0.18 + 0.44 * smooth(-0.45, 0.8, sin(x * 0.098 - y * 0.077) + ripple * 0.45))
            let second = (1 - smooth(0.4, 2.8, abs(depth - 13 - ripple * 3))) * max(0, ripple) * 0.23
            foam = first + second
        }
        dst[offset] = clampByte(mix(mix(Double(sea.data[src]) + 41 * tint, 161, wash), 223, foam * shallow))
        dst[offset + 1] = clampByte(mix(mix(Double(sea.data[src + 1]) + 71 * tint, 151, wash), 247, foam * shallow))
        dst[offset + 2] = clampByte(mix(mix(Double(sea.data[src + 2]) + 38 * tint, 114, wash), 237, foam * shallow))
        dst[offset + 3] = 255
    }

    private func sampleOffset(_ image: PixelImage, _ x: Double, _ y: Double) -> Int {
        let column = ((Int((x / pixelSize).rounded(.down)) % image.width) + image.width) % image.width
        let row = ((Int((y / pixelSize).rounded(.down)) % image.height) + image.height) % image.height
        return (row * image.width + column) * 4
    }
}

private func mix(_ a: Double, _ b: Double, _ t: Double) -> Double {
    a + (b - a) * t
}

private func smooth(_ start: Double, _ end: Double, _ value: Double) -> Double {
    let t = max(0, min(1, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)
}

/// Uint8ClampedArray assignment: clamp to 0…255, round half to even, NaN → 0.
private func clampByte(_ value: Double) -> UInt8 {
    if !(value > 0) { return 0 }
    if value >= 255 { return 255 }
    return UInt8(value.rounded(.toNearestOrEven))
}
