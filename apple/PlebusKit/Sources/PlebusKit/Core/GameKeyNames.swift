import Foundation

/// Which hardware keys are the game's and what the browser calls them (`KeyboardEvent.key`,
/// main.ts keydown, #98). The core decides what a key does; this only names it.
public enum GameKeyNames {
    /// Keys without a character of their own.
    public enum Special: Equatable, Sendable {
        case escape, deleteForward, backspace, space, other
    }

    /// The letters and signs the browser's handler knows (lower and upper case letters).
    public static let characters: Set<String> = [
        "r", "R", "m", "M", "s", "S", "i", "I", "e", "E", "b", "B", "u", "U", "p", "P",
        "h", "H", "n", "N", "+", "=", "-", " ",
        "1", "2", "3", "4", "5", "6", "7", "8", "9",
    ]

    /// The browser's name of a key press, or nil when it is not a game key (then the system
    /// keeps it). With Command, Control or Option held it is always the system's (⌘Q, ⌃⌘F, …).
    public static func name(characters: String, special: Special, command: Bool, control: Bool = false, option: Bool = false) -> String? {
        if command || control || option { return nil }
        switch special {
        case .escape: return "Escape"
        // Forward delete is the browser's `Delete`; Mac laptops have only backspace, so it
        // demolishes too (deviation, noted in STATUS.md).
        case .deleteForward, .backspace: return "Delete"
        case .space: return " "
        case .other: return Self.characters.contains(characters) ? characters : nil
        }
    }
}
