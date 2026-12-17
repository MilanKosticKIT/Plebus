import Observation
import PlebusKit
import SpriteKit
import UIKit

// The map (PLAN §5, tasks 06 + 07): client/src/scene.ts on SpriteKit.
//
// COORDINATES: browser coordinates everywhere (y down, 1 cell = 32 pt); `mapPoint` flips y for
// SpriteKit (see MapDraw.swift). The SKView runs with `ignoresSiblingOrder`, so the drawing
// order is given by zPosition only: one layer node per scene.ts camera child, 10 apart, and
// small offsets inside a layer for Pixi's insertion order.
//
// Updates: the terrain is rebuilt only when `TerrainView.key` changes, each scene part only when
// its version changes. Per frame only bars, trader ships and chunk culling are touched.

/// Layer order, bottom → top (scene.ts camera children, PLAN §5).
private enum LayerZ {
    static let ground: CGFloat = 0
    static let patches: CGFloat = 10
    static let ridges: CGFloat = 20
    static let forest: CGFloat = 30
    static let features: CGFloat = 40
    static let ore: CGFloat = 50
    static let carpet: CGFloat = 60
    static let grid: CGFloat = 70
    static let borders: CGFloat = 80
    static let area: CGFloat = 90
    static let buildings: CGFloat = 100
    static let selection: CGFloat = 110
    static let ghost: CGFloat = 120
}

@MainActor
final class MapScene: SKScene, UIGestureRecognizerDelegate {
    private let model: AppModel
    private let cam = CameraController()
    /// Mac right click (Auftrag 37), see `RightClickCatcher`.
    private let rightClickCatcher = RightClickCatcher()
    private var rightClickInteraction: UIContextMenuInteraction?

    private let groundLayer = MapScene.layer(LayerZ.ground)
    private let patchLayer = MapScene.layer(LayerZ.patches)
    private let ridgeLayer = MapScene.layer(LayerZ.ridges)
    private let forestLayer = MapScene.layer(LayerZ.forest)
    private let featureLayer = MapScene.layer(LayerZ.features)
    private let oreLayer = MapScene.layer(LayerZ.ore)
    private let carpetLayer = MapScene.layer(LayerZ.carpet)
    private let gridLayer = MapScene.layer(LayerZ.grid)
    private let borderLayer = MapScene.layer(LayerZ.borders)
    private let areaLayer = MapScene.layer(LayerZ.area)
    private let buildingLayer = MapScene.layer(LayerZ.buildings)
    private let selectionLayer = MapScene.layer(LayerZ.selection)
    private let ghostLayer = MapScene.layer(LayerZ.ghost)

    private lazy var terrainBuilder = TerrainBuilder(groundLayer: groundLayer, ridgeLayer: ridgeLayer, featureLayer: featureLayer)
    /// The map stays covered until its shore is painted, at most 4 s (Auftrag 38).
    private let shoreGate = ReadyGate(timeout: 4)
    private lazy var buildingNodes = BuildingNodes(layer: buildingLayer)
    private lazy var forestNodes = ForestNodes(layer: forestLayer)
    private lazy var oreNodes = OreNodes(layer: oreLayer)
    private lazy var wildNodes = WildNodes(layer: patchLayer)
    private lazy var overlays = Overlays(carpet: carpetLayer, grid: gridLayer, borders: borderLayer, area: areaLayer, selection: selectionLayer)
    private lazy var ghost = GhostNode(layer: ghostLayer)

    /// What is shown: the terrain's key, the scene's part versions, the last camera commands.
    private var terrainKey: String?
    private var shownVersions: SceneVersions?
    private var current: SceneView?
    private var cameraSeq: Int?
    private var localZoomSeq: Int?
    private var observing = false

    private var recognizers: [UIGestureRecognizer] = []
    private var pressedCell: (x: Int, y: Int)?
    /// The cell under the mouse/trackpad pointer, so only cell changes go to the core (#98).
    private var hoveredCell: (x: Int, y: Int)?
    /// The last touch the tap recogniser got came from a mouse/trackpad (builds at once).
    private var tapByPointer = false

    // Frame numbers for nerd mode, sent about once a second.
    private var statsStart: TimeInterval = 0
    private var lastFrame: TimeInterval = 0
    private var frames = 0
    private var slowestMs: Double = 0

