import PlebusKit
import SwiftUI

/// Statistics (browser `#stats`, ui.ts `renderStats`) as a native list: player chips,
/// residents and status, stock / made / used / net per good, buildings, own reserves.
struct StatsSheet: View {
    let model: AppModel
    let stats: StatsView

    var body: some View {
        NavigationStack {
            List {
                Section {
                    players
                    statusLine
                }

                Section {
                    table
                } footer: {
                    Text(verbatim: stats.hint)
                }

                Section(stats.buildingsTitle) {
                    if stats.buildings.isEmpty {
                        Text(verbatim: stats.buildingsEmpty)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(Array(stats.buildings.enumerated()), id: \.offset) { _, building in
                            LabeledContent {
                                Text(verbatim: building.level)
                            } label: {
                                Label {
                                    Text(verbatim: building.count).bold() + Text(verbatim: " " + building.name)
                                } icon: {
                                    BuildingIconImage(building: building.type, level: 1, size: 28)
                                }
                            }
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel(Text(verbatim: building.title))
                        }
                    }
                }

                if let reserves = stats.reserves {
                    Section {
                        ForEach(reserves.goods, id: \.resource) { good in
                            LabeledContent {
                                CommitNumberField(model: model, field: "reserve", key: good.resource, value: good.value)
                            } label: {
                                Label {
                                    Text(verbatim: good.name)
                                } icon: {
                                    RichText.text([.good(good.resource)], size: 17, now: 0)
                                }
                            }
                        }
                    } header: {
                        Text(verbatim: reserves.title)
                    } footer: {
                        Text(verbatim: reserves.hint)
                    }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .accessibilityIdentifier("stats")
            .navigationTitle(stats.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SheetCloseButton(model: model, button: stats.close)
                }
            }
            .keyboardDoneBar()
        }
        .presentationDetents([.medium, .large])
    }

    /// One glass capsule per player; the shown one (tone `primary`) is tinted.
    private var players: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            GlassGroup(spacing: 6) {
                HStack(spacing: 6) {
                    ForEach(stats.players) { player in
                        let active = player.tone == .primary
                        Button {
                            model.send(player.action)
                        } label: {
                            RichTextView(rich: player.label, size: 14)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .glassCapsule(tint: active ? Color.plebusAccent : nil, interactive: true)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(Text(player.label.plainText()))
                        .accessibilityAddTraits(active ? .isSelected : [])
                        .accessibilityIdentifier(player.id)
                    }
                }
                .padding(.vertical, 2)
            }
        }
    }

    private var statusLine: some View {
        VStack(alignment: .leading, spacing: 6) {
            RichText.text([.people], size: 17, now: 0)
                + Text(verbatim: " ")
                + Text(verbatim: String(stats.residents)).bold()
                + Text(verbatim: " residents")
            ForEach(Array(stats.status.enumerated()), id: \.offset) { _, status in
                Text(verbatim: status.text)
                    .font(.subheadline)
                    .foregroundStyle(RichText.toneColor(status.tone, default: .primary))
            }
        }
    }

    private var table: some View {
        Grid(alignment: .trailing, horizontalSpacing: 8, verticalSpacing: 6) {
            GridRow {
                Text(verbatim: "")
                ForEach(Array(stats.columns.enumerated()), id: \.offset) { _, column in
                    Text(verbatim: column)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
            }
            Divider()
            ForEach(stats.rows) { row in
                GridRow {
                    HStack(spacing: 6) {
                        RichText.text([.good(row.resource)], size: 15, now: 0)
                        Text(verbatim: row.name)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .gridColumnAlignment(.leading)
                    Text(verbatim: row.stock)
                        .foregroundColor(row.full ? .plebusBad : nil)
                        + Text(verbatim: row.cap ?? "")
                        .font(.caption)
                        .foregroundColor(.secondary)
                    // The browser does not colour made and used, only net.
                    Text(verbatim: row.made)
                    Text(verbatim: row.used)
                    Text(verbatim: row.net)
                        .foregroundStyle(RichText.toneColor(row.netTone, default: .primary))
                }
                .font(.subheadline.monospacedDigit())
            }
        }
    }
}
