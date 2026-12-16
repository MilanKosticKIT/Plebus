import SwiftUI

/// Shows its content at its natural height, or in a vertical ScrollView when it does not fit the
/// height offered (cap it with `.frame(maxHeight:)`). Like a CSS box with `max-height` and
/// `overflow-y: auto`.
struct FitOrScroll<Content: View>: View {
    let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        ViewThatFits(in: .vertical) {
            content
            ScrollView {
                content
            }
        }
    }
}
