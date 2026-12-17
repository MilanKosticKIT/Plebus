import PlebusKit
import QuartzCore
import SwiftUI

/// Rich text of the core as one SwiftUI `Text`: styled text, good/building/people icons inline,
/// player dots, ticking countdowns. `{key}` hints are left out on the phone.
struct RichTextView: View {
    let rich: Rich
    var size: CGFloat = 15
    var color: Color = .plebusText
    /// Dynamic Type (#100): the size grows with the user's text size; the HUD caps it with
    /// `.dynamicTypeSize(...)`.
    @ScaledMetric(relativeTo: .body) private var scale: CGFloat = 1

    var body: some View {
        let scaled = (size * scale).rounded()
        if rich.contains(where: { if case .countdown = $0 { return true } else { return false } }) {
            TimelineView(.periodic(from: .now, by: 0.25)) { _ in
                RichText.text(rich, size: scaled, color: color, now: AppModel.now())
            }
        } else {
            RichText.text(rich, size: scaled, color: color, now: 0)
        }
    }
}

@MainActor
enum RichText {
    /// Show `{key}` parts: set from `AppView.keyboard` before each new view is shown.
    static var showKeys = false

    static func toneColor(_ tone: Tone?, default base: Color) -> Color {
        switch tone {
        case .good: return .plebusGood
        case .bad: return .plebusBad
        case .muted: return .plebusMuted
        case .accent: return .plebusAccent
        case .unknown, nil: return base
        }
    }

    /// The rich text as one `Text`, icons sized to the font.
    static func text(_ rich: Rich, size: CGFloat = 15, color: Color = .plebusText, now: Double) -> Text {
        var out = Text(verbatim: "")
        for (index, part) in rich.enumerated() {
            out = Text("\(out)\(piece(part, size: size, color: color, now: now))")
            // An icon and the amount after it ("🪵155") stay on one line: without the word joiner
            // the line may break between the image and the number.
            if isIcon(part), index + 1 < rich.count, startsWithoutSpace(rich[index + 1]) {
                out = Text("\(out)\(Text(verbatim: "\u{2060}"))")
            }
        }
        return out.font(.system(size: size)).foregroundColor(color)
    }

    private static func isIcon(_ part: Part) -> Bool {
        switch part {
        case .good, .building, .people: return true
        default: return false
        }
    }

    private static func startsWithoutSpace(_ part: Part) -> Bool {
        switch part {
        case .text(let t, _, _): return !(t.first?.isWhitespace ?? true)
        case .countdown: return true
        default: return false
        }
    }

    static func piece(_ part: Part, size: CGFloat, color: Color, now: Double) -> Text {
        let icon = (size * 1.15).rounded()
        switch part {
        case .text(let t, let bold, let tone):
            var text = Text(verbatim: t).foregroundColor(toneColor(tone, default: color))
            if bold { text = text.bold() }
            return text
        case .good(let r):
            if let image = ArtStore.shared.good(r, points: icon) {
                return Text(Image(uiImage: image)).baselineOffset(-size * 0.2)
            }
            // ART-FALLBACK: a coloured dot until the good's icon exists.
            return Text(Image(systemName: "circle.fill")).foregroundColor(.plebusAmber)
        case .building(let type, let level):
            if let image = ArtStore.shared.buildingIcon(type, level: level, points: icon) {
                return Text(Image(uiImage: image)).baselineOffset(-size * 0.2)
            }
            // ART-FALLBACK: a house symbol until the atlas is loaded.
            return Text(Image(systemName: "house.fill")).foregroundColor(.plebusMuted)
        case .people:
            if let image = ArtStore.shared.people(points: icon) {
                return Text(Image(uiImage: image)).baselineOffset(-size * 0.2)
            }
            // ART-FALLBACK: SF Symbol for the residents icon.
            return Text(Image(systemName: "person.2.fill")).foregroundColor(.plebusBad)
        case .dot(let css):
            return Text(verbatim: "●").foregroundColor(Color(css: css))
        case .countdown(let cd):
            return Text(verbatim: String(cd.seconds(now: now)))
        case .key(let k):
            // The browser's `.key-hint`: small and muted, only with a hardware keyboard (#98).
            guard showKeys else { return Text(verbatim: "") }
            return Text(verbatim: " \(k)")
                .font(.system(size: size * 0.8, weight: .medium, design: .monospaced))
                .foregroundColor(.plebusMuted)
        case .unknown:
            return Text(verbatim: "")
        }
    }
}

/// A button of the core as a native glass button: its label as rich text, its action into the
/// core. `primary` → prominent glass in the accent colour, `danger` → red tint.
struct CoreButtonView: View {
    let button: CoreButton
    let model: AppModel
    var size: CGFloat = 15
    var fill = false

    private var isPrimary: Bool { button.tone == .primary || button.tone == .primaryAction }

    var body: some View {
        Button {
            model.send(button.action)
        } label: {
            RichTextView(rich: button.label, size: size, color: isPrimary ? .white : (button.tone == .danger ? .plebusBad : .plebusText))
                .fontWeight(isPrimary ? .semibold : .regular)
                .frame(maxWidth: fill || isPrimary ? .infinity : nil)
                .padding(.vertical, 2)
        }
        .glassButtonStyle(prominent: isPrimary)
        .hoverEffect(.highlight)
        .tint(isPrimary ? Color.plebusAccent : (button.tone == .danger ? Color.plebusBad : nil))
        .controlSize(.large)
        .disabled(!button.enabled)
        .accessibilityLabel(Text(button.spokenLabel))
        .accessibilityIdentifier(button.id)
    }
}
