import SwiftUI

/// Shows its content at its natural height, and scrolls it when taller than `maxHeight`. Like a
/// CSS box with `max-height` and `overflow-y: auto`. The content's height is measured, because
/// `.frame(maxHeight:)` would grow the box to `maxHeight` and centre the content in empty glass.
struct FitOrScroll<Content: View>: View {
    let maxHeight: CGFloat
    let content: Content
    @State private var contentHeight: CGFloat = 0

    init(maxHeight: CGFloat, @ViewBuilder content: () -> Content) {
        self.maxHeight = maxHeight
        self.content = content()
    }

    var body: some View {
        ScrollView {
            content
                .onGeometryChange(for: CGFloat.self) { proxy in
                    proxy.size.height
                } action: { height in
                    contentHeight = height
                }
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(height: min(contentHeight, maxHeight))
    }
}
