#if !targetEnvironment(macCatalyst)
import PlebusKit
import RealityKit
import simd
import UIKit

/// The RealityKit prototype's content (#99): ground, trees, buildings and the selection as
/// entities under one root. 1 cell = 1 unit; the map's top-left at the origin, x right, z down
/// the map, y up (see `GroundCamera`). Only a proof of the way: no bars, territories or ghost.
@MainActor
final class RealityMap {
    let root = Entity()
    let cameraEntity = PerspectiveCamera()
    private(set) var groundCamera = GroundCamera()
    /// The view's size in points, for taps and screen points.
    var viewSize: CGSize = .zero

    private var terrain: TerrainView?
    private var ground: ModelEntity?
    private var trees: ModelEntity?
    private var selection: ModelEntity?
    private var buildings: [Int: (key: String, entity: Entity)] = [:]
    private var shown: SceneVersions?
    private var billboardTextures: [String: TextureResource] = [:]

    init() {
        cameraEntity.camera.fieldOfViewInDegrees = Float(groundCamera.fov)
        root.addChild(cameraEntity)
        let sun = DirectionalLight()
        sun.light.intensity = 3000
        sun.look(at: .zero, from: SIMD3<Float>(-30, 60, 40), relativeTo: nil)
        root.addChild(sun)
        updateCamera()
    }

    // MARK: - Camera

    func setCamera(_ camera: GroundCamera) {
        groundCamera = camera
        updateCamera()
    }

    private func updateCamera() {
        let p = groundCamera.position
        cameraEntity.look(
            at: SIMD3<Float>(Float(groundCamera.targetX), 0, Float(groundCamera.targetZ)),
            from: SIMD3<Float>(Float(p.x), Float(p.y), Float(p.z)),
            relativeTo: nil)
    }

    // MARK: - Terrain

    /// The ground as one textured mesh: flat colours per terrain code (ART-FALLBACK until the
    /// painted 2D chunks are rendered into textures), plus the forest's trees.
    func applyTerrain(_ terrain: TerrainView) {
        guard terrain.key != self.terrain?.key else { return }
        self.terrain = terrain
        shown = nil
        ground?.removeFromParent()
        ground = makeGround(terrain)
        if let ground { root.addChild(ground) }
        groundCamera.centerOn(x: Double(terrain.width) / 2, z: Double(terrain.height) / 2)
        updateCamera()
    }

    private static func color(_ code: Character) -> (UInt8, UInt8, UInt8) {
        switch code {
        case "g": return (0x4a, 0x7c, 0x3a)
        case "f": return (0x2f, 0x5d, 0x2a)
        case "s": return (0xd9, 0xc5, 0x8b)
        case "m": return (0x8a, 0x8a, 0x8a)
        default: return (0x1e, 0x4f, 0x7a) // water
        }
    }

