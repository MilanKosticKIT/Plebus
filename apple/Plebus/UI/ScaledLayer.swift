import SwiftUI

/// Draws its content `scale` times larger (Auftrag 35, interface size): laid out in the space
/// divided by the scale, then scaled up from the top-left corner, so it fills exactly the same
/// area and taps still land where they look. At 1 it is a plain full-size layer.
struct ScaledLayer<Content: View>: View {
    let scale: Double
    @ViewBuilder let content: (CGSize) -> Content

    var body: some View {
        GeometryReader { geo in
            let s = max(0.5, scale)
            let size = CGSize(width: geo.size.width / s, height: geo.size.height / s)
            content(size)
                .frame(width: size.width, height: size.height)
                .scaleEffect(s, anchor: .topLeading)
        }
    }
}

extension View {
    /// This view at the interface size (Auftrag 35), e.g. a sheet's content or a menu screen.
    /// At 100 % the view stays exactly as it was.
    @ViewBuilder
    func uiScaled(_ scale: Double) -> some View {
        if scale == 1 {
            self
        } else {
            ScaledLayer(scale: scale) { _ in self }
        }
    }
}
