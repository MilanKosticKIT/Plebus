import SwiftUI

/// The browser's `.glass` class: frosted, tinted dark, thin light border, radius 14.
struct GlassModifier: ViewModifier {
    var radius: CGFloat = Theme.radius

    func body(content: Content) -> some View {
        content
            .background(
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .fill(.ultraThinMaterial)
                    .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).fill(Color.plebusGlass))
            )
            .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).stroke(Color.plebusBorder, lineWidth: 1))
    }
}

extension View {
    func glass(radius: CGFloat = Theme.radius) -> some View {
        modifier(GlassModifier(radius: radius))
    }
}