    private func makeGround(_ terrain: TerrainView) -> ModelEntity? {
        let scale = 4
        let w = terrain.width * scale
        let h = terrain.height * scale
        var pixels = [UInt8](repeating: 255, count: w * h * 4)
        let codes = Array(terrain.tiles)
        for y in 0..<terrain.height {
            for x in 0..<terrain.width {
                let i = y * terrain.width + x
                let (r, g, b) = Self.color(i < codes.count ? codes[i] : "o")
                for dy in 0..<scale {
                    for dx in 0..<scale {
                        // Image row 0 = map row 0 (the top).
                        let p = ((y * scale + dy) * w + x * scale + dx) * 4
                        pixels[p] = r
                        pixels[p + 1] = g
                        pixels[p + 2] = b
                    }
                }
            }
        }
        guard let provider = CGDataProvider(data: Data(pixels) as CFData),
              let image = CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4,
                                  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
                                  provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent),
              let texture = try? TextureResource(image: image, options: .init(semantic: .color)) else { return nil }
        let W = Float(terrain.width)
        let H = Float(terrain.height)
        var mesh = MeshDescriptor(name: "ground")
        mesh.positions = MeshBuffers.Positions([SIMD3<Float>(0, 0, 0), SIMD3<Float>(W, 0, 0), SIMD3<Float>(W, 0, H), SIMD3<Float>(0, 0, H)])
        mesh.normals = MeshBuffers.Normals([SIMD3<Float>](repeating: SIMD3<Float>(0, 1, 0), count: 4))
        // v = 1 at the image's top row (map z = 0). If the map shows upside down, swap 0 and 1 here.
        mesh.textureCoordinates = MeshBuffers.TextureCoordinates([SIMD2<Float>(0, 1), SIMD2<Float>(1, 1), SIMD2<Float>(1, 0), SIMD2<Float>(0, 0)])
        mesh.primitives = .triangles([0, 2, 1, 0, 3, 2])
        guard let resource = try? MeshResource.generate(from: [mesh]) else { return nil }
        var material = UnlitMaterial()
        material.color = .init(tint: .white, texture: .init(texture))
        return ModelEntity(mesh: resource, materials: [material])
    }

    // MARK: - Scene

    func applyScene(_ scene: SceneView) {
        let v = scene.versions
        if shown?.buildings != v.buildings { applyBuildings(scene.buildings) }
        if shown?.forest != v.forest, let terrain { applyTrees(terrain, looks: scene.trees ?? []) }
        if shown?.selection != v.selection { applySelection(scene.selection) }
        shown = v
    }

    /// One merged mesh of little pyramids for every forest cell (thousands of entities would be
    /// slow). Trees the scene hides (cut) are left out, thinner ones are smaller.
    private func applyTrees(_ terrain: TerrainView, looks: [TreeLook]) {
        trees?.removeFromParent()
        trees = nil
        var factor: [Int: Double] = [:]
        for look in looks { factor[look.cell] = look.visible ? look.factor : 0 }
        var positions: [SIMD3<Float>] = []
        var normals: [SIMD3<Float>] = []
        let codes = Array(terrain.tiles.utf8)
        let forest = UInt8(ascii: "f")
        for i in 0..<min(codes.count, terrain.width * terrain.height) where codes[i] == forest {
            let f = Float(factor[i] ?? 1)
            if f <= 0 { continue }
            let cx = Float(i % terrain.width) + 0.5
            let cz = Float(i / terrain.width) + 0.5
            let r: Float = 0.42 * f
            let apex = SIMD3<Float>(cx, 1.3 * f, cz)
            let corners = [SIMD3<Float>(cx - r, 0, cz - r), SIMD3<Float>(cx + r, 0, cz - r), SIMD3<Float>(cx + r, 0, cz + r), SIMD3<Float>(cx - r, 0, cz + r)]
            for k in 0..<4 {
                let a = corners[k]
                let b = corners[(k + 1) % 4]
                let n = normalize(cross(b - a, apex - a))
                positions += [a, apex, b]
                normals += [n, n, n]
            }
        }
        guard !positions.isEmpty else { return }
        var mesh = MeshDescriptor(name: "trees")
        mesh.positions = MeshBuffers.Positions(positions)
        mesh.normals = MeshBuffers.Normals(normals)
        mesh.primitives = .triangles((0..<UInt32(positions.count)).map { $0 })
        guard let resource = try? MeshResource.generate(from: [mesh]) else { return }
        // ART-FALLBACK: green pyramids for the painted canopies.
        let entity = ModelEntity(mesh: resource, materials: [SimpleMaterial(color: UIColor(red: 0.18, green: 0.42, blue: 0.2, alpha: 1), isMetallic: false)])
        root.addChild(entity)
        trees = entity
    }

    private func applyBuildings(_ list: [SceneBuilding]) {
        var keep = Set<Int>()
        for b in list {
            keep.insert(b.id)
            let key = "\(b.type)|\(b.level)|\(b.color)"
            if buildings[b.id]?.key == key { continue }
            buildings[b.id]?.entity.removeFromParent()
            let entity = b.type == "woodcutter" ? Self.woodcutter(b) : billboard(b)
            // A building covers 2 × 2 cells from (x, y).
            entity.position = SIMD3<Float>(Float(b.x) + 1, 0, Float(b.y) + 1)
            root.addChild(entity)
            buildings[b.id] = (key, entity)
        }
        for (id, item) in buildings where !keep.contains(id) {
            item.entity.removeFromParent()
            buildings[id] = nil
        }
    }

    private static func plate(_ color: String) -> ModelEntity {
        // The owner's colour as a flat base plate.
        let plate = ModelEntity(mesh: .generateBox(width: 1.9, height: 0.06, depth: 1.9), materials: [SimpleMaterial(color: Color3D.css(color), isMetallic: false)])
        plate.position.y = 0.03
        return plate
    }

    /// ART-FALLBACK: a woodcutter's hut from boxes, a cone roof, a log pile and stumps, until a
    /// real model exists (art/areas/apple-3d.md). Higher levels get a taller hut.
    static func woodcutter(_ b: SceneBuilding) -> Entity {
        let root = Entity()
        root.addChild(plate(b.color))
        let wood = SimpleMaterial(color: UIColor(red: 0.55, green: 0.38, blue: 0.22, alpha: 1), isMetallic: false)
        let roof = SimpleMaterial(color: UIColor(red: 0.6, green: 0.2, blue: 0.15, alpha: 1), isMetallic: false)
        let height = 0.5 + 0.15 * Float(max(1, b.level))
        let hut = ModelEntity(mesh: .generateBox(width: 0.9, height: height, depth: 0.8), materials: [wood])
        hut.position = SIMD3<Float>(-0.25, 0.06 + height / 2, -0.2)
        root.addChild(hut)
        let cone = ModelEntity(mesh: .generateCone(height: 0.5, radius: 0.7), materials: [roof])
        cone.position = SIMD3<Float>(-0.25, 0.06 + height + 0.25, -0.2)
        root.addChild(cone)
        for k in 0..<3 {
            let log = ModelEntity(mesh: .generateCylinder(height: 0.7, radius: 0.1), materials: [wood])
            log.orientation = simd_quatf(angle: .pi / 2, axis: SIMD3<Float>(1, 0, 0))
            log.position = SIMD3<Float>(0.45 + Float(k % 2) * 0.2, 0.16 + Float(k / 2) * 0.17, 0.3)
            root.addChild(log)
        }
        for (dx, dz) in [(Float(-0.6), Float(0.55)), (Float(0.1), Float(0.7))] {
            let stump = ModelEntity(mesh: .generateCylinder(height: 0.15, radius: 0.12), materials: [wood])
            stump.position = SIMD3<Float>(dx, 0.13, dz)
            root.addChild(stump)
        }
        return root
    }

    /// Every other building: its base plate and the 2D art on a board that faces the camera.
    private func billboard(_ b: SceneBuilding) -> Entity {
        let root = Entity()
        root.addChild(Self.plate(b.color))
        let key = "\(b.type)|\(b.level)"
        if billboardTextures[key] == nil, let image = ArtStore.shared.building(b.type, level: b.level)?.cgImage {
            billboardTextures[key] = try? TextureResource(image: image, options: .init(semantic: .color))
        }
        var material = UnlitMaterial(color: Color3D.css(b.color))
        if let texture = billboardTextures[key] {
            material = UnlitMaterial()
            material.color = .init(tint: .white, texture: .init(texture))
            material.blending = .transparent(opacity: .init(floatLiteral: 1))
        }
        // ART-FALLBACK: without the painted art, a board in the owner's colour.
        let board = ModelEntity(mesh: .generatePlane(width: 1.9, height: 1.9), materials: [material])
        board.position.y = 1.0
        board.components.set(BillboardComponent())
        root.addChild(board)
        return root
    }

    private func applySelection(_ s: SelectionView?) {
        selection?.removeFromParent()
        selection = nil
        guard let s else { return }
        let w = Float(s.x1 - s.x0 + 1)
        let d = Float(s.y1 - s.y0 + 1)
        var material = UnlitMaterial(color: .white)
        material.blending = .transparent(opacity: .init(floatLiteral: 0.35))
        let box = ModelEntity(mesh: .generateBox(width: w, height: 0.02, depth: d), materials: [material])
        box.position = SIMD3<Float>(Float(s.x0) + w / 2, 0.1, Float(s.y0) + d / 2)
        root.addChild(box)
        selection = box
    }
}

