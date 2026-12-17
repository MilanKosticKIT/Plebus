import SwiftUI
import UIKit

/// The colour tokens of the browser's `style.css :root` (PLAN §6).
enum Theme {
    static let gap: CGFloat = 12
    static let radius: CGFloat = 14
}

extension Color {
    static let plebusBg = Color(hex: 0x0b1220)
    static let plebusGlass = Color(red: 15 / 255, green: 23 / 255, blue: 42 / 255, opacity: 0.72)
    static let plebusBorder = Color(red: 148 / 255, green: 163 / 255, blue: 184 / 255, opacity: 0.18)
    static let plebusText = Color(hex: 0xe2e8f0)
    /// Lighter than the browser's `--muted` (#94a3b8): on glass over the bright map that grey was
    /// hard to read (Milan, 2026-12-16). With Increase Contrast it is the text colour (#100).
    static let plebusMuted = Color(UIColor { traits in
        traits.accessibilityContrast == .high ? UIColor(red: 0xe2 / 255, green: 0xe8 / 255, blue: 0xf0 / 255, alpha: 1) : UIColor(red: 0xcb / 255, green: 0xd5 / 255, blue: 0xe1 / 255, alpha: 1)
    })
    static let plebusAccent = Color(hex: 0x38bdf8)
    static let plebusGood = Color(hex: 0x4ade80)
    static let plebusBad = Color(hex: 0xf87171)
    static let plebusAmber = Color(hex: 0xfacc15)
    /// `.rep-bar i`: the village reputation bar.
    static let plebusReputation = Color(hex: 0xc9b48a)

    /// `Color(hex: 0x38bdf8)`.
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            red: Double((hex >> 16) & 0xff) / 255,
            green: Double((hex >> 8) & 0xff) / 255,
            blue: Double(hex & 0xff) / 255,
            opacity: opacity
        )
    }

    /// `Color(css: "#38bdf8")`; anything unreadable is grey like the browser's fallback `#888888`.
    init(css: String, opacity: Double = 1) {
        var text = css.trimmingCharacters(in: .whitespaces)
        if text.hasPrefix("#") { text.removeFirst() }
        if text.count == 3 { text = text.map { "\($0)\($0)" }.joined() }
        let value = UInt32(text, radix: 16) ?? 0x888888
        self.init(hex: value, opacity: opacity)
    }
}
