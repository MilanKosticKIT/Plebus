#if !targetEnvironment(macCatalyst)
import PlebusKit
import RealityKit
import SwiftUI

/// The 3D map prototype (#99), shown instead of `MapView` when the core says `renderer == "3d"`
/// (nerd mode → pause menu → Map renderer). Pan with one finger, pinch to zoom, tap selects
/// or builds like the 2D map. Taps go through `GroundCamera` (ray onto the ground plane).
struct RealityMapView: View {
    let model: AppModel
    @State private var map = RealityMap()
    @State private var camera = GroundCamera()
    @State private var dragStart: CGSize = .zero
    @State private var pinchStart: CGFloat = 1
    @State private var cameraSeq: Int?

    var body: some View {
        GeometryReader { geo in
            RealityView { content in
                content.add(map.root)
            }
            .background(Color.plebusBg)
            .onAppear { map.viewSize = geo.size }
            .onChange(of: geo.size) { _, size in map.viewSize = size }
            .onChange(of: model.terrain?.key, initial: true) { _, _ in
                guard let terrain = model.terrain else { return }
                map.apply(terrain: terrain, art: model.art)
                camera = map.groundCamera
            }
            .onChange(of: model.scene?.version, initial: true) { _, _ in
                if let scene = model.scene { map.apply(scene: scene) }
            }
            .onChange(of: model.camera?.seq, initial: true) { _, _ in
                guard let command = model.camera, command.seq != cameraSeq else { return }
                cameraSeq = command.seq
                if let cell = command.centerOn { camera.centerOn(x: cell.x, z: cell.y) }
                if let factor = command.zoomBy { camera.zoom(by: factor) }
            }
            .onChange(of: model.localZoom?.seq) { _, _ in
                if let zoom = model.localZoom { camera.zoom(by: zoom.factor) }
            }
            .onChange(of: camera) { _, next in map.setCamera(next) }
            .gesture(
                DragGesture(minimumDistance: 4)
                    .onChanged { value in
                        let d = CGSize(width: value.translation.width - dragStart.width, height: value.translation.height - dragStart.height)
                        camera.pan(dx: Double(d.width), dy: Double(d.height), height: Double(geo.size.height))
                        dragStart = value.translation
                    }
                    .onEnded { _ in dragStart = .zero }
            )
            .simultaneousGesture(
                MagnifyGesture()
                    .onChanged { value in
                        camera.zoom(by: Double(value.magnification / pinchStart))
                        pinchStart = value.magnification
                    }
                    .onEnded { _ in pinchStart = 1 }
            )
            .simultaneousGesture(
                SpatialTapGesture()
                    .onEnded { value in
                        if let cell = map.cell(at: value.location) { model.tapCell(x: cell.x, y: cell.y) }
                    }
            )
            .accessibilityElement()
            .accessibilityLabel(Text(model.view?.game?.mapLabel ?? "Map"))
            .accessibilityIdentifier("map3d")
        }
        .ignoresSafeArea()
    }
}
#endif
