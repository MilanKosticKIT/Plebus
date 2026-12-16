import PlebusKit
import SwiftUI

/// The victory announcement (browser `#victory`, main.ts `showVictory`): trophy, title, text,
/// Play on. The `success` haptic comes from the core when it opens.
struct VictorySheet: View {
    let model: AppModel
    let victory: VictoryView

    var body: some View {
        VStack(spacing: 12) {
            VictoryTrophy()
                .frame(width: 88, height: 88)
                .accessibilityHidden(true)
            Text(verbatim: victory.title)
                .font(.largeTitle.bold())
                .multilineTextAlignment(.center)
            Text(verbatim: victory.text)
                .font(.body)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            CoreButtonView(button: victory.close, model: model, fill: true)
                .padding(.top, 8)
        }
        .padding(24)
        .frame(maxWidth: 420, maxHeight: .infinity)
        .accessibilityIdentifier("victory")
        .presentationDetents([.medium])
    }
}

/// ART-FALLBACK: the browser's inline SVG trophy (index.html `#victory`, viewBox 64×64) drawn
/// with paths until a painted trophy exists.
private struct VictoryTrophy: View {
    var body: some View {
        Canvas { context, size in
            let s = min(size.width, size.height) / 64
            let scale = CGAffineTransform(scaleX: s, y: s)

            // Cup: M18 8h28v14a14 14 0 0 1-28 0z
            var cup = Path()
            cup.move(to: CGPoint(x: 18, y: 8))
            cup.addLine(to: CGPoint(x: 46, y: 8))
            cup.addLine(to: CGPoint(x: 46, y: 22))
            cup.addRelativeArc(center: CGPoint(x: 32, y: 22), radius: 14, startAngle: .degrees(0), delta: .degrees(180))
            cup.closeSubpath()
            context.fill(cup.applying(scale), with: .color(Color(hex: 0xfacc15)))

            // Handles: M18 12H8v4a10 10 0 0 0 10 10 and M46 12h10v4a10 10 0 0 1-10 10
            var handles = Path()
            handles.move(to: CGPoint(x: 18, y: 12))
            handles.addLine(to: CGPoint(x: 8, y: 12))
            handles.addLine(to: CGPoint(x: 8, y: 16))
            handles.addRelativeArc(center: CGPoint(x: 18, y: 16), radius: 10, startAngle: .degrees(180), delta: .degrees(-90))
            handles.move(to: CGPoint(x: 46, y: 12))
            handles.addLine(to: CGPoint(x: 56, y: 12))
            handles.addLine(to: CGPoint(x: 56, y: 16))
            handles.addRelativeArc(center: CGPoint(x: 46, y: 16), radius: 10, startAngle: .degrees(0), delta: .degrees(90))
            context.stroke(handles.applying(scale), with: .color(Color(hex: 0xfacc15)), lineWidth: 4 * s)

            // Stem and base.
            let stem = Path(CGRect(x: 29, y: 35, width: 6, height: 12))
            context.fill(stem.applying(scale), with: .color(Color(hex: 0xca8a04)))
            let base = Path(roundedRect: CGRect(x: 20, y: 47, width: 24, height: 8), cornerRadius: 2)
            context.fill(base.applying(scale), with: .color(Color(hex: 0xa16207)))
        }
    }
}
