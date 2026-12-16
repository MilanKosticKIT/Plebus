import Foundation

public struct ArtCatalog: Codable, Equatable, Sendable {
    public struct Atlas: Codable, Equatable, Sendable {
        public let cols: Int
        public let rows: Int
        public let cell: Int
    }

    public struct BuildingArt: Codable, Equatable, Sendable {
        public let file: String
        public let row: Int
        public let stages: Int
    }

    public struct TraderArt: Codable, Equatable, Sendable {
        public let shipComing: ArtCell
        public let shipHere: ArtCell
        public let wagonComing: ArtCell
        public let wagonHere: ArtCell
    }

    /// Painted goods: an atlas cell (inset px); vector goods: an SVG string.
    public enum GoodArt: Codable, Equatable, Sendable {
        case atlas(ArtCell, inset: Int)
        case svg(String)

        private enum Keys: String, CodingKey { case file, col, row, inset, svg }

        public init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Keys.self)
            if let svg = try c.decodeIfPresent(String.self, forKey: .svg) {
                self = .svg(svg)
            } else {
                self = .atlas(
                    ArtCell(file: try c.decode(String.self, forKey: .file), col: try c.decode(Int.self, forKey: .col), row: try c.decode(Int.self, forKey: .row)),
                    inset: try c.decode(Int.self, forKey: .inset))
            }
        }

        public func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: Keys.self)
            switch self {
            case .svg(let s): try c.encode(s, forKey: .svg)
            case .atlas(let cell, let inset):
                try c.encode(cell.file, forKey: .file)
                try c.encode(cell.col, forKey: .col)
                try c.encode(cell.row, forKey: .row)
                try c.encode(inset, forKey: .inset)
            }
        }
    }

    public let cell: Int
    public let atlases: [String: Atlas]
    public let buildings: [String: BuildingArt]
    public let trader: TraderArt
    public let goods: [String: GoodArt]
    /// The residents icon, an SVG string.
    public let people: String
}
