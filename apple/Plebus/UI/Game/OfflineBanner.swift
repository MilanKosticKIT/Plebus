import PlebusKit
import SwiftUI

/// The browser's `#offline` pill as an amber-tinted glass capsule, top centre under the top bar;
/// after 10 s without the server the core adds "Play offline" below it (#108).
struct OfflineBanner: View {
    /// The core's `offlineText` (index.html `#offline`).
    let text: String
    /// The core's `offlinePlay`.
    var play: CoreButton?
    let model: AppModel

    var body: some View {
        VStack(spacing: 8) {
            Text(verbatim: text)
                .font(.system(size: 14))
                .foregroundStyle(Color.plebusText)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .glassCapsule(tint: Color(hex: 0xf59e0b))
                .padding(.top, 96)
                .allowsHitTesting(false)
                .accessibilityIdentifier("offline")
            if let play {
                CoreButtonView(button: play, model: model, size: 14)
            }
            Spacer(minLength: 0)
                .allowsHitTesting(false)
        }
        .frame(maxWidth: .infinity)
    }
}
