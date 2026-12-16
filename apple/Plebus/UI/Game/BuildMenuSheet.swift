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
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 8, alignment: .top)], spacing: 8) {
                ForEach(menu.cards) { card in
                    BuildCardButton(model: model, card: card, iconSize: landscape ? 30 : 36)
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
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
