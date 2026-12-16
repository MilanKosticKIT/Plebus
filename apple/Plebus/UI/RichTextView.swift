import PlebusKit
import QuartzCore
import SwiftUI

/// Rich text of the core as one SwiftUI `Text`: styled text, good/building/people icons inline,
/// player dots, ticking countdowns. `{key}` hints are left out on the phone.
struct RichTextView: View {
    let rich: Rich
    var size: CGFloat = 15
    var color: Color = .plebusText

    var body: some View {
        if rich.contains(where: { if case .countdown = $0 { return true } else { return false } }) {
            TimelineView(.periodic(from: .now, by: 0.25)) { _ in
                RichText.text(rich, size: size, color: color, now: AppModel.now())
            }
        } else {
            RichText.text(rich, size: size, color: color, now: 0)
        }
    }
}

@MainActor
enum RichText {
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
        for part in rich {
            out = out + piece(part, size: size, color: color, now: now)
        }
        return out.font(.system(size: size)).foregroundColor(color)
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
        case .key, .unknown:
            return Text(verbatim: "")
        }
    }
}

/// A button of the core: its label as rich text, its action into the core. Looks like the
/// browser's `button.action` / `button.primary` (gradient) / `.danger`.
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
            RichTextView(rich: button.label, size: size, color: foreground)
                .fontWeight(isPrimary ? .bold : .regular)
                .padding(.horizontal, isPrimary ? 10 : 10)
                .padding(.vertical, isPrimary ? 10 : 8)
                .frame(maxWidth: fill || isPrimary ? .infinity : nil)
                .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(background))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(isPrimary ? Color.clear : Color.plebusBorder, lineWidth: 1))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!button.enabled)
        .opacity(button.enabled ? 1 : 0.5)
        .accessibilityLabel(Text(button.label.plainText()))
        .accessibilityIdentifier(button.id)
    }

    private var foreground: Color {
        if isPrimary { return Color(hex: 0x04121f) }
        return button.tone == .danger ? .plebusBad : .plebusText
    }

    private var background: AnyShapeStyle {
        if isPrimary {
            return AnyShapeStyle(LinearGradient(colors: [Color(hex: 0x22c55e), Color(hex: 0x0ea5e9)], startPoint: .leading, endPoint: .trailing))
        }
        return AnyShapeStyle(Color.white.opacity(0.08))
    }
}
