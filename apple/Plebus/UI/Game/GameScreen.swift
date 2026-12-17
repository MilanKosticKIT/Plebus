import PlebusKit
import SwiftUI

/// The game: the map at the bottom, the HUD around it in the browser's phone layout.
/// Top: top bar, pause banner, nerd panel (left) and, in the wide layout, the building panel
/// (right). "Wide" (passed to the views as `landscape`) = wider than tall, or wider than the
/// browser's phone breakpoint of 700 pt: iPhone landscape, every iPad window except narrow
/// Split View / Stage Manager windows, the Mac (#96). Narrow windows get the phone layout.
/// Bottom (above the build bar): zoom buttons, building panel (portrait), build menu, confirm
/// bar or placing pill, build bar. Toasts and the offline banner come from RootView.
struct GameScreen: View {
    let model: AppModel
    let hud: GameHud

    var body: some View {
        ZStack {
            mapView(hud)
            // The HUD at the chosen interface size (Auftrag 35); the map keeps its own zoom.
            ScaledLayer(scale: model.view?.uiScale ?? 1) { size in
                let landscape = size.width > size.height || size.width > 700
                let gap: CGFloat = landscape ? Theme.gap : 8
                VStack(spacing: gap) {
                    TopBar(model: model, top: hud.topBar, landscape: landscape)
                        // The HUD grows with Dynamic Type only so far, or it would cover the map (#100).
                        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    if let banner = hud.pauseBanner {
                        PauseBannerBar(model: model, banner: banner)
                    }
                    HStack(alignment: .top, spacing: gap) {
                        if let nerd = hud.nerd {
                            NerdPanel(model: model, nerd: nerd)
                                .frame(maxWidth: landscape ? 330 : CGFloat.infinity)
                                .frame(maxHeight: size.height * (landscape ? 0.6 : 0.42))
                        }
                        if landscape {
                            Spacer(minLength: 0)
                            if let panel = hud.panel {
                                PanelCard(model: model, panel: panel, landscape: true, maxHeight: max(120, size.height - 180))
                                    .frame(width: 340)
                            }
                        }
                    }
                    Spacer(minLength: 0)
                    bottom(landscape: landscape, gap: gap, height: size.height)
                }
                .padding(.horizontal, gap)
                .padding(.top, 4)
                .padding(.bottom, 4)
            }
            if let tip = hud.tip {
                // Over its cell, like the browser's hover tip: the map publishes its camera.
                // Full screen like the map, so both use the same coordinates.
                GeometryReader { full in
                    let p = model.mapCamera.screenPoint(cellX: Double(tip.x) + 0.5, cellY: Double(tip.y), in: full.size)
                    TipBubble(model: model, tip: tip)
                        .frame(maxWidth: min(300, full.size.width - 24))
                        .fixedSize(horizontal: false, vertical: true)
                        .scaleEffect(model.view?.uiScale ?? 1)
                        .position(
                            x: min(max(p.x, 162), full.size.width - 162),
                            y: max(p.y - 56, 110))
                }
                .ignoresSafeArea()
                .allowsHitTesting(false)
            }
        }
    }

    @ViewBuilder
    private func bottom(landscape: Bool, gap: CGFloat, height: CGFloat) -> some View {
        // Zoom buttons give way to the build menu, the panel and the confirm bar (browser rules).
        let showZoom = hud.buildMenu == nil && hud.confirm == nil && hud.panel == nil
        // One glass group: the floating controls share their sampling region (they are
        // further apart than its spacing, so they do not merge).
        GlassGroup(spacing: 4) {
            VStack(spacing: gap) {
                if showZoom {
                    HStack {
                        Spacer(minLength: 0)
                        ZoomButtons(model: model, zoom: hud.zoom)
                            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    }
                }
                if !landscape, let panel = hud.panel {
                    PanelCard(model: model, panel: panel, landscape: false, maxHeight: height * 0.42)
                }
                if let menu = hud.buildMenu {
                    BuildMenuSheet(model: model, menu: menu, landscape: landscape, maxHeight: max(140, height * (landscape ? 0.5 : 0.55)))
                }
                if let confirm = hud.confirm {
                    ConfirmBar(model: model, confirm: confirm, landscape: landscape)
                } else if let pill = hud.placingPill {
                    PlacingPillBar(model: model, pill: pill)
                }
                BuildBar(model: model, bar: hud.buildBar, landscape: landscape)
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            }
        }
    }

    /// The 2D map, or the RealityKit prototype when nerd mode chose it (#99; not on the Mac yet).
    @ViewBuilder
    private func mapView(_ hud: GameHud) -> some View {
        #if !targetEnvironment(macCatalyst)
        if model.view?.renderer == "3d" {
            RealityMapView(model: model)
        } else {
            MapView(model: model, label: hud.mapLabel, fps: model.view?.fps ?? 60)
                .ignoresSafeArea()
        }
        #else
        MapView(model: model, label: hud.mapLabel, fps: model.view?.fps ?? 60)
            .ignoresSafeArea()
        #endif
    }
}
