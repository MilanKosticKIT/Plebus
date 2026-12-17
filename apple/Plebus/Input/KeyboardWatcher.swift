import GameController
import UIKit

/// Whether a hardware keyboard is connected (iPad keyboard, Mac): the core shows the browser's
/// key hints and keyboard texts then (#98).
@MainActor
final class KeyboardWatcher {
    static let shared = KeyboardWatcher()

    /// Called on the main thread when a keyboard connects or disconnects.
    var onChange: ((Bool) -> Void)?
    private(set) var present: Bool

    private init() {
        #if targetEnvironment(macCatalyst)
        present = true
        #else
        present = GCKeyboard.coalesced != nil
        #endif
        let center = NotificationCenter.default
        center.addObserver(forName: .GCKeyboardDidConnect, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { KeyboardWatcher.shared.update() }
        }
        center.addObserver(forName: .GCKeyboardDidDisconnect, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { KeyboardWatcher.shared.update() }
        }
    }

    private func update() {
        #if targetEnvironment(macCatalyst)
        let now = true
        #else
        let now = GCKeyboard.coalesced != nil
        #endif
        guard now != present else { return }
        present = now
        onChange?(now)
    }
}
