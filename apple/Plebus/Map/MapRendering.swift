import PlebusKit
import UIKit

/// The camera as the HUD sees it, whatever draws the map.
typealias MapCameraState = MapCamera

/// What a map renderer can do (#99): the SpriteKit map (`MapScene`) and the RealityKit
/// prototype (`RealityMap`) both conform, so a renderer can be swapped without touching the HUD.
/// Both still read `model.scene`/`model.terrain` themselves; this is the seam between them.
@MainActor
protocol MapRendering: AnyObject {
    func apply(terrain: TerrainView, art: ArtCatalog?)
    func apply(scene: SceneView)
    func setFrameRate(_ fps: Int)
    var camera: MapCameraState { get }
    func cell(at point: CGPoint) -> (x: Int, y: Int)?
    func screenPoint(ofCell x: Double, _ y: Double) -> CGPoint
    func zoom(by factor: Double, around point: CGPoint?)
    func centerOn(x: Double, y: Double)
}
