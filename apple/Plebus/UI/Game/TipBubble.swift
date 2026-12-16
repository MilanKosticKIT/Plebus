import PlebusKit
import SwiftUI

/// The long-press tip (the browser's hover `.tip`): a small glass card with the core's text.
/// The game screen places it above the finger at cell `tip.x`, `tip.y` (cell → screen with the
/// camera); the bubble itself never takes touches.
struct TipBubble: View {
    let model: AppModel
    let tip: TipView

    var body: some View {
        // One line like the browser (`white-space: nowrap`); wrapped at 280 pt when it does
        // not fit on the screen.
        ViewThatFits(in: .horizontal) {
            label.fixedSize()
            label
                .fixedSize(horizontal: false, vertical: true)
                .frame(width: 280, alignment: .leading)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .glass(radius: 12)
        .allowsHitTesting(false)
        .accessibilityIdentifier("tip")
    }

    private var label: some View {
        Text(verbatim: tip.text)
            .font(.system(size: 12))
            .foregroundStyle(Color.plebusText)
    }
}
