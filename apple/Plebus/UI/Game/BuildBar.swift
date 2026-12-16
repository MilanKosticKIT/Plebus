import PlebusKit
import SwiftUI

/// The browser's `#buildbar` as a glass bar: six category tabs (the open or placing one tinted)
/// and the fold button on the right. Folded, the bar is only a round glass hammer button in the
/// right corner. Portrait: across the screen; landscape: centred, at most 720 pt wide.
struct BuildBar: View {
    let model: AppModel
    let bar: BuildBarView
    let landscape: Bool

    var body: some View {
        if bar.open {
            HStack(spacing: 2) {
                ForEach(bar.tabs) { tab in
                    tabButton(tab)
                }
                toggleButton
            }
            // Equal tab heights: the row takes its natural height, the tabs stretch to it.
            .fixedSize(horizontal: false, vertical: true)
            .padding(4)
            .glass(radius: 22)
            .frame(maxWidth: landscape ? 720 : CGFloat.infinity)
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("buildbar")
        } else {
            HStack {
                Spacer(minLength: 0)
                toggleButton
            }
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("buildbar")
        }
    }

    private func tabButton(_ tab: BuildTab) -> some View {
        Button {
            model.send(tab.action)
        } label: {
            VStack(spacing: 2) {
                BuildingIconImage(building: tab.icon.building, level: tab.icon.level, size: landscape ? 40 : 32)
                Text(tab.name)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(Color.plebusText)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
            }
            .padding(.horizontal, 2)
            .padding(.top, 4)
            .padding(.bottom, 6)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(tabFill(tab)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(tab.name))
        .accessibilityAddTraits(tab.open || tab.active ? .isSelected : [])
        .accessibilityIdentifier(tab.action.actionId)
    }

    private func tabFill(_ tab: BuildTab) -> Color {
        if tab.active { return Color.plebusAccent.opacity(0.3) }
        return tab.open ? Color.white.opacity(0.14) : Color.clear
    }

    @ViewBuilder
    private var toggleButton: some View {
        if bar.open {
            Button {
                model.send(bar.toggle.action)
            } label: {
                // ART-FALLBACK: SF Symbol chevron for the browser's drawn fold icon.
                Image(systemName: "chevron.down")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Color.plebusMuted)
                    .frame(width: 34)
                    .frame(maxHeight: .infinity)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(bar.toggle.label.plainText()))
            .accessibilityIdentifier(bar.toggle.id)
        } else {
            Button {
                model.send(bar.toggle.action)
            } label: {
                // ART-FALLBACK: SF Symbol hammer for the browser's drawn build icon.
                Image(systemName: "hammer.fill")
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(Color.plebusText)
                    .frame(width: 52, height: 52)
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .glassCircle(interactive: true)
            .accessibilityLabel(Text(bar.toggle.label.plainText()))
            .accessibilityIdentifier(bar.toggle.id)
        }
    }
}
