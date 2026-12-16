import PlebusKit
import SwiftUI

/// One building of the open category (`.card-btn`, phone size): picture, name, cost (missing
/// amounts in bad tone from the core), yield, needs or 🔒 lock, built/allowed count. Locked and
/// unaffordable cards are dimmed; a tap always goes to the core (it explains a lock).
struct BuildCardButton: View {
    let model: AppModel
    let card: BuildCard
    let iconSize: CGFloat

    var body: some View {
        Button {
            model.send(card.action)
        } label: {
            VStack(spacing: 2) {
                BuildingIconImage(building: card.icon.building, level: card.icon.level, size: iconSize)
                Text(card.name)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(Color.plebusText)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                RichTextView(rich: card.cost, size: 10, color: .plebusMuted)
                    .multilineTextAlignment(.center)
                if !card.yield.isEmpty {
                    RichTextView(rich: card.yield, size: 11)
                        .multilineTextAlignment(.center)
                        .padding(.top, 1)
                }
                if !card.needs.isEmpty {
                    RichTextView(rich: card.needs, size: 11, color: card.locked ? Color(hex: 0xfcd34d) : .plebusAccent)
                        .multilineTextAlignment(.center)
                        .padding(.top, 1)
                }
            }
            .padding(.horizontal, 3)
            .padding(.top, 4)
            .padding(.bottom, 6)
            // Fill the grid row, so the cards of one row are equally tall (CSS grid stretch).
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .overlay(alignment: .topTrailing) {
                if !card.cap.isEmpty {
                    Text(card.cap)
                        .font(.system(size: 11))
                        .monospacedDigit()
                        .foregroundStyle(Color.plebusMuted)
                        .padding(.top, 6)
                        .padding(.trailing, 9)
                }
            }
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(card.active ? Color.plebusAccent.opacity(0.3) : Color.white.opacity(0.06)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(card.locked || card.poor ? 0.55 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(card.name))
        .accessibilityValue(Text([card.cost.plainText(), card.needs.plainText(), card.cap].filter { !$0.isEmpty }.joined(separator: ", ")))
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier(card.action.actionId)
    }
}
