import PlebusKit
import SwiftUI

/// The browser's `#zoom` as a vertical group of glass circles: zoom in, zoom out (local camera,
/// `ZOOM_STEP` around the screen centre) and centre on my buildings (the core's `zoom.home`,
/// which answers with a camera command).
struct ZoomButtons: View {
    let model: AppModel
    let zoom: ZoomView

    /// main.ts `ZOOM_STEP`.
    static let step = 1.4

    var body: some View {
        GlassGroup(spacing: 6) {
            VStack(spacing: 6) {
                // ART-FALLBACK: SF Symbols plus/minus/scope for the browser's drawn zoom icons.
                circle(symbol: "plus", label: zoom.zoomIn, id: "zoom.in") { model.zoom(by: ZoomButtons.step) }
                circle(symbol: "minus", label: zoom.zoomOut, id: "zoom.out") { model.zoom(by: 1 / ZoomButtons.step) }
                circle(symbol: "scope", label: zoom.home.label.plainText(), id: zoom.home.id) { model.send(zoom.home.action) }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("zoom")
    }

    private func circle(symbol: String, label: String, id: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(Color.plebusText)
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .glassCircle(interactive: true)
        .accessibilityLabel(Text(verbatim: label))
        .accessibilityIdentifier(id)
    }
}