    private static func layer(_ z: CGFloat) -> SKNode {
        let node = SKNode()
        node.zPosition = z
        return node
    }

    init(model: AppModel) {
        self.model = model
        super.init(size: CGSize(width: 390, height: 844))
        scaleMode = .resizeFill
        backgroundColor = UIColor(css: "#0b1220")
        anchorPoint = CGPoint(x: 0.5, y: 0.5)
        for layer in [groundLayer, patchLayer, ridgeLayer, forestLayer, featureLayer, oreLayer, carpetLayer, gridLayer,
                      borderLayer, areaLayer, buildingLayer, selectionLayer, ghostLayer] {
            addChild(layer)
        }
        gridLayer.isHidden = true
        carpetLayer.isHidden = true
        addChild(cam.node)
        camera = cam.node
        cam.onChange = { [weak self] in self?.cameraMoved() }
    }

    required init?(coder aDecoder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    // MARK: - Lifecycle

    override func didMove(to view: SKView) {
        cam.viewSize = size
        addRecognizers(to: view)
        if !observing {
            observing = true
            observeModel()
        }
        cameraMoved()
        publishCamera()
    }

    override func willMove(from view: SKView) {
        for recognizer in recognizers { view.removeGestureRecognizer(recognizer) }
        recognizers = []
        if let rightClickInteraction { view.removeInteraction(rightClickInteraction) }
        rightClickInteraction = nil
    }

    override func didChangeSize(_ oldSize: CGSize) {
        super.didChangeSize(oldSize)
        cam.viewSize = size
        cameraMoved()
        publishCamera()
    }

    // MARK: - Model

    /// Applies the model now and again whenever one of the properties read here changes.
    private func observeModel() {
        withObservationTracking {
            applyModel()
        } onChange: { [weak self] in
            Task { @MainActor [weak self] in
                self?.observeModel()
            }
        }
    }

    private func applyModel() {
        applyTerrain(model.terrain)
        applyScene(model.scene)
        applyCamera(model.camera)
        applyLocalZoom(model.localZoom)
    }

    /// scene.ts setMap: everything starts over with a new map.
    private func applyTerrain(_ terrain: TerrainView?) {
        if terrain?.key == terrainKey { return }
        terrainKey = terrain?.key
        terrainBuilder.clear()
        buildingNodes.clear()
        forestNodes.clear()
        oreNodes.clear()
        wildNodes.clear()
        overlays.clear()
        ghost.apply(nil)
        shownVersions = nil
        guard let terrain else {
            model.mapReady = true
            return
        }
        // Covered while the coast is painted in the background, then faded in (Auftrag 38).
        model.mapReady = false
        shoreGate.onReady = { [weak self] in self?.model.mapReady = true }
        terrainBuilder.shoreGate = shoreGate
        Measure.run("map.terrain") { terrainBuilder.build(terrain) }
        overlays.buildGrid(width: terrain.width, height: terrain.height)
        cam.reset(mapWidth: terrain.width, mapHeight: terrain.height)
        // A cold start in the same game: the camera where it was (#102).
        if let saved = model.savedCamera(for: terrain.key) {
            cam.restore(zoom: CGFloat(saved.zoom), cellX: saved.cx, cellY: saved.cy)
        }
        publishCamera()
    }

    /// Each part only when its version changed.
    private func applyScene(_ scene: SceneView?) {
        current = scene
        guard let scene else { return }
        let old = shownVersions
        let v = scene.versions
        let width = terrainBuilder.width > 0 ? terrainBuilder.width : scene.width
        let placing = scene.placing != nil
        // Each part measured (#103): signposts in Instruments, averages in nerd mode.
        if old?.buildings != v.buildings {
            Measure.run("map.buildings") { buildingNodes.apply(scene.buildings) }
        }
        if old?.forest != v.forest {
            Measure.run("map.forest") {
                forestNodes.applyTrees(scene.trees ?? [], treesByCell: terrainBuilder.treesByCell)
                forestNodes.applyMarks(scene.forest ?? [], mapWidth: width)
            }
        }
        if old?.ore != v.ore {
            Measure.run("map.ore") { oreNodes.apply(scene.ore ?? [], mapWidth: width) }
        }
        if old?.patches != v.patches {
            Measure.run("map.wilds") {
                wildNodes.applyWilds(scene.wilds ?? [])
                wildNodes.applyGround(scene.ground ?? [], mapWidth: width, mapHeight: terrainBuilder.height > 0 ? terrainBuilder.height : scene.height)
            }
        }
        if old?.territories != v.territories {
            Measure.run("map.territories") { overlays.setTerritories(scene.territories ?? [], placing: placing) }
        }
        Measure.run("map.overlays") {
            if old?.area != v.area {
                overlays.setArea(scene.area, mapWidth: width)
            }
            if old?.selection != v.selection {
                overlays.setSelection(scene.selection)
            }
            if old?.placing != v.placing {
                overlays.setPlacing(placing)
                ghost.apply(scene.placing?.ghost)
            }
        }
        shownVersions = v
    }

    /// The core's camera commands (centre on a cell, zoom), once per `seq`.
    private func applyCamera(_ command: CameraCommand?) {
        guard let command, command.seq != cameraSeq else { return }
        cameraSeq = command.seq
        if let cell = command.centerOn { cam.centerOn(cellX: cell.x, cellY: cell.y) }
        if let factor = command.zoomBy { cam.zoomBy(CGFloat(factor)) }
        publishCamera()
    }

    /// The HUD's +/− buttons: zoom around the view centre, once per `seq`.
    private func applyLocalZoom(_ zoom: AppModel.LocalZoom?) {
        guard let zoom, zoom.seq != localZoomSeq else { return }
        localZoomSeq = zoom.seq
        cam.zoomBy(CGFloat(zoom.factor))
        publishCamera()
    }

    // MARK: - Camera

    /// After every move: the UI-test value (`canvas.dataset.zoom` in the browser).
    private func cameraMoved() {
        let c = cam.centerCell
        view?.accessibilityValue = String(format: "zoom %.3f cx %.1f cy %.1f", Double(cam.zoom), Double(c.x), Double(c.y))
    }

    /// Publishes the camera to the model (tooltip position); at gesture ends and after commands,
    /// not every frame, because the model is observed by SwiftUI.
    private func publishCamera() {
        let c = cam.centerCell
        let next = MapCamera(zoom: Double(cam.zoom), cx: Double(c.x), cy: Double(c.y))
        if model.mapCamera != next {
            model.mapCamera = next
            model.saveCamera(next)
        }
    }

    /// scene.ts cull: hides chunks off screen, features and ridges with a TILE margin for overhangs.
    private func cull() {
        let r = cam.visibleRect
        let left = Double(r.minX)
        let top = Double(r.minY)
        let right = Double(r.maxX)
        let bottom = Double(r.maxY)
        let size = Double(mapChunk) * mapTile
        let margin = mapTile
        for chunk in terrainBuilder.chunks {
            let groundVisible = chunk.x < right && chunk.x + size > left && chunk.y < bottom && chunk.y + size > top
            let featuresVisible = chunk.x - margin < right && chunk.x + size + margin > left
                && chunk.y - margin < bottom && chunk.y + size + margin > top
            if chunk.ground.isHidden == groundVisible { chunk.ground.isHidden = !groundVisible }
            if chunk.ridges.isHidden == featuresVisible { chunk.ridges.isHidden = !featuresVisible }
            if chunk.features.isHidden == featuresVisible { chunk.features.isHidden = !featuresVisible }
        }
    }

    // MARK: - Frame

    override func update(_ currentTime: TimeInterval) {
        cull()
        if let scene = current {
            buildingNodes.animate(now: AppModel.now(), at: scene.at, pace: scene.pace)
        }
        measure(currentTime)
    }

    private func measure(_ time: TimeInterval) {
        if lastFrame > 0 { slowestMs = max(slowestMs, (time - lastFrame) * 1000) }
        lastFrame = time
        frames += 1
        if statsStart == 0 {
            statsStart = time
            return
        }
        let span = time - statsStart
        if span >= 1 {
            model.nerdClient(fps: Double(frames) / span, frameMs: slowestMs, nodes: visibleNodes(self), drawCalls: nil)
            statsStart = time
            frames = 0
            slowestMs = 0
        }
    }

    /// Nodes not hidden (SpriteKit has no public node or draw-call counter).
    private func visibleNodes(_ node: SKNode) -> Int {
        var count = 1
        for child in node.children where !child.isHidden {
            count += visibleNodes(child)
        }
        return count
    }

    // MARK: - Input

    private func addRecognizers(to view: SKView) {
        guard recognizers.isEmpty else { return }
        view.isMultipleTouchEnabled = true

        // One finger pans; two fingers pan by their midpoint while the pinch zooms around it.
        let pan = UIPanGestureRecognizer(target: self, action: #selector(handlePan(_:)))
        pan.minimumNumberOfTouches = 1
        pan.maximumNumberOfTouches = 2
        pan.delegate = self

        let pinch = UIPinchGestureRecognizer(target: self, action: #selector(handlePinch(_:)))
        pinch.delegate = self

        // No double-tap zoom: it would delay every single tap (placing, selecting) by ~0.25 s.
        let tap = UITapGestureRecognizer(target: self, action: #selector(handleTap(_:)))

        let press = UILongPressGestureRecognizer(target: self, action: #selector(handlePress(_:)))
        press.minimumPressDuration = 0.35
        // The browser's touch threshold before a tap turns into a drag.
        press.allowableMovement = 10

        tap.delegate = self

        // Mouse and trackpad (#98): hover = the browser's onHover, secondary click = right click
        // (cancel), scroll wheel / two-finger scroll = zoom around the pointer.
        let hover = UIHoverGestureRecognizer(target: self, action: #selector(handleHover(_:)))
        let secondary = UITapGestureRecognizer(target: self, action: #selector(handleSecondaryClick(_:)))
        secondary.buttonMaskRequired = .secondary
        let scroll = UIPanGestureRecognizer(target: self, action: #selector(handleScroll(_:)))
        scroll.allowedScrollTypesMask = .all
        scroll.maximumNumberOfTouches = 0 // scroll events only, never fingers

        #if targetEnvironment(macCatalyst)
        // The secondary-button tap does not fire on the Mac (Auftrag 37): there the right click
        // comes through the system's context-menu hook, which shows no menu.
        recognizers = [pan, pinch, tap, press, hover, scroll]
        let rightClick = UIContextMenuInteraction(delegate: rightClickCatcher)
        rightClickCatcher.onRightClick = { [weak self] in self?.model.rightClick() }
        view.addInteraction(rightClick)
        rightClickInteraction = rightClick
        _ = secondary
        #else
        recognizers = [pan, pinch, tap, press, hover, secondary, scroll]
        #endif
        for recognizer in recognizers { view.addGestureRecognizer(recognizer) }
    }

    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
        let pair = [gestureRecognizer, other]
        return pair.contains { $0 is UIPanGestureRecognizer } && pair.contains { $0 is UIPinchGestureRecognizer }
    }

    @objc private func handlePan(_ recognizer: UIPanGestureRecognizer) {
        guard let view else { return }
        switch recognizer.state {
        case .changed:
            let t = recognizer.translation(in: view)
            cam.pan(by: t)
            recognizer.setTranslation(.zero, in: view)
        case .ended, .cancelled, .failed:
            publishCamera()
        default:
            break
        }
    }

    @objc private func handlePinch(_ recognizer: UIPinchGestureRecognizer) {
        guard let view else { return }
        switch recognizer.state {
        case .changed:
            if recognizer.numberOfTouches >= 2 {
                cam.zoomAt(recognizer.location(in: view), factor: recognizer.scale)
            }
            recognizer.scale = 1
        case .ended, .cancelled, .failed:
            publishCamera()
        default:
            break
        }
    }

    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        if gestureRecognizer is UITapGestureRecognizer { tapByPointer = touch.type == .indirectPointer }
        return true
    }

    @objc private func handleTap(_ recognizer: UITapGestureRecognizer) {
        guard let view, recognizer.state == .ended else { return }
        if let cell = cell(at: recognizer.location(in: view)) {
            model.tapCell(x: cell.x, y: cell.y, pointer: tapByPointer)
        }
    }

    /// scene.ts pointermove/pointerleave for a mouse: the hover cell, only when it changes.
    @objc private func handleHover(_ recognizer: UIHoverGestureRecognizer) {
        guard let view else { return }
        switch recognizer.state {
        case .began, .changed:
            let cell = cell(at: recognizer.location(in: view))
            guard let cell else {
                if hoveredCell != nil {
                    hoveredCell = nil
                    model.hoverEnd()
                }
                return
            }
            if cell.x != hoveredCell?.x || cell.y != hoveredCell?.y {
                hoveredCell = cell
                model.hoverCell(x: cell.x, y: cell.y)
            }
        case .ended, .cancelled, .failed:
            if hoveredCell != nil {
                hoveredCell = nil
                model.hoverEnd()
            }
        default:
            break
        }
    }

    /// Right click on the map = the browser's contextmenu → cancel.
    @objc private func handleSecondaryClick(_ recognizer: UITapGestureRecognizer) {
        if recognizer.state == .ended { model.rightClick() }
    }

    /// scene.ts wheel: zoom around the pointer by `1.0015^(−deltaY)`. UIKit's scroll translation
    /// points the other way than the browser's deltaY (scrolling down = content up).
    @objc private func handleScroll(_ recognizer: UIPanGestureRecognizer) {
        guard let view else { return }
        switch recognizer.state {
        case .changed:
            let deltaY = -recognizer.translation(in: view).y
            cam.zoomAt(recognizer.location(in: view), factor: CGFloat(pow(1.0015, -Double(deltaY))))
            recognizer.setTranslation(.zero, in: view)
        case .ended, .cancelled, .failed:
            publishCamera()
        default:
            break
        }
    }

    /// Long press: the footprint follows the finger (`pressCell`), released with `pressEnd`.
    @objc private func handlePress(_ recognizer: UILongPressGestureRecognizer) {
        guard let view else { return }
        switch recognizer.state {
        case .began, .changed:
            let cell = cell(at: recognizer.location(in: view))
            if let cell, cell.x != pressedCell?.x || cell.y != pressedCell?.y {
                pressedCell = cell
                model.pressCell(x: cell.x, y: cell.y)
            }
        case .ended, .cancelled, .failed:
            pressedCell = nil
            model.pressEnd()
        default:
            break
        }
    }

    /// scene.ts toCell: the cell under a screen point, nil outside the map. While placing, the
    /// finger is the centre of the 2 × 2 footprint, so the cell is its top-left
    /// (`offset = FOOTPRINT / 2 − 0.5`).
    func cell(at point: CGPoint) -> (x: Int, y: Int)? {
        let w = cam.world(fromScreen: point)
        let wx = Double(w.x)
        let wy = Double(w.y)
        let width = terrainBuilder.width > 0 ? terrainBuilder.width : (current?.width ?? 0)
        let height = terrainBuilder.height > 0 ? terrainBuilder.height : (current?.height ?? 0)
        let footprint = 2.0
        let offset = current?.placing != nil ? footprint / 2 - 0.5 : 0
        if wx < 0 || wy < 0 || wx >= Double(width) * mapTile || wy >= Double(height) * mapTile { return nil }
        return (x: Int((wx / mapTile - offset).rounded(.down)), y: Int((wy / mapTile - offset).rounded(.down)))
    }
}

// MARK: - MapRendering (#99): a thin adapter over what the scene already does.

extension MapScene: MapRendering {
    func apply(terrain: TerrainView, art: ArtCatalog?) {
        applyTerrain(terrain)
    }

    func apply(scene: SceneView) {
        applyScene(scene)
    }

    func setFrameRate(_ fps: Int) {
        view?.preferredFramesPerSecond = fps
    }

    var camera: MapCameraState {
        let c = cam.centerCell
        return MapCamera(zoom: Double(cam.zoom), cx: Double(c.x), cy: Double(c.y))
    }

    func screenPoint(ofCell x: Double, _ y: Double) -> CGPoint {
        camera.screenPoint(cellX: x, cellY: y, in: size)
    }

    func zoom(by factor: Double, around point: CGPoint?) {
        if let point { cam.zoomAt(point, factor: CGFloat(factor)) } else { cam.zoomBy(CGFloat(factor)) }
        publishCamera()
    }

    func centerOn(x: Double, y: Double) {
        cam.centerOn(cellX: x, cellY: y)
        publishCamera()
    }
}

/// Turns the context-menu request of a right click into the browser's right click, without a
/// menu (Mac Catalyst, Auftrag 37).
final class RightClickCatcher: NSObject, UIContextMenuInteractionDelegate {
    var onRightClick: () -> Void = {}

    func contextMenuInteraction(_ interaction: UIContextMenuInteraction, configurationForMenuAtLocation location: CGPoint) -> UIContextMenuConfiguration? {
        onRightClick()
        return nil
    }
}
