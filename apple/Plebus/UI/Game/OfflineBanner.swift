import SwiftUI

/// The browser's `#offline` pill as an amber-tinted glass capsule, top centre under the top bar. The text is the one in
/// index.html (the core only says `offline: true`).
struct OfflineBanner: View {
    var body: some View {
        VStack {
            Text("Connection lost, reconnecting…")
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
