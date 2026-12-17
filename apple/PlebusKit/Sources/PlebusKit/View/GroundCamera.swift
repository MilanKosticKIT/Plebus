import Foundation

/// The 3D prototype's camera (#99) as plain math, so taps and panning are tested on Linux.
/// World: 1 cell = 1 unit, the map's top-left at the origin, x to the right, z down the map,
/// y up; the ground is the plane y = 0. The camera looks at `target` from the south (larger z),
/// tilted `pitch` degrees down from the horizon, from `distance` away.
public struct GroundCamera: Equatable, Sendable {
    public var targetX: Double
    public var targetZ: Double
    public var distance: Double
    public var pitch: Double
    /// Vertical field of view in degrees.
    public var fov: Double
    public static let minDistance = 8.0
    public static let maxDistance = 220.0

    public init(targetX: Double = 0, targetZ: Double = 0, distance: Double = 40, pitch: Double = 55, fov: Double = 40) {
        self.targetX = targetX
        self.targetZ = targetZ
        self.distance = distance
        self.pitch = pitch
        self.fov = fov
    }

    private var sinP: Double { sin(pitch * .pi / 180) }
    private var cosP: Double { cos(pitch * .pi / 180) }

    /// Where the camera is.
    public var position: (x: Double, y: Double, z: Double) {
        (targetX, distance * sinP, targetZ + distance * cosP)
    }

    // forward f = (0, −sin, −cos), right r = (1, 0, 0), up u = (0, cos, −sin)

    /// The ground point under a screen point of a view of `width` × `height`; nil above the horizon.
    public func ground(atX px: Double, y py: Double, width: Double, height: Double) -> (x: Double, z: Double)? {
        guard width > 0, height > 0 else { return nil }
        let tanY = tan(fov * .pi / 360)
        let tanX = tanY * width / height
        let nx = (2 * px / width - 1) * tanX
        let ny = (1 - 2 * py / height) * tanY
        let dir = (x: nx, y: -sinP + ny * cosP, z: -cosP - ny * sinP)
        guard dir.y < -1e-6 else { return nil }
        let c = position
        let t = -c.y / dir.y
        return (c.x + t * dir.x, c.z + t * dir.z)
    }

    /// The cell under a screen point (nil off the map or above the horizon).
    public func cell(atX px: Double, y py: Double, width: Double, height: Double, mapWidth: Int, mapHeight: Int) -> (x: Int, y: Int)? {
        guard let g = ground(atX: px, y: py, width: width, height: height) else { return nil }
        let x = Int(g.x.rounded(.down))
        let y = Int(g.z.rounded(.down))
        guard x >= 0, y >= 0, x < mapWidth, y < mapHeight else { return nil }
        return (x, y)
    }

    /// The screen point of a ground point; nil behind the camera.
    public func screenPoint(x gx: Double, z gz: Double, width: Double, height: Double) -> (x: Double, y: Double)? {
        let c = position
        let v = (x: gx - c.x, y: -c.y, z: gz - c.z)
        let depth = -v.y * sinP - v.z * cosP
        guard depth > 1e-6 else { return nil }
        let tanY = tan(fov * .pi / 360)
        let tanX = tanY * width / height
        let sx = v.x / (depth * tanX)
        let sy = (v.y * cosP - v.z * sinP) / (depth * tanY)
        return ((sx + 1) / 2 * width, (1 - sy) / 2 * height)
    }

    /// The map follows the finger: a drag by (dx, dy) points moves the ground under it along.
    public mutating func pan(dx: Double, dy: Double, height: Double) {
        guard height > 0 else { return }
        let perPoint = 2 * distance * tan(fov * .pi / 360) / height
        targetX -= dx * perPoint
        targetZ -= dy * perPoint / sinP
    }

    /// Pinch: a factor above 1 comes closer.
    public mutating func zoom(by factor: Double) {
        guard factor > 0 else { return }
        distance = min(Self.maxDistance, max(Self.minDistance, distance / factor))
    }

    public mutating func centerOn(x: Double, z: Double) {
        targetX = x
        targetZ = z
    }
}
