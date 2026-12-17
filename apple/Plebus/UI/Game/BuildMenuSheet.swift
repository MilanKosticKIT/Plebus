import PlebusKit
import SwiftUI

/// The browser's `#buildmenu` in the phone layout: a glass card above the build bar with the title,
/// the info text (above the cards, so the cards stay under the finger) and a grid of cards.
/// It scrolls when taller than `maxHeight`.
struct BuildMenuSheet: View {
    let model: AppModel
    let menu: BuildMenuView
    let landscape: Bool
    let maxHeight: CGFloat
    /// Width of the card area, for the number of columns.
    @State private var gridWidth: CGFloat = 0

    var body: some View {
        FitOrScroll(maxHeight: maxHeight) {
            content
        }
        .glass(radius: 24)
        .frame(maxWidth: landscape ? 720 : CGFloat.infinity)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("buildmenu")
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(menu.title.uppercased())
                .font(.system(size: 12))
                .kerning(1)
                .foregroundStyle(Color.plebusMuted)
                .accessibilityAddTraits(.isHeader)
            info
            cardGrid
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // A plain Grid, not a LazyVGrid: a lazy grid does not lay out rows off screen, so FitOrScroll
    // measured it too short and cut off the last row (#29). Columns as `.adaptive(minimum: 104)`.
    private var cardGrid: some View {
        let spacing: CGFloat = 8
        let columns = max(1, Int((gridWidth + spacing) / (104 + spacing)))
        let rows = stride(from: 0, to: menu.cards.count, by: columns).map { Array(menu.cards[$0..<min($0 + columns, menu.cards.count)]) }
        return Grid(alignment: .top, horizontalSpacing: spacing, verticalSpacing: spacing) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                GridRow {
                    ForEach(row) { card in
                        BuildCardButton(model: model, card: card, iconSize: landscape ? 30 : 36)
                    }
                    // Empty cells keep the last row's cards as wide as the others.
                    ForEach(row.count..<columns, id: \.self) { _ in
                        Color.clear.frame(maxWidth: .infinity, maxHeight: 0)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { gridWidth = $0 }
    }

    private var info: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let title = menu.info.title {
                Text(title)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(Color.plebusText)
            }
            if !menu.info.chain.isEmpty {
                RichTextView(rich: menu.info.chain, size: 20)
            }
            ForEach(Array(menu.info.text.enumerated()), id: \.offset) { _, paragraph in
                RichTextView(rich: paragraph, size: 13, color: .plebusMuted)
            }
        }
    }
}
