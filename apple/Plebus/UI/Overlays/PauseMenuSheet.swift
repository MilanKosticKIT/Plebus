import PlebusKit
import SwiftUI

/// The pause menu (browser `#menu`) as a native form: save, touch controls, encyclopedia,
/// nerd mode, load / main menu with the hint, end game (after an alert), version.
struct PauseMenuSheet: View {
    let model: AppModel
    let menu: PauseMenuView

    @State private var saveName = ""
    @State private var confirmEnd = false
    @FocusState private var nameFocused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section(menu.saveTitle) {
                    HStack(spacing: 8) {
                        TextField("", text: $saveName)
                            .focused($nameFocused)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .submitLabel(.done)
                            .accessibilityIdentifier("field.saveName")
                            .onChange(of: saveName) { _, newValue in
                                if newValue.count > menu.saveMax {
                                    saveName = String(newValue.prefix(menu.saveMax))
                                } else {
                                    model.input(field: "saveName", value: newValue)
                                }
                            }
                            .onSubmit {
                                model.input(field: "saveName", value: saveName, commit: true)
                                model.send(menu.save.action)
                            }
                        SmallCoreButton(model: model, button: menu.save, prominent: true)
                    }
                }

                Section(menu.controlsTitle) {
                    ForEach(Array(menu.controls.enumerated()), id: \.offset) { _, control in
                        // Two lines instead of LabeledContent: the texts are too long for one.
                        VStack(alignment: .leading, spacing: 2) {
                            Text(verbatim: control.term)
                                .font(.subheadline.weight(.semibold))
                            Text(verbatim: control.text)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }

                Section {
                    menuButton(menu.encyclopedia, systemImage: "book")
                    menuButton(menu.nerd, systemImage: "gauge.with.dots.needle.33percent")
                    // ART-FALLBACK: SF Symbols speaker (art/areas/apple-app.md); text from the core (#37).
                    menuButton(menu.sound, systemImage: model.view?.sound == true ? "speaker.wave.2" : "speaker.slash")
                }

                // App only: the map's frame rate (120 Hz uses the most battery).
                Section {
                    CoreSegmentedPicker(model: model, group: menu.fps, idPrefix: "menu")
                } header: {
                    Text(verbatim: menu.fps.label)
                } footer: {
                    if let small = menu.fps.options.first(where: { $0.selected })?.small {
                        Text(verbatim: small)
                    }
                }

                // Nerd mode only: the map renderer, 2D or the RealityKit prototype (#99).
                if let renderer = menu.renderer {
                    Section {
                        CoreSegmentedPicker(model: model, group: renderer, idPrefix: "menu")
                    } header: {
                        Text(verbatim: renderer.label)
                    } footer: {
                        if let small = renderer.options.first(where: { $0.selected })?.small {
                            Text(verbatim: small)
                        }
                    }
                }

                Section {
                    menuButton(menu.loadGame, systemImage: "tray.and.arrow.up")
                    menuButton(menu.mainMenu, systemImage: "house")
                } footer: {
                    Text(verbatim: menu.hint)
                }

                Section {
                    // Not sent directly: the browser asks with confirm() first.
                    Button(role: .destructive) {
                        confirmEnd = true
                    } label: {
                        Label {
                            Text(verbatim: menu.endGame.label.plainText())
                        } icon: {
                            Image(systemName: "stop.circle")
                        }
                    }
                    .disabled(!menu.endGame.enabled)
                    .accessibilityIdentifier(menu.endGame.id)
                } footer: {
                    Text(verbatim: menu.version)
                        .monospacedDigit()
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)
                        .accessibilityIdentifier("menu.version")
                }
            }
            .accessibilityIdentifier("menu")
            .navigationTitle(menu.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SheetCloseButton(model: model, button: menu.close)
                }
            }
            .alert(Text(verbatim: menu.endGameConfirm), isPresented: $confirmEnd) {
                Button(menu.endGame.label.plainText(), role: .destructive) {
                    model.send(menu.endGame.action)
                }
                Button("Cancel", role: .cancel) {}
            }
        }
        .presentationDetents([.medium, .large])
        .onAppear { saveName = menu.saveName }
        .onChange(of: menu.saveName) { _, newValue in
            if !nameFocused { saveName = newValue }
        }
    }

    /// A form row that sends a core button.
    private func menuButton(_ button: CoreButton, systemImage: String) -> some View {
        Button {
            model.send(button.action)
        } label: {
            Label {
                Text(verbatim: button.label.plainText())
            } icon: {
                Image(systemName: systemImage)
            }
        }
        .disabled(!button.enabled)
        .accessibilityLabel(Text(button.spokenLabel))
        .accessibilityIdentifier(button.id)
    }
}
