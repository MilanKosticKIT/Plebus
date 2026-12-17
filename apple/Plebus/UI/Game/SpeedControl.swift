import PlebusKit
import SwiftUI

/// The browser's `#speed` as one glass capsule: pause/resume, 1× 2× 5× (the active one tinted).
/// The pause button stays tappable when this player is not the host (the core answers with a
/// toast), only dimmed.
struct SpeedControl: View {
    let model: AppModel
    let speed: SpeedView

    private let amber = Color(hex: 0xfbbf24)

    var body: some View {
        HStack(spacing: 2) {
            Button {
                model.send(speed.pause.action)
            } label: {
                // ART-FALLBACK: SF Symbols pause/play for the browser's drawn pause/play icons.
                Image(systemName: speed.paused ? "play.fill" : "pause.fill")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(speed.paused ? amber : Color.plebusText)
                    .frame(width: 30, height: 28)
                    .background(Capsule().fill(speed.paused ? amber.opacity(0.25) : Color.clear))
                    // 44 pt tall hit target around the 28 pt segment (#100).
                    .contentShape(Rectangle().inset(by: -8))
            }
            .buttonStyle(.plain)
            .opacity(speed.canPause ? 1 : 0.45)
            .accessibilityLabel(Text(speed.pause.spokenLabel))
            .accessibilityIdentifier(speed.pause.id)
            ForEach(Array(speed.options.enumerated()), id: \.offset) { _, option in
                Button {
                    model.send(option.action)
                } label: {
                    Text(option.label)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(option.active ? Color.plebusText : Color.plebusMuted)
                        .padding(.horizontal, 8)
                        .frame(height: 28)
                        .background(Capsule().fill(option.active ? Color.plebusAccent.opacity(0.3) : Color.clear))
                        .contentShape(Rectangle().inset(by: -8))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(verbatim: option.a11y ?? option.title))
                .accessibilityAddTraits(option.active ? .isSelected : [])
                .accessibilityIdentifier(option.action.actionId)
            }
        }
        .padding(3)
        .glassCapsule()
        .fixedSize()
    }
}
