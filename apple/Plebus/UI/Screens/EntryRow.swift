import PlebusKit
import SwiftUI

/// A list row that sends a core button: bold title, optional date on the right, optional rich
/// detail below (map text with player dots), and a chevron like a navigation row.
struct EntryRow: View {
    let model: AppModel
    let button: CoreButton
    let title: Rich
    var date: String = ""
    var meta: Rich = []

    var body: some View {
        Button {
            model.send(button.action)
        } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        RichTextView(rich: title, size: 16)
                            .fontWeight(.semibold)
                        Spacer(minLength: 0)
                        if !date.isEmpty {
                            Text(date)
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                                .multilineTextAlignment(.trailing)
                        }
                    }
                    if !meta.isEmpty {
                        RichTextView(rich: meta, size: 13, color: .plebusMuted)
                            .multilineTextAlignment(.leading)
                    }
                }
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!button.enabled)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier(button.id)
    }
}
