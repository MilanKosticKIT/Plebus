import PlebusKit
import SwiftUI

/// A good in the top bar as a glass capsule: icon, bold amount, muted cap; tinted red when the
/// storage is full, accent when it is an open group's head. Read by VoiceOver as its title
/// ("Wood 12 of 60").
struct ChipLabel: View {
    let chip: Chip
    var highlighted = false

    var body: some View {
        HStack(spacing: 4) {
            RichTextView(rich: [chip.icon], size: 13)
            Text(chip.amount)
                .font(.system(size: 13, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(Color.plebusText)
            if let cap = chip.cap {
                Text(cap)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(Color.plebusMuted)
            }
        }
        .lineLimit(1)
        .fixedSize()
        .padding(.horizontal, 9)
        .padding(.vertical, 5)
        .glassCapsule(tint: chip.full ? Color.plebusBad : (highlighted ? Color.plebusAccent : nil))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(chip.title))
    }
}
