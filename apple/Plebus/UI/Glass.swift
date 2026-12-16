import SwiftUI

// The app's design layer: Apple's Liquid Glass (iOS 26) everywhere. Views use these helpers
// instead of calling the glass APIs directly, so the look stays the same across the app.

/// A glass surface (`glassEffect`), optionally tinted and reacting to touches.
struct GlassModifier<S: Shape>: ViewModifier {
    let shape: S
    var tint: Color?
    var interactive = false

    func body(content: Content) -> some View {
        content.glassEffect(glass, in: shape)
    }

    private var glass: Glass {
        var g = Glass.regular
        if let tint { g = g.tint(tint.opacity(0.35)) }
        if interactive { g = g.interactive() }
        return g
    }
}

extension View {
    /// A glass card with the app's corner radius.
    func glass(radius: CGFloat = Theme.radius, tint: Color? = nil, interactive: Bool = false) -> some View {
        modifier(GlassModifier(shape: RoundedRectangle(cornerRadius: radius, style: .continuous), tint: tint, interactive: interactive))
    }

    /// A glass capsule (pills, chips, small floating controls).
    func glassCapsule(tint: Color? = nil, interactive: Bool = false) -> some View {
        modifier(GlassModifier(shape: Capsule(), tint: tint, interactive: interactive))
    }

    /// A glass circle (round icon buttons).
    func glassCircle(tint: Color? = nil, interactive: Bool = false) -> some View {
        modifier(GlassModifier(shape: Circle(), tint: tint, interactive: interactive))
    }

    /// The native glass button style: `.glass`, or `.glassProminent` for the main action.
    @ViewBuilder
    func glassButtonStyle(prominent: Bool = false) -> some View {
        if prominent { buttonStyle(.glassProminent) } else { buttonStyle(.glass) }
    }
}

/// Groups floating glass elements so they blend and morph together (`GlassEffectContainer`).
struct GlassGroup<Content: View>: View {
    var spacing: CGFloat = Theme.gap
    @ViewBuilder let content: () -> Content

    var body: some View {
        GlassEffectContainer(spacing: spacing) { content() }
    }
}
