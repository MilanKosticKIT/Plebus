import PlebusKit
import SwiftUI

/// The news center (browser `#news`, news.ts `renderNews` / `renderQuests`, #22, #25): the
/// village's quests with Accept / No / Deliver, then the messages newest first with "Show",
/// and switches for the kinds that can be turned off. The core marks them read while open.
struct NewsSheet: View {
    let model: AppModel
    let news: NewsView

    var body: some View {
        NavigationStack {
            List {
                if !news.quests.isEmpty {
                    Section {
                        ForEach(news.quests) { quest in
                            questRow(quest)
                        }
                    }
                }

                Section {
                    if let empty = news.empty {
                        Text(verbatim: empty)
                            .foregroundStyle(.secondary)
                    }
                    ForEach(news.items) { item in
                        itemRow(item)
                    }
                }

                Section {
                    ForEach(news.kinds) { kind in
                        Toggle(isOn: Binding(get: { kind.on }, set: { _ in model.send(kind.action) })) {
                            RichTextView(rich: kind.label)
                        }
                        .accessibilityIdentifier("news.mute:\(kind.kind)")
                    }
                } footer: {
                    Text(verbatim: news.hint)
                }
            }
            .accessibilityIdentifier("news")
            .navigationTitle(news.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SheetCloseButton(model: model, button: news.close)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func questRow(_ quest: QuestCard) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                // ART-FALLBACK: the emoji of client/src/ui-icons.ts until the painted atlas exists.
                Text(verbatim: quest.icon)
                RichTextView(rich: quest.text)
                    .fontWeight(.semibold)
            }
            RichTextView(rich: quest.small, size: 13, color: .plebusMuted)
            if let progress = quest.progress {
                ProgressView(value: progress)
                    .tint(.plebusGood)
            }
            HStack(spacing: 6) {
                ForEach(quest.buttons) { button in
                    SmallCoreButton(model: model, button: button, prominent: button.tone == .primaryAction)
                }
            }
        }
        .padding(.vertical, 2)
    }

    private func itemRow(_ item: NewsEntry) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            // ART-FALLBACK: the emoji of client/src/ui-icons.ts until the painted atlas exists.
            Text(verbatim: item.icon)
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: item.text)
                    .fontWeight(item.unread ? .semibold : .regular)
                    .foregroundStyle(Color.plebusText)
                Text(verbatim: item.small)
                    .font(.caption)
                    .foregroundStyle(Color.plebusMuted)
            }
            Spacer(minLength: 4)
            if let show = item.show {
                SmallCoreButton(model: model, button: show)
            }
        }
        .listRowBackground(item.unread ? Color.plebusAccent.opacity(0.12) : nil)
    }
}
