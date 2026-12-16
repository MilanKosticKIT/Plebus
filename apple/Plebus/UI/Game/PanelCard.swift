import PlebusKit
import SwiftUI

/// The browser's building panel (`#panel`). Portrait (phone rules): a sheet above the build bar,
/// actions in two columns. Landscape: a card on the right under the top bar, actions in one
/// column. Scrolls when taller than `maxHeight`; a swipe down on its header closes it (`cancel`).
/// Disabled actions stay in place, like in the browser.
struct PanelCard: View {
    let model: AppModel
    let panel: PanelView
    let landscape: Bool
    let maxHeight: CGFloat

    var body: some View {
        FitOrScroll {
            content
        }
        .frame(maxHeight: maxHeight)
        .glass(radius: 24)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("panel")
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center, spacing: 8) {
                Text(panel.title)
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(Color.plebusText)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                helpButton
            }
            .padding(.bottom, 2)
            .contentShape(Rectangle())
            // Swipe down on the header closes the panel (on the rows it would fight the scrolling).
            .gesture(
                DragGesture(minimumDistance: 24)
                    .onEnded { value in
                        if value.translation.height > 60 && abs(value.translation.width) < value.translation.height {
                            model.cancel()
                        }
                    }
            )
            HStack(spacing: 6) {
                Circle()
                    .fill(Color(css: panel.owner.color))
                    .frame(width: 10, height: 10)
                // " (you)" is the browser's suffix (renderPanel); the core gives only the flag.
                Text(panel.owner.name + (panel.owner.you ? " (you)" : ""))
                    .font(.system(size: 12))
                    .foregroundStyle(Color.plebusMuted)
            }
            .padding(.bottom, 10)
            if !panel.rows.isEmpty {
                Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 4) {
                    ForEach(Array(panel.rows.enumerated()), id: \.offset) { _, row in
                        GridRow(alignment: .firstTextBaseline) {
                            Text(row.label)
                                .font(.system(size: 14))
                                .foregroundStyle(Color.plebusMuted)
                            RichTextView(rich: row.value, size: 14)
                                .monospacedDigit()
                                .multilineTextAlignment(.trailing)
                                .frame(maxWidth: .infinity, alignment: .trailing)
                        }
                    }
                }
                .padding(.bottom, 12)
            }
            if !panel.actions.isEmpty {
                LazyVGrid(columns: columns, spacing: 6) {
                    ForEach(panel.actions) { action in
                        CoreButtonView(button: action, model: model, size: 14, fill: true)
                    }
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var columns: [GridItem] {
        if landscape {
            return [GridItem(.flexible())]
        }
        return [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)]
    }

    /// The `?` circle: the building's encyclopedia page.
    private var helpButton: some View {
        Button {
            model.send(panel.help.action)
        } label: {
            Image(systemName: "questionmark")
                .font(.system(size: 13, weight: .bold))
        }
        .glassButtonStyle()
        .buttonBorderShape(.circle)
        .controlSize(.small)
        .accessibilityLabel(Text(panel.help.label.plainText()))
        .accessibilityIdentifier(panel.help.id)
    }
}
