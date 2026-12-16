import PlebusKit
import SwiftUI

/// A core "Back" / "Main menu" button as the native back item of a toolbar.
struct BackToolbarButton: View {
    let model: AppModel
    let button: CoreButton

    var body: some View {
        Button {
            model.send(button.action)
        } label: {
            Label(button.label.plainText(), systemImage: "chevron.backward")
        }
        .disabled(!button.enabled)
        .accessibilityLabel(Text(button.label.plainText()))
        .accessibilityIdentifier(button.id)
    }
}
