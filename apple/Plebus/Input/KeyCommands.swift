import SwiftUI

/// Hardware keys into the core (#98): the browser's game keys (main.ts keydown handler). The core
/// decides what a key does; Swift only names it like `KeyboardEvent.key`. A focused text field
/// takes its keys itself, so the core never sees typing (the browser's INPUT rule).
struct GameKeysModifier: ViewModifier {
    let model: AppModel
    @FocusState private var focused: Bool

    func body(content: Content) -> some View {
        content
            .focusable()
            .focused($focused)
            .focusEffectDisabled()
            .onAppear { focused = true }
            .onKeyPress(phases: .down) { press in
                guard let name = GameKeys.name(press) else { return .ignored }
                model.key(name)
                return .handled
            }
    }
}

enum GameKeys {
    /// The letters and signs the browser's handler knows (lower and upper case letters).
    static let characters: Set<String> = [
        "r", "R", "m", "M", "s", "S", "i", "I", "e", "E", "b", "B", "u", "U", "p", "P",
        "h", "H", "n", "N", "+", "=", "-", " ",
        "1", "2", "3", "4", "5", "6", "7", "8", "9",
    ]

    /// The browser's key name of a press, or nil when the browser ignores the key (then the
    /// system may use it). Command shortcuts always stay the system's.
    static func name(_ press: KeyPress) -> String? {
        if press.modifiers.contains(.command) { return nil }
        if press.key == .escape { return "Escape" }
        // Forward delete is the browser's `Delete`; Mac laptops have only backspace, so it
        // demolishes too (deviation, noted in STATUS.md).
        if press.key == .deleteForward || press.key == .delete { return "Delete" }
        if press.key == .space { return " " }
        let text = press.characters
        return characters.contains(text) ? text : nil
    }
}

extension View {
    /// The game's keyboard shortcuts on this view and everything in it.
    func gameKeys(_ model: AppModel) -> some View {
        modifier(GameKeysModifier(model: model))
    }
}
