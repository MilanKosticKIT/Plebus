import PlebusKit
import SwiftUI

/// The browser's `#speed` as one glass capsule: pause/resume, 1× 2× 5× (the active one tinted).
/// The pause button stays tappable when this player is not the host (the core answers with a
/// toast), only dimmed.
struct SpeedControl: View {
    let model: AppModel
    let speed: SpeedView

    private let amber = Color(hex: 0xfbbf24)
    /// The option under the finger while it slides; nil when not touching.
    @State private var dragIndex: Int?
    @State private var optionsWidth: CGFloat = 0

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
            options
        }
        .padding(3)
        .glassCapsule()
        .fixedSize()
    }

    /// 1× 2× 5×: tap one, or hold and slide the finger across them; the speed under the finger
    /// is shown while sliding and sent when the finger lifts (one message, like a tap).
    private var options: some View {
        HStack(spacing: 2) {
            ForEach(Array(speed.options.enumerated()), id: \.offset) { index, option in
                let active = dragIndex.map { $0 == index } ?? option.active
                Button {
                    model.send(option.action)
                } label: {
                    Text(option.label)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(active ? Color.plebusText : Color.plebusMuted)
                        .padding(.horizontal, 8)
                        .frame(height: 28)
                        .background(Capsule().fill(active ? Color.plebusAccent.opacity(0.3) : Color.clear))
                        // 44 pt tall hit target around the 28 pt segment (#100).
                        .contentShape(Rectangle().inset(by: -8))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(verbatim: option.a11y ?? option.title))
                .accessibilityAddTraits(option.active ? .isSelected : [])
                .accessibilityIdentifier(option.action.actionId)
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { optionsWidth = $0 }
        // Wins over the buttons for touches, so a tap and a slide take the same path; VoiceOver
        // still activates the buttons themselves.
        .highPriorityGesture(
            DragGesture(minimumDistance: 0)
                .onChanged { value in dragIndex = index(at: value.location.x) }
                .onEnded { value in
                    let index = index(at: value.location.x)
                    dragIndex = nil
                    guard speed.options.indices.contains(index), !speed.options[index].active else { return }
                    model.send(speed.options[index].action)
                }
        )
        .sensoryFeedback(.selection, trigger: dragIndex) { old, new in old != nil && new != nil }
        .animation(.snappy(duration: 0.15), value: dragIndex)
    }

    /// The option under x (clamped to the ends, so the finger may leave the capsule).
    private func index(at x: CGFloat) -> Int {
        let count = speed.options.count
        guard count > 0, optionsWidth > 0 else { return 0 }
        return min(count - 1, max(0, Int(x / (optionsWidth / CGFloat(count)))))
    }
}
