import PlebusKit
import SwiftUI

/// The market of the harbor / caravan post (browser `#market`, market.ts `renderMarket`) as a
/// native list: trader status and route switch, one section per good (stock, trader's offer,
/// buy / sell buttons, auto-sell rule), trade log. Haptics for trades come from the core.
struct MarketSheet: View {
    let model: AppModel
    let market: MarketView

    var body: some View {
        NavigationStack {
            List {
                Section {
                    RichTextView(rich: market.status, color: .plebusMuted)
                    if !market.routes.isEmpty {
                        GlassGroup(spacing: 6) {
                            HStack(spacing: 6) {
                                ForEach(market.routes) { route in
                                    SmallCoreButton(model: model, button: route, prominent: route.tone == .primary)
                                }
                            }
                        }
                    }
                }

                ForEach(market.goods) { good in
                    MarketGoodSection(model: model, good: good, labels: market.labels)
                }

                // index.html #village-market: after the goods, before the log (#24).
                if let village = market.village {
                    VillageMarketSection(model: model, village: village)
                }

                Section {
                    if let totals = market.totals {
                        RichTextView(rich: totals, size: 13, color: .plebusMuted)
                    }
                    if market.log.isEmpty {
                        Text(verbatim: market.logEmpty)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(Array(market.log.enumerated()), id: \.offset) { _, line in
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                VStack(alignment: .leading, spacing: 1) {
                                    RichTextView(rich: line.text, size: 14)
                                    Text(verbatim: line.ago)
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer(minLength: 4)
                                RichTextView(rich: line.money, size: 14, color: RichText.toneColor(line.tone, default: .plebusText))
                                    .fontWeight(.semibold)
                                    .fixedSize()
                            }
                        }
                    }
                } header: {
                    Text(verbatim: market.logTitle)
                } footer: {
                    Text(verbatim: market.hint)
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .accessibilityIdentifier("market")
            .navigationTitle(market.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SheetCloseButton(model: model, button: market.close)
                }
            }
            .keyboardDoneBar()
        }
        .presentationDetents([.medium, .large])
    }
}

/// One good: header with icon, name and stock; the trader's offer, buy and sell rows with small
/// glass buttons; the auto-sell rule (toggle, keep, max, order, ↑).
private struct MarketGoodSection: View {
    let model: AppModel
    let good: MarketGood
    let labels: MarketView.Labels

    var body: some View {
        Section {
            if let later = good.later {
                Text(verbatim: later)
                    .foregroundStyle(.secondary)
            } else if good.open {
                LabeledContent {
                    Text(verbatim: good.offer)
                        .monospacedDigit()
                } label: {
                    // The browser's tooltip text on the offer.
                    Text(verbatim: labels.offer)
                }
                tradeRow(price: good.buyPrice, buttons: good.buy)
                tradeRow(price: good.sellPrice, buttons: good.sell)
                if let auto = good.auto {
                    autoSell(auto)
                }
            }
        } header: {
            HStack(spacing: 8) {
                RichText.text([.good(good.resource)], size: 17, now: 0)
                Text(verbatim: good.name)
                Spacer()
                Text(verbatim: good.have)
                    .monospacedDigit()
                    .accessibilityLabel(Text(verbatim: labels.have + " " + good.have))
            }
            .opacity(good.open ? 1 : 0.6)
        }
    }

    private func tradeRow(price: Rich, buttons: [CoreButton]) -> some View {
        HStack(spacing: 6) {
            RichTextView(rich: price, size: 15)
            Spacer(minLength: 4)
            ForEach(buttons) { button in
                SmallCoreButton(model: model, button: button)
            }
        }
    }

    @ViewBuilder
    private func autoSell(_ auto: MarketGood.Auto) -> some View {
        Toggle(isOn: Binding(get: { auto.enabled }, set: { _ in model.send(auto.toggle.action) })) {
            Text(verbatim: auto.toggle.label.plainText())
        }
        .disabled(!auto.toggle.enabled)
        .accessibilityIdentifier(auto.toggle.id)

        if auto.enabled {
            // Labels and placeholder are the browser's static HTML (market.ts), from the core.
            LabeledContent {
                CommitNumberField(model: model, field: "autoSellKeep", key: good.resource, value: auto.keep)
            } label: {
                Text(verbatim: labels.keep)
            }
            LabeledContent {
                CommitNumberField(model: model, field: "autoSellMax", key: good.resource, value: auto.max, placeholder: labels.all)
            } label: {
                Text(verbatim: labels.max)
            }
            HStack {
                Text(verbatim: auto.order)
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                Spacer()
                if let up = auto.up {
                    SmallCoreButton(model: model, button: up)
                }
            }
        }
        if let note = auto.note {
            Text(verbatim: note)
                .font(.caption)
                .foregroundStyle(Color(hex: 0xfcd34d))
        }
    }
}

/// The NPC village's trader (village-market.ts `renderVillageMarket`, #24): where the trader is,
/// reputation with its bar and the master builder, then one row per good it needs or sells.
private struct VillageMarketSection: View {
    let model: AppModel
    let village: VillageMarketView

    var body: some View {
        Section {
            RichTextView(rich: village.status, color: .plebusMuted)
            VStack(alignment: .leading, spacing: 6) {
                RichTextView(rich: village.reputation, size: 14)
                ProgressView(value: village.reputationFraction)
                    .tint(.plebusReputation)
            }
            ForEach(village.goods) { good in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        RichText.text([.good(good.resource)], size: 17, now: 0)
                        Text(verbatim: good.name)
                        Spacer()
                        Text(verbatim: good.have)
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                    HStack(spacing: 6) {
                        RichTextView(rich: good.price, size: 15)
                        Text(verbatim: good.note)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Spacer(minLength: 4)
                        ForEach(good.buttons) { button in
                            SmallCoreButton(model: model, button: button)
                        }
                    }
                }
            }
        } header: {
            Text(verbatim: village.title)
        }
        .accessibilityIdentifier("village-market")
    }
}
