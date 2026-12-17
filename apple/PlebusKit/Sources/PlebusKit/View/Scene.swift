import Foundation

/// A point in cell units, `[x, y]` (view.ts `[number, number]`).
public typealias CellPoint = [Double]

public struct SceneBuilding: Codable, Equatable, Identifiable, Sendable {
    public enum Status: String, TolerantEnum { case pause, warning, unknown }

    /// fraction(t) = clamp(a + b·t, 0, 1), t = (now − SceneView.at) · SceneView.pace.
    public struct Bar: Codable, Equatable, Sendable {
        public let a: Double
        public let b: Double
        public let color: String

        public func fraction(now: Double, at: Double, pace: Double) -> Double {
            min(1, max(0, a + b * (now - at) * pace))
        }
    }

    /// Harbor and caravan post: inputs of scene.ts animateTrader.
    public struct Trader: Codable, Equatable, Sendable {
        public let docked: Bool
        public let timerMs: Double
        public let approachMs: Double
    }

    public let id: Int
    public let type: String
    public let level: Int
    public let x: Int
    public let y: Int
    public let color: String
    /// Rebuild the node only when this changes.
    public let key: String
    public let art: ArtCell
    public let bar: Bar?
    public let status: Status?
    public let trader: Trader?
    public let berth: [Int]?
}

public struct GhostView: Codable, Equatable, Sendable {
    public struct Hint: Codable, Equatable, Sendable {
        public let dx: Int
        public let dy: Int
        public let ok: Bool
    }

    public let x: Int
    public let y: Int
    public let ok: Bool
    public let berth: [Int]?
    public let hints: [Hint]
    public let art: ArtCell
}

public struct ForestMark: Codable, Equatable, Sendable {
    public enum Shape: String, TolerantEnum { case seedlings, stumps, young, unknown }
    public let cell: Int
    /// Painted regrowth, or nil for the drawn fallback `shape`.
    public let art: ArtCell?
    public let shape: Shape?
    public let wood: Double
}

public struct WildSprite: Codable, Equatable, Sendable {
    public let art: ArtCell
    /// World px; anchor (0.5, anchorY) with y down.
    public let x: Double
    public let y: Double
    public let size: Double
    public let flipX: Bool
    public let anchorY: Double
}

public struct GroundLayer: Codable, Equatable, Sendable {
    public struct Shape: Codable, Equatable, Sendable {
        public let outer: [CellPoint]
        public let holes: [[CellPoint]]
    }

    public let alpha: Double
    public let shapes: [Shape]
}

public struct SceneVersions: Codable, Equatable, Sendable {
    public var buildings: Int
    public var territories: Int
    public var forest: Int
    public var ore: Int
    public var patches: Int
    public var area: Int
    public var selection: Int
    public var placing: Int
}

public struct Territory: Codable, Equatable, Sendable {
    public let color: String
    public let own: Bool
    public let loops: [[CellPoint]]
    public let outer: [Bool]
}

public struct TreeLook: Codable, Equatable, Sendable {
    public let cell: Int
    public let visible: Bool
    public let factor: Double
}

public struct OreMark: Codable, Equatable, Sendable {
    public let cell: Int
    public let full: Bool
    public let variant: Int
}

public struct GroundKind: Codable, Equatable, Sendable {
    public enum Kind: String, TolerantEnum { case wheat, flowers, pasture, unknown }
    public let kind: Kind
    public let file: String
    public let layers: [GroundLayer]
}

public struct AreaView: Codable, Equatable, Sendable {
    public let cells: [Int]
    public let plant: Bool
}

public struct SelectionView: Codable, Equatable, Sendable {
    public let x0: Int
    public let y0: Int
    public let x1: Int
    public let y1: Int
}

public struct PlacingView: Codable, Equatable, Sendable {
    public let type: String
    public let ghost: GhostView?
}

/// The map's content (view.ts `SceneView`). The heavy parts are nil when the caller already has
/// their version (`scene(known)`); `merged(over:)` keeps the old ones.
public struct SceneView: Codable, Equatable, Sendable {
    public let version: Int
    public let versions: SceneVersions
    public let myId: String?
    public let width: Int
    public let height: Int
    public let buildings: [SceneBuilding]
    public var territories: [Territory]?
    public var forest: [ForestMark]?
    public var trees: [TreeLook]?
    public var ore: [OreMark]?
    public var wilds: [WildSprite]?
    public var ground: [GroundKind]?
    public let area: AreaView?
    public let selection: SelectionView?
    public let placing: PlacingView?
    /// Game speed; 0 while paused.
    public let pace: Double
    /// `now` when the last state arrived.
    public let at: Double

    /// Every heavy part is there (a full scene, or a delta merged over the right one).
    public var isComplete: Bool {
        territories != nil && forest != nil && trees != nil && ore != nil && wilds != nil && ground != nil
    }

    /// This delta with the parts it left out taken from `old` (same versions there).
    public func merged(over old: SceneView?) -> SceneView {
        guard let old else { return self }
        var out = self
        if out.territories == nil, versions.territories == old.versions.territories { out.territories = old.territories }
        if out.forest == nil, versions.forest == old.versions.forest {
            out.forest = old.forest
            out.trees = old.trees
        }
        if out.ore == nil, versions.ore == old.versions.ore { out.ore = old.ore }
        if out.wilds == nil, versions.patches == old.versions.patches {
            out.wilds = old.wilds
            out.ground = old.ground
        }
        return out
    }
}
