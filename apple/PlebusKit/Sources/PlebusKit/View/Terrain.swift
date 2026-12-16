import Foundation

public struct TerrainView: Codable, Equatable, Sendable {
    /// Changes with the map; rebuild the ground only then.
    public let key: String
    public let width: Int
    public let height: Int
    /// One character per cell: g f s o m.
    public let tiles: String
    public let seed: Double

    /// The terrain code at a cell (`g` outside).
    public func code(x: Int, y: Int) -> Character {
        guard x >= 0, y >= 0, x < width, y < height else { return "g" }
        let utf8 = tiles.utf8
        let i = utf8.index(utf8.startIndex, offsetBy: y * width + x)
        return Character(UnicodeScalar(utf8[i]))
    }
}
