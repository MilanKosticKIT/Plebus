import PlebusKit
import SwiftUI

/// The ✕ in a sheet's toolbar: sends the core's close button (`Button(role: .close)` is
/// iOS 26 only). Use inside `ToolbarItem(placement: .topBarTrailing)`.
struct SheetCloseButton: View {
    let model: AppModel
    let button: CoreButton

    var body: some View {
        Button {
            model.send(button.action)
        } label: {
            Image(systemName: "xmark")
        }
        .accessibilityLabel(Text(button.label.plainText()))
        .accessibilityIdentifier(button.id)
    }
}

/// A small native glass button of the core (market +1 / −10, ↑, routes), unlike
/// `CoreButtonView`, which is always large.
struct SmallCoreButton: View {
    let model: AppModel
    let button: CoreButton
    var prominent = false

    var body: some View {
        Button {
            model.send(button.action)
        } label: {
            RichTextView(rich: button.label, size: 14)
                .opacity(button.enabled ? 1 : 0.5)
        }
        .glassButtonStyle(prominent: prominent)
        .controlSize(.small)
        .disabled(!button.enabled)
        .accessibilityLabel(Text(button.label.plainText()))
        .accessibilityIdentifier(button.id)
    }
}
