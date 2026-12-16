import PlebusKit
import SwiftUI

/// The browser's `#toasts` as glass capsules above the build bar, newest at the bottom, tinted
/// red for errors; each fades out over its last 0.6 s (the CSS animation) until `until`.
struct ToastsList: View {
    let toasts: [Toast]

    var body: some View {
        VStack(spacing: 6) {
            Spacer(minLength: 0)
            ForEach(toasts) { toast in
                TimelineView(.periodic(from: .now, by: 0.1)) { _ in
                    bubble(toast)
                        .opacity(opacity(toast, now: AppModel.now()))
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 180)
        .frame(maxWidth: .infinity)
        .allowsHitTesting(false)
    }

    private func bubble(_ toast: Toast) -> some View {
        Text(toast.text)
            .font(.system(size: 14, weight: .medium))
            .foregroundStyle(Color.plebusText)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .glassCapsule(tint: toast.kind == .info ? nil : Color.plebusBad)
            .accessibilityAddTraits(.updatesFrequently)
    }

    private func opacity(_ toast: Toast, now: Double) -> Double {
        min(1, max(0, (toast.until - now) / 600))
    }
}
