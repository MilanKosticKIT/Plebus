import PlebusKit
import SwiftUI

/// The library's research book (browser `#research`, library.ts `renderResearch`) as a native
/// list: stock and library level with the upgrade, tiers, one section per tech group. Tapping a
/// tech sends its action (the core selects it) and pushes the detail of the selected tech.
struct ResearchBook: View {
    let model: AppModel
    let book: ResearchView

    @State private var showDetail = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    stock
                    head
                    if let next = book.head.next {
                        nextView(next)
                    }
                }

                Section {
                    tiers
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Color.clear)
                }

                ForEach(Array(book.groups.enumerated()), id: \.offset) { _, group in
                    Section(group.title) {
                        ForEach(group.techs) { tech in
                            techRow(tech)
                        }
                    }
                }
            }
            .accessibilityIdentifier("research")
            .navigationTitle(book.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SheetCloseButton(model: model, button: book.close)
                }
            }
            .navigationDestination(isPresented: $showDetail) {
                ResearchDetailList(model: model, detail: book.detail, close: book.close)
            }
        }
        .presentationDetents([.medium, .large])
    }

    private var stock: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(Array(book.stock.enumerated()), id: \.offset) { _, chip in
                    Text("\(RichText.text([chip.icon], size: 14, now: 0))\(Text(verbatim: " " + chip.amount))")
                        .font(.subheadline.weight(.semibold).monospacedDigit())
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .glassCapsule()
                        .accessibilityLabel(Text(verbatim: chip.title))
                }
            }
            .padding(.vertical, 2)
        }
    }

    private var head: some View {
        HStack(spacing: 12) {
            BuildingIconImage(building: book.head.icon?.building ?? "library", level: book.head.icon?.level ?? 1, size: 52)
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: book.head.title)
                    .font(.headline)
                Text(verbatim: book.head.text)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder
    private func nextView(_ next: ResearchView.Next) -> some View {
        switch next {
        case .highest(let title):
            Text(verbatim: title)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
        case .upgrade(let title, let cost, let text, let missing, let upgrade):
            VStack(alignment: .leading, spacing: 6) {
                Text(verbatim: title)
                    .font(.subheadline.weight(.semibold))
                RichTextView(rich: cost, size: 14)
                Text(verbatim: text)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                if let missing {
                    Text(verbatim: missing)
                        .font(.caption)
                        .foregroundStyle(Color.plebusBad)
                }
                CoreButtonView(button: upgrade, model: model, fill: true)
            }
        }
    }

    /// The library levels as glass cards in a row; the current one is tinted.
    private var tiers: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Array(book.tiers.enumerated()), id: \.offset) { _, tier in
                    HStack(spacing: 8) {
                        BuildingIconImage(building: tier.icon.building, level: tier.icon.level, size: 36)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(verbatim: tier.label)
                                .font(.footnote.weight(.bold))
                            ForEach(Array(tier.lines.enumerated()), id: \.offset) { _, line in
                                Text(verbatim: line)
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                    .padding(8)
                    .glass(radius: 12, tint: tier.state == .current ? Color.plebusAccent : nil)
                    .opacity(tier.state == .later ? 0.6 : 1)
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(tier.state == .current ? .isSelected : [])
                }
            }
            .padding(.horizontal, 4)
            .padding(.vertical, 4)
        }
    }

    private func techRow(_ tech: TechCard) -> some View {
        Button {
            model.send(tech.action)
            showDetail = true
        } label: {
            HStack(spacing: 12) {
                BuildingIconImage(building: tech.icon.building, level: tech.icon.level, size: 36)
                    .saturation(tech.state == .locked ? 0.2 : 1)
                    .opacity(tech.state == .locked ? 0.7 : 1)
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: tech.name)
                        .foregroundStyle(Color.primary)
                    Text(verbatim: tech.stateText)
                        .font(.caption)
                        .foregroundStyle(tech.state == .done ? Color.plebusGood : Color.secondary)
                }
                Spacer(minLength: 4)
                stateAccessory(tech.state)
            }
            .contentShape(Rectangle())
        }
        .listRowBackground(tech.selected ? Color.plebusAccent.opacity(0.15) : nil)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: tech.name + ", " + tech.stateText))
        .accessibilityAddTraits(tech.selected ? [.isButton, .isSelected] : [.isButton])
        .accessibilityIdentifier(tech.action.actionId)
    }

    @ViewBuilder
    private func stateAccessory(_ state: TechCard.State) -> some View {
        switch state {
        case .done:
            Image(systemName: "checkmark.circle.fill")
                .foregroundStyle(Color.plebusGood)
        case .locked:
            Image(systemName: "lock.fill")
                .foregroundStyle(.secondary)
        case .open, .unknown:
            Image(systemName: "chevron.right")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.tertiary)
        }
    }
}

/// The selected tech (library.ts `detailHtml`): icon, title, text, facts, requirements, cost
/// with the missing note, Research button. Reads the live view model, so it updates after
/// researching.
private struct ResearchDetailList: View {
    let model: AppModel
    let detail: ResearchView.Detail
    let close: CoreButton

    var body: some View {
        List {
            Section {
                HStack(alignment: .top, spacing: 12) {
                    BuildingIconImage(building: detail.icon.building, level: detail.icon.level, size: 64)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(verbatim: detail.title)
                            .font(.title3.weight(.semibold))
                        Text(verbatim: detail.text)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
            } header: {
                Text(verbatim: detail.kicker)
            }

            if !detail.facts.isEmpty {
                Section {
                    ForEach(Array(detail.facts.enumerated()), id: \.offset) { _, fact in
                        LabeledContent {
                            RichTextView(rich: fact.value, size: 15)
                        } label: {
                            Text(verbatim: fact.label)
                        }
                    }
                }
            }

            Section {
                RichTextView(rich: detail.requires, size: 14, color: .plebusMuted)
            }

            Section {
                RichTextView(rich: detail.cost, size: 16)
                    .fontWeight(.semibold)
                if let note = detail.note {
                    Text(verbatim: note.text)
                        .font(.subheadline)
                        .foregroundStyle(RichText.toneColor(note.tone, default: .secondary))
                }
            }

            // Its own section: as the clear last row of the cost card it took the card's round
            // lower corners and left the card square right above the round button (#30).
            Section {
                CoreButtonView(button: detail.research, model: model, fill: true)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
            }
        }
        .navigationTitle(detail.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                SheetCloseButton(model: model, button: close)
            }
        }
    }
}
