import PlebusKit
import SwiftUI

/// The browser's `#top` as floating glass controls. Portrait (phone rules): row 1 = me, speed,
/// statistics, menu; row 2 = money, goods groups (collapsible) and residents, scrolling
/// sideways; row 3 = the other players. Landscape (the browser's wide rules): one row, all
/// goods open, scrolling.
struct TopBar: View {
    let model: AppModel
    let top: TopBarView
    let landscape: Bool

    var body: some View {
        if landscape {
            // Three glass containers, not one: a container around the scroll view drew the
            // chips' glass outside the scroll view, over and under the name and the buttons (#28).
            HStack(spacing: 8) {
                // As wide as the name needs, at most 150 pt (the container alone is greedy).
                GlassGroup(spacing: 8) {
                    meButton
                        .frame(maxWidth: 150, alignment: .leading)
                }
                .fixedSize()
                ScrollView(.horizontal, showsIndicators: false) {
                    GlassGroup(spacing: 6) {
                        HStack(spacing: 6) {
                            goods
                            players
                        }
                    }
                    .padding(.vertical, 4)
                }
                .clipShape(Rectangle())
                GlassGroup(spacing: 8) {
                    HStack(spacing: 8) {
                        SpeedControl(model: model, speed: top.speed)
                        newsButton
                        statsButton
                        menuButton
                    }
                }
                .fixedSize()
            }
        } else {
            VStack(alignment: .leading, spacing: 6) {
                GlassGroup(spacing: 8) {
                    HStack(spacing: 8) {
                        meButton
                            .frame(maxWidth: 150, alignment: .leading)
                        Spacer(minLength: 0)
                        SpeedControl(model: model, speed: top.speed)
                        newsButton
                        statsButton
                        menuButton
                    }
                }
                ScrollView(.horizontal, showsIndicators: false) {
                    GlassGroup(spacing: 4) {
                        HStack(spacing: 4) {
                            goods
                        }
                    }
                    .padding(.vertical, 4)
                }
                if !top.players.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        GlassGroup(spacing: 6) {
                            HStack(spacing: 6) {
                                players
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
        }
    }

    private var meButton: some View {
        Button {
            model.send(top.me.action)
        } label: {
            RichTextView(rich: top.me.label, size: 13)
                .fontWeight(.semibold)
                .lineLimit(1)
                .padding(.horizontal, 12)
                .frame(height: 34)
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .glassCapsule(interactive: true)
        .accessibilityLabel(Text(top.me.spokenLabel))
        .accessibilityIdentifier(top.me.id)
    }

    @ViewBuilder
    private var goods: some View {
        ChipLabel(chip: top.money)
        ForEach(top.groups) { group in
            GoodGroupChips(model: model, group: group, collapsible: !landscape)
        }
        ChipLabel(chip: top.people)
    }

    @ViewBuilder
    private var players: some View {
        ForEach(top.players) { player in
            Button {
                model.send(player.action)
            } label: {
                RichTextView(rich: player.label, size: 12, color: .plebusMuted)
                    .lineLimit(1)
                    .fixedSize()
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .contentShape(Capsule())
            }
            .buttonStyle(.plain)
            .glassCapsule(interactive: true)
            .accessibilityLabel(Text(player.spokenLabel))
            .accessibilityIdentifier(player.id)
        }
    }

    private var newsButton: some View {
        // ART-FALLBACK: SF Symbol bell for the browser's 🔔 news button (#22).
        // The count is part of the button's content, like the symbol: an overlay outside the glass
        // ends up behind it, because the GlassEffectContainer draws its glass over overlays.
        // VoiceOver hears it in the label: "News, 3 unread" (#100).
        circleButton(top.news, symbol: "bell.fill", badge: top.newsCount)
    }

    private var statsButton: some View {
        // ART-FALLBACK: SF Symbol bar chart for the browser's drawn statistics icon.
        circleButton(top.stats, symbol: "chart.bar.fill")
    }

    private var menuButton: some View {
        // ART-FALLBACK: SF Symbol three lines for the browser's drawn menu icon.
        circleButton(top.menu, symbol: "line.3.horizontal")
    }

    /// A round glass icon button; its core label is the accessibility label.
    /// `badge`: a red count at the top right, drawn in front of the glass.
    private func circleButton(_ button: CoreButton, symbol: String, badge: String? = nil) -> some View {
        Button {
            model.send(button.action)
        } label: {
            Image(systemName: symbol)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Color.plebusText)
                .frame(width: 34, height: 34)
                .overlay(alignment: .topTrailing) {
                    if let badge {
                        Text(verbatim: badge)
                            .font(.system(size: 10, weight: .bold))
                            .monospacedDigit()
                            .foregroundStyle(.white)
                            .padding(.horizontal, 4)
                            .frame(minWidth: 16, minHeight: 16)
                            .background(Capsule().fill(Color.plebusBad))
                            .fixedSize()
                            .offset(x: 5, y: -5)
                            .allowsHitTesting(false)
                    }
                }
                // A 44 pt hit target around the 34 pt circle (#100).
                .contentShape(Circle().inset(by: -5))
        }
        .buttonStyle(.plain)
        .glassCircle(interactive: true)
        .disabled(!button.enabled)
        .accessibilityLabel(Text(button.spokenLabel))
        .accessibilityIdentifier(button.id)
    }
}
