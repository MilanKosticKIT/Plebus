import PlebusKit
import SwiftUI

/// The browser's `#confirm` as a glass bar: the spot chosen by the first tap, the reason in bad
/// tone when it does not fit, Cancel and Build (native glass buttons).
struct ConfirmBar: View {
    let model: AppModel
    let confirm: ConfirmView
    let landscape: Bool

    var body: some View {
        HStack(spacing: 8) {
            Text(confirm.text)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(confirm.ok ? Color.plebusText : Color.plebusBad)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityIdentifier("confirm.text")
            CoreButtonView(button: confirm.cancel, model: model)
                .fixedSize()
            CoreButtonView(button: confirm.build, model: model)
                .fixedSize()
        }
        .padding(.leading, 16)
        .padding(.trailing, 8)
        .padding(.vertical, 8)
        // Rounded rather than a capsule: the reason may take two lines.
        .glass(radius: 28)
        .frame(maxWidth: landscape ? 720 : CGFloat.infinity)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("confirm")
    }
}
