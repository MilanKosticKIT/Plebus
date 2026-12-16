import PlebusKit
import SwiftUI

/// The browser's `#newgame` configurator as a native form: map preview first (phone layout),
/// one segmented picker per setting, seed with a dice button, the hint; Back in the toolbar and
/// Start game as the prominent glass button pinned at the bottom (always visible).
struct NewGameScreen: View {
    let model: AppModel
    let newGame: NewGameView
    @State private var seed = ""
    @FocusState private var seedFocused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    MapPreviewImage(preview: newGame.preview, colors: newGame.colors, label: newGame.previewLabel)
                        .listRowInsets(EdgeInsets())
                } footer: {
                    Text(newGame.sizeText)
                        .frame(maxWidth: .infinity)
                }
                ForEach(newGame.groups) { group in
                    Section {
                        segmented(group)
                    } header: {
                        Text(group.label)
                    } footer: {
                        if let small = group.options.first(where: { $0.selected })?.small {
                            Text(small)
                        }
                    }
                }
                Section {
                    HStack(spacing: 10) {
                        TextField(newGame.seedLabel, text: $seed)
                            .keyboardType(.numberPad)
                            .focused($seedFocused)
                            .accessibilityLabel(Text(newGame.seedLabel))
                            .accessibilityIdentifier("field.seed")
                            .onChange(of: seed) {
                                if seed != newGame.seed { model.input(field: "seed", value: seed) }
                            }
                            .onChange(of: seedFocused) {
                                if !seedFocused { model.input(field: "seed", value: seed, commit: true) }
                            }
                            .onSubmit { model.input(field: "seed", value: seed, commit: true) }
                        Button {
                            model.send(newGame.randomSeed.action)
                        } label: {
                            // ART-FALLBACK: SF Symbol dice for the browser's drawn dice icon (#seed-random).
                            Image(systemName: "dice")
                        }
                        .buttonStyle(.borderless)
                        .disabled(!newGame.randomSeed.enabled)
                        .accessibilityLabel(Text(newGame.randomSeed.label.plainText()))
                        .accessibilityIdentifier(newGame.randomSeed.id)
                    }
                } header: {
                    Text(newGame.seedLabel)
                } footer: {
                    Text(newGame.hint)
                }
            }
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .background(Color.plebusBg)
            .navigationTitle(newGame.title)
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    BackToolbarButton(model: model, button: newGame.back)
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { seedFocused = false }
                }
            }
            .safeAreaInset(edge: .bottom) {
                CoreButtonView(button: newGame.start, model: model, fill: true)
                    .padding(.horizontal, 20)
                    .padding(.bottom, 8)
            }
        }
        .onAppear { seed = newGame.seed }
        .onChange(of: newGame.seed) {
            if seed != newGame.seed { seed = newGame.seed }
        }
    }

    /// A native segmented picker; choosing a segment sends that option's action to the core,
    /// the selection shown is always the core's.
    private func segmented(_ group: SegmentGroup) -> some View {
        let selection = Binding<Int>(
            get: { group.options.firstIndex(where: { $0.selected }) ?? 0 },
            set: { index in
                if index >= 0 && index < group.options.count { model.send(group.options[index].action) }
            })
        return Picker(group.label, selection: selection) {
            ForEach(Array(group.options.enumerated()), id: \.offset) { index, option in
                Text(option.label)
                    .accessibilityIdentifier(option.action.actionId)
                    .tag(index)
            }
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .accessibilityIdentifier("newgame.\(group.key)")
    }
}
