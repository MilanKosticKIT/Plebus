import SpriteKit
import UIKit

/// The map camera (scene.ts centerOn, zoomAt, cull): an SKCameraNode whose position is the world
/// point in the middle of the screen and whose scale is 1 / zoom.
///
/// Screen points are UIKit view points (y down, origin top-left of the map view).
@MainActor
final class CameraController {
    static let minZoom: CGFloat = 0.3
    static let maxZoom: CGFloat = 3
    static let startZoom: CGFloat = 0.75

    let node = SKCameraNode()
    private(set) var zoom: CGFloat = CameraController.startZoom
    /// The map view's size in points (`MapScene.size` with `.resizeFill`).
    var viewSize: CGSize = .zero {
        didSet { clamp() }
    }
    /// The map in world points; zero before the first map.
    var mapSize: CGSize = .zero
    /// Called after every move or zoom (culling, accessibility value).
    var onChange: (() -> Void)?

    init() {
        node.setScale(1 / zoom)
    }

    /// Browser world coordinates (y down) of a screen point.
    func world(fromScreen p: CGPoint) -> CGPoint {
        CGPoint(
            x: node.position.x + (p.x - viewSize.width / 2) / zoom,
            y: -(node.position.y - (p.y - viewSize.height / 2) / zoom))
    }

    /// The camera centre in cells, for the UI tests.
    var centerCell: CGPoint {
        CGPoint(x: node.position.x / CGFloat(mapTile), y: -node.position.y / CGFloat(mapTile))
    }

    /// Drag by a screen distance: the map follows the finger.
    func pan(by d: CGPoint) {
        node.position = CGPoint(x: node.position.x - d.x / zoom, y: node.position.y + d.y / zoom)
        changed()
    }

    /// Zooms by a factor, keeping the screen point on the same world spot (scene.ts zoomAt).
    func zoomAt(_ p: CGPoint, factor: CGFloat) {
        let before = world(fromScreen: p)
        zoom = min(CameraController.maxZoom, max(CameraController.minZoom, zoom * factor))
        node.setScale(1 / zoom)
        node.position = CGPoint(
            x: before.x - (p.x - viewSize.width / 2) / zoom,
            y: -before.y + (p.y - viewSize.height / 2) / zoom)
        changed()
    }

    /// Zooms around the middle of the screen (zoom buttons; core `zoomBy`).
    func zoomBy(_ factor: CGFloat) {
        zoomAt(CGPoint(x: viewSize.width / 2, y: viewSize.height / 2), factor: factor)
    }

    /// Puts a cell (cell units, may be fractional) in the middle of the screen (scene.ts centerOn).
    func centerOn(cellX: Double, cellY: Double) {
        node.position = mapPoint(cellX * mapTile, cellY * mapTile)
        changed()
    }

    /// A new map: start zoom, centred (scene.ts setMap).
    func reset(mapWidth: Int, mapHeight: Int) {
        mapSize = CGSize(width: Double(mapWidth) * mapTile, height: Double(mapHeight) * mapTile)
        zoom = CameraController.startZoom
        node.setScale(1 / zoom)
        centerOn(cellX: Double(mapWidth) / 2, cellY: Double(mapHeight) / 2)
    }

    /// Puts back a saved camera (#102): zoom within the limits, then the centre.
    func restore(zoom z: CGFloat, cellX: Double, cellY: Double) {
        zoom = min(CameraController.maxZoom, max(CameraController.minZoom, z))
        node.setScale(1 / zoom)
        centerOn(cellX: cellX, cellY: cellY)
    }

    /// The visible part of the world, browser coordinates.
    var visibleRect: CGRect {
        let w = viewSize.width / zoom
        let h = viewSize.height / zoom
        return CGRect(x: node.position.x - w / 2, y: -node.position.y - h / 2, width: w, height: h)
    }

    private func changed() {
        clamp()
        onChange?()
    }

    /// Soft clamp (not in the browser): at least 20 % of the screen keeps showing the map.
    private func clamp() {
        guard viewSize.width > 0, viewSize.height > 0, mapSize.width > 0, mapSize.height > 0 else { return }
        let visW = viewSize.width / zoom
        let visH = viewSize.height / zoom
        // SpriteKit y: the map spans −height…0.
        let x = min(mapSize.width + 0.3 * visW, max(-0.3 * visW, node.position.x))
        let y = min(0.3 * visH, max(-mapSize.height - 0.3 * visH, node.position.y))
        if x != node.position.x || y != node.position.y {
            node.position = CGPoint(x: x, y: y)
        }
    }
}
