import PlebusKit
import SwiftUI

/// The browser's `#login` as a native form: the game, Continue-as rows, name, colour circles,
/// error; Main menu in the toolbar and Join as the prominent glass button at the bottom.
struct LoginScreen: View {
    let model: AppModel
    let login: LoginView
    @State private var name = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    RichTextView(rich: login.game, size: 15, color: .plebusMuted)
                }
                if !login.continueAs.isEmpty {
                    Section {
                        ForEach(login.continueAs) { button in
                            EntryRow(model: model, button: button, title: button.label)
                        }
                    }
                }
                Section {
                    TextField(login.namePlaceholder, text: $name)
                        .textInputAutocapitalization(.words)
                        .autocorrectionDisabled()
                        .submitLabel(.join)
                        .accessibilityLabel(Text(login.nameLabel))
                        .accessibilityIdentifier("field.name")
                        .onChange(of: name) {
                            // The field's maxlength, like the browser's input.
                            if name.count > login.nameMax {
                                name = String(name.prefix(login.nameMax))
                                return
                            }
                            if name != login.name { model.input(field: "name", value: name) }
                        }
                        .onSubmit {
                            model.input(field: "name", value: name, commit: true)
                            model.send(login.join.action)
                        }
                } header: {
                    Text(login.nameLabel)
                }
                Section {
                    HStack(spacing: 14) {
                        ForEach(Array(login.colors.enumerated()), id: \.offset) { _, swatch in
                            swatchButton(swatch)
                        }
                    }
                    .padding(.vertical, 4)
                } header: {
                    Text(login.colorLabel)
                } footer: {
                    if !login.error.isEmpty {
                        Text(login.error)
                            .foregroundStyle(Color.plebusBad)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .background(Color.plebusBg)
            .navigationTitle(login.title)
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    BackToolbarButton(model: model, button: login.back)
                }
            }
            .safeAreaInset(edge: .bottom) {
                CoreButtonView(button: login.join, model: model, fill: true)
                    .padding(.horizontal, 20)
                    .padding(.bottom, 8)
            }
        }
        .onAppear { name = login.name }
        .onChange(of: login.name) {
            if name != login.name { name = login.name }
        }
    }

    /// A colour circle: white ring when chosen, faded and disabled when taken.
    private func swatchButton(_ swatch: ColorSwatch) -> some View {
        Button {
            model.send(swatch.action)
        } label: {
            Circle()
                .fill(Color(css: swatch.color))
                .frame(width: 36, height: 36)
                .overlay(Circle().strokeBorder(swatch.selected ? Color.white : Color.clear, lineWidth: 3))
                .contentShape(Circle())
        }
        .buttonStyle(.borderless)
        .disabled(!swatch.enabled)
        .opacity(swatch.enabled ? 1 : 0.2)
        .accessibilityLabel(Text("Colour \(swatch.color)"))
        .accessibilityAddTraits(swatch.selected ? .isSelected : [])
        .accessibilityIdentifier(swatch.action.actionId)
    }
}
