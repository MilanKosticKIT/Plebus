import SwiftUI
import UIKit

/// A small number field that sends its value to the core only when it is left, like the
/// browser's `change` event (reserves, auto-sell keep/max). Shows the core's value while
/// not being edited.
struct CommitNumberField: View {
    let model: AppModel
    let field: String
    let key: String
    let value: String
    var placeholder: String = ""
    var width: CGFloat = 80

    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        TextField(placeholder, text: $text)
            .keyboardType(.numberPad)
            .focused($focused)
            .font(.body.monospacedDigit())
            .multilineTextAlignment(.trailing)
            .textFieldStyle(.plain)
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            // A soft fill like the other controls; `.roundedBorder` is solid black in dark mode.
            .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
            .frame(width: width)
            .accessibilityIdentifier("field.\(field).\(key)")
            .onAppear { text = value }
            .onChange(of: value) { _, newValue in
                if !focused { text = newValue }
            }
            .onChange(of: focused) { _, isFocused in
                if !isFocused {
                    model.input(field: field, value: text, commit: true, key: key)
                }
            }
            .onSubmit {
                focused = false
            }
    }
}

/// The number pad has no return key: a "Done" bar above the keyboard ends editing (and so
/// commits the field). Put it once on the sheet that holds the fields.
struct KeyboardDoneBar: ViewModifier {
    func body(content: Content) -> some View {
        content.toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") {
                    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                }
            }
        }
    }
}

extension View {
    func keyboardDoneBar() -> some View {
        modifier(KeyboardDoneBar())
    }
}
