import PlebusKit
import SwiftUI

/// The browser's `#paused` banner under the top bar as an amber-tinted glass capsule:
/// "Paused by …" and Resume for the host.
struct PauseBannerBar: View {
    let model: AppModel
    let banner: PauseBanner

    var body: some View {
        HStack(spacing: 10) {
            RichTextView(rich: banner.text, size: 14)
                .fontWeight(.semibold)
                .lineLimit(2)
            if let resume = banner.resume {
                CoreButtonView(button: resume, model: model, size: 13)
                    .controlSize(.small)
                    .fixedSize()
            }
        }
        .padding(.leading, 16)
        .padding(.trailing, banner.resume == nil ? 16 : 6)
        .padding(.vertical, 6)
        .glassCapsule(tint: Color(hex: 0xfbbf24))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("paused")
    }
}