// MARK: - MapRendering

extension RealityMap: MapRendering {
    func apply(terrain: TerrainView, art: ArtCatalog?) { applyTerrain(terrain) }
    func apply(scene: SceneView) { applyScene(scene) }
    func setFrameRate(_ fps: Int) {}

    var camera: MapCameraState {
        // The 2D zoom equivalent is only rough: 40 units away ≈ the 2D start zoom 0.75.
        MapCamera(zoom: 30 / groundCamera.distance, cx: groundCamera.targetX, cy: groundCamera.targetZ)
    }

    func cell(at point: CGPoint) -> (x: Int, y: Int)? {
        groundCamera.cell(atX: Double(point.x), y: Double(point.y), width: Double(viewSize.width), height: Double(viewSize.height),
                          mapWidth: terrain?.width ?? 0, mapHeight: terrain?.height ?? 0)
    }

    func screenPoint(ofCell x: Double, _ y: Double) -> CGPoint {
        guard let p = groundCamera.screenPoint(x: x, z: y, width: Double(viewSize.width), height: Double(viewSize.height)) else { return .zero }
        return CGPoint(x: p.x, y: p.y)
    }

    func zoom(by factor: Double, around point: CGPoint?) {
        groundCamera.zoom(by: factor)
        updateCamera()
    }

    func centerOn(x: Double, y: Double) {
        groundCamera.centerOn(x: x, z: y)
        updateCamera()
    }
}

/// CSS colours for RealityKit materials (the SwiftUI `Color(css:)` as a UIColor).
enum Color3D {
    static func css(_ css: String) -> UIColor {
        var text = css.trimmingCharacters(in: .whitespaces)
        if text.hasPrefix("#") { text.removeFirst() }
        let value = UInt32(text, radix: 16) ?? 0x888888
        return UIColor(red: CGFloat((value >> 16) & 0xff) / 255, green: CGFloat((value >> 8) & 0xff) / 255, blue: CGFloat(value & 0xff) / 255, alpha: 1)
    }
}
#endif
