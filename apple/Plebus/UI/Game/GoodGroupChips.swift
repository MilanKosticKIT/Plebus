import PlebusKit
import SwiftUI

/// A group of goods in the top bar (#32). Collapsible (portrait, the browser's phone layout): a
/// head chip that opens and closes the group via the core; otherwise all chips side by side.
struct GoodGroupChips: View {
    let model: AppModel
    let group: GoodGroup
    let collapsible: Bool

    var body: some View {
        HStack(spacing: 4) {
            if collapsible {
                Button {
                    model.send(group.toggle.action)
                } label: {
                    ChipLabel(chip: group.head, highlighted: group.open)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(group.head.title))
                .accessibilityValue(Text(group.open ? "open" : "closed"))
                .accessibilityIdentifier(group.toggle.id)
            }
            if !collapsible || group.open {
                ForEach(Array(group.chips.enumerated()), id: \.offset) { _, chip in
                    ChipLabel(chip: chip)
                }
            }
        }
    }
}
