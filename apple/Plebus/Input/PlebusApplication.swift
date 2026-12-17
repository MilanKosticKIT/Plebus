import PlebusKit
import UIKit

/// The app object (Info.plist `NSPrincipalClass`, Auftrag 36). Game keys are taken here, before
/// the focus decides where a press goes: with SwiftUI's focus alone, a click on the map or a
/// closed sheet left the keys nowhere and the Mac beeped. Keys go to the core unless a text
/// field is being edited (the browser's INPUT rule) or a modifier is held.
@objc(PlebusApplication)
final class PlebusApplication: UIApplication {
    /// Set by AppModel: sends a browser key name to the core; false when the core does not want
    /// keys now (no game on screen), then the press goes on as usual.
    @MainActor static var keyHandler: ((String) -> Bool)?

    /// Presses this object took, so their release is not passed on alone.
    private var taken = Set<ObjectIdentifier>()

    override func sendEvent(_ event: UIEvent) {
        if let presses = event as? UIPressesEvent, takeGameKeys(presses) { return }
        super.sendEvent(event)
    }

    /// True when every press of the event was a game key handled here.
    private func takeGameKeys(_ event: UIPressesEvent) -> Bool {
        let presses = event.allPresses
        guard !presses.isEmpty else { return false }
        for press in presses {
            let id = ObjectIdentifier(press)
            if press.phase == .ended || press.phase == .cancelled {
                guard taken.remove(id) != nil else { return false }
                continue
            }
            if press.phase != .began { guard taken.contains(id) else { return false }; continue }
            guard !Self.editingText(), let key = press.key, let name = Self.name(of: key),
                  Self.keyHandler?(name) ?? false else { return false }
            taken.insert(id)
        }
        return true
    }

    static func name(of key: UIKey) -> String? {
        let special: GameKeyNames.Special
        switch key.keyCode {
        case .keyboardEscape: special = .escape
        case .keyboardDeleteForward: special = .deleteForward
        case .keyboardDeleteOrBackspace: special = .backspace
        case .keyboardSpacebar: special = .space
        default: special = .other
        }
        let flags = key.modifierFlags
        return GameKeyNames.name(characters: key.characters, special: special, command: flags.contains(.command), control: flags.contains(.control), option: flags.contains(.alternate))
    }

    /// A text field or text view has the keyboard focus (SwiftUI's TextField is a UITextField).
    static func editingText() -> Bool {
        let responder = FirstResponder.find()
        return responder is UITextField || responder is UITextView
    }
}

/// Finds the first responder: an action sent to nil goes to it.
private enum FirstResponder {
    nonisolated(unsafe) static var found: UIResponder?

    static func find() -> UIResponder? {
        found = nil
        UIApplication.shared.sendAction(#selector(UIResponder.plebusReportFirstResponder), to: nil, from: nil, for: nil)
        return found
    }
}

extension UIResponder {
    @objc func plebusReportFirstResponder() {
        FirstResponder.found = self
    }
}
