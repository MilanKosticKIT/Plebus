import SwiftUI

/// The browser's `#offline` pill as an amber-tinted glass capsule, top centre under the top bar.
struct OfflineBanner: View {
    /// The core's `offlineText` (index.html `#offline`).
    let text: String

    var body: some View {
        VStack {
            Text(verbatim: text)
                .font(.system(size: 14))
                .foregroundStyle(Color.plebusText)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .glassCapsule(tint: Color(hex: 0xf59e0b))
                .padding(.top, 96)
                .accessibilityIdentifier("offline")
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity)
        .allowsHitTesting(false)
    }
}
