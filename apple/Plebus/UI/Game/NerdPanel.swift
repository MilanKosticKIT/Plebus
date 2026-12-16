import PlebusKit
import SwiftUI

/// Nerd mode (browser `.nerd`, nerd.ts): a small glass panel under the top bar with the core's
/// sections (client, game, economy table, cell under the finger, …). Sections fold away on a
/// tap; the panel scrolls. The game screen places it and limits its height (phone: ~42 %).
struct NerdPanel: View {
    let model: AppModel
    let nerd: NerdView

    @State private var folded: Set<String> = []

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(verbatim: nerd.title)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Color.plebusText)
                    .padding(.bottom, 4)
                ForEach(Array(nerd.sections.enumerated()), id: \.offset) { _, section in
                    sectionView(section)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .font(.system(size: 11).monospacedDigit())
        .glass()
        .accessibilityIdentifier("nerd")
    }

    @ViewBuilder
    private func sectionView(_ section: NerdView.Section) -> some View {
        let open = !folded.contains(section.title)
        Button {
            if open { folded.insert(section.title) } else { folded.remove(section.title) }
        } label: {
            HStack(spacing: 4) {
                Image(systemName: open ? "chevron.down" : "chevron.right")
                    .font(.system(size: 8, weight: .bold))
                Text(verbatim: section.title.uppercased())
                    .font(.system(size: 10.5))
                    .kerning(0.6)
            }
            .foregroundStyle(Color.plebusAccent)
            .padding(.top, 8)
            .padding(.bottom, 2)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)

        if open {
            if !section.rows.isEmpty {
                Grid(alignment: .topLeading, horizontalSpacing: 4, verticalSpacing: 0) {
                    ForEach(Array(section.rows.enumerated()), id: \.offset) { _, row in
                        GridRow {
                            Text(verbatim: row.label)
                                .foregroundStyle(toneColor(row.tone, default: .plebusMuted))
                                .lineLimit(1)
                                .fixedSize()
                            Text(verbatim: row.value)
                                .foregroundStyle(toneColor(row.tone, default: .plebusText))
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
            }
            if let table = section.table {
                tableView(table)
            }
            if let notes = section.notes {
                ForEach(Array(notes.enumerated()), id: \.offset) { _, note in
                    Text(verbatim: note)
                        .foregroundStyle(Color.plebusText)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 3)
                }
            }
        }
    }

    /// The economy table: first column left, numbers right (`.nerd-flows`).
    private func tableView(_ table: NerdView.Table) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .trailing, horizontalSpacing: 6, verticalSpacing: 0) {
                GridRow {
                    ForEach(Array(table.head.enumerated()), id: \.offset) { index, head in
                        Text(verbatim: head)
                            .font(.system(size: 10))
                            .foregroundStyle(Color.plebusMuted)
                            .gridColumnAlignment(index == 0 ? .leading : .trailing)
                    }
                }
                ForEach(Array(table.rows.enumerated()), id: \.offset) { _, line in
                    GridRow {
                        ForEach(Array(line.cells.enumerated()), id: \.offset) { _, cell in
                            Text(verbatim: cell)
                                .lineLimit(1)
                                .foregroundStyle(toneColor(line.tone, default: .plebusText))
                        }
                    }
                }
            }
        }
    }

    private func toneColor(_ tone: NerdTone?, default base: Color) -> Color {
        switch tone {
        case .bad: return .plebusBad
        case .warn: return Color(hex: 0xfbbf24)
        case .unknown, nil: return base
        }
    }
}
