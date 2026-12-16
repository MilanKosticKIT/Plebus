import SwiftUI

// The app's design layer: Apple's Liquid Glass (iOS 26) everywhere, with the iOS 18 material
// look as the fallback. Every view uses these helpers instead of calling the APIs directly, so
// the availability check lives in this one file.

/// A glass surface: `glassEffect` on iOS 26, `ultraThinMaterial` + border before.
struct GlassModifier<S: InsettableShape>: ViewModifier {
    let shape: S
    var tint: Color?
    var interactive = false

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content.glassEffect(glass, in: shape)
        } else {
            content
                .background(shape.fill(.ultraThinMaterial))
                .background(shape.fill((tint ?? Color.plebusGlass).opacity(tint == nil ? 0.5 : 0.25)))
                .overlay(shape.strokeBorder(Color.plebusBorder, lineWidth: 1))
        }
    }

    @available(iOS 26.0, *)
    private var glass: Glass {
        var g = Glass.regular
        if let tint { g = g.tint(tint.opacity(0.35)) }
        if interactive { g = g.interactive() }
        return g
    }
}

extension View {
    /// A glass card with the app's corner radius (the browser's `.glass` class).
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

    /// The native glass button style: `.glass` / `.glassProminent` on iOS 26,
    /// `.bordered` / `.borderedProminent` before.
    @ViewBuilder
    func glassButtonStyle(prominent: Bool = false) -> some View {
        if #available(iOS 26.0, *) {
            if prominent { buttonStyle(.glassProminent) } else { buttonStyle(.glass) }
        } else {
            if prominent { buttonStyle(.borderedProminent) } else { buttonStyle(.bordered) }
        }
    }
}

/// Groups floating glass elements so they blend and morph together (`GlassEffectContainer`
/// on iOS 26, a plain stack before).
struct GlassGroup<Content: View>: View {
    var spacing: CGFloat = Theme.gap
    @ViewBuilder let content: () -> Content

    var body: some View {
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: spacing) { content() }
        } else {
            content()
        }
    }
}
