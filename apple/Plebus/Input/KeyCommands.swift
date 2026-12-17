import PlebusKit
import SwiftUI

/// Hardware keys into the core (#98): the browser's game keys (main.ts keydown handler). The core
/// decides what a key does; Swift only names it like `KeyboardEvent.key`. A focused text field
/// takes its keys itself, so the core never sees typing (the browser's INPUT rule).
/// This SwiftUI way works only while the view has the focus; `PlebusApplication` takes the keys
/// first whatever has the focus (Auftrag 36), this stays as the fallback.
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
    /// The browser's key name of a press (rules in PlebusKit's `GameKeyNames`).
    static func name(_ press: KeyPress) -> String? {
        let special: GameKeyNames.Special
        switch press.key {
        case .escape: special = .escape
        case .deleteForward: special = .deleteForward
        case .delete: special = .backspace
        case .space: special = .space
        default: special = .other
        }
        return GameKeyNames.name(characters: press.characters, special: special, command: press.modifiers.contains(.command), control: press.modifiers.contains(.control), option: press.modifiers.contains(.option))
    }
}

extension View {
    /// The game's keyboard shortcuts on this view and everything in it.
    func gameKeys(_ model: AppModel) -> some View {
        modifier(GameKeysModifier(model: model))
    }
}
