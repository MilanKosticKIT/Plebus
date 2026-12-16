import PlebusKit
import SwiftUI

/// The browser's `#placing` as a glass capsule: what the next tap builds, its cost, and ✕ to
/// stop. Sits above the build bar like in the browser (hidden while the confirm bar is shown).
struct PlacingPillBar: View {
    let model: AppModel
    let pill: PlacingPill

    var body: some View {
        HStack(spacing: 10) {
            HStack(spacing: 8) {
                BuildingIconImage(building: pill.type, level: 1, size: 28)
                RichTextView(rich: pill.what, size: 14)
                    .lineLimit(1)
                RichTextView(rich: pill.cost, size: 12, color: .plebusMuted)
                    .lineLimit(1)
            }
            Button {
                model.send(pill.stop.action)
            } label: {
                // ART-FALLBACK: SF Symbol xmark for the browser's drawn ✕.
                Image(systemName: "xmark")
                    .font(.system(size: 14, weight: .bold))
            }
            .glassButtonStyle()
            .buttonBorderShape(.circle)
            .accessibilityLabel(Text(pill.stop.label.plainText()))
            .accessibilityIdentifier(pill.stop.id)
        }
        .padding(.leading, 14)
        .padding(.trailing, 6)
        .padding(.vertical, 6)
        .glassCapsule()
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("placing")
    }
}
