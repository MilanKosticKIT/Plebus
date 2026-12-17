import PlebusKit
import SwiftUI

/// The settings (app only, Auftrag 35) as a native form: interface size, frame rate, sound,
/// nerd mode and — in nerd mode — the map renderer. Opened from the main menu or the pause menu;
/// "Done" goes back to where it came from (the core decides).
struct SettingsSheet: View {
    let model: AppModel
    let settings: SettingsView

    var body: some View {
        NavigationStack {
            Form {
                // Bigger HUD and menus on large screens (a 4K display at 150 % or 200 %).
                group(settings.uiScale)
                // The map's frame rate (120 Hz uses the most battery).
                group(settings.fps)

                Section {
                    // ART-FALLBACK: SF Symbols (art/areas/apple-app.md); texts from the core.
                    row(settings.sound, systemImage: model.view?.sound == true ? "speaker.wave.2" : "speaker.slash")
                    row(settings.nerd, systemImage: "gauge.with.dots.needle.33percent")
                }

                // Nerd mode only: the map renderer, 2D or the RealityKit prototype (#99).
                if let renderer = settings.renderer {
                    group(renderer)
                }
            }
            .accessibilityIdentifier("settings")
            .navigationTitle(settings.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SheetCloseButton(model: model, button: settings.close)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    /// A segmented choice with its label above and the selected option's note below.
    private func group(_ group: SegmentGroup) -> some View {
        Section {
            CoreSegmentedPicker(model: model, group: group, idPrefix: "settings")
        } header: {
            Text(verbatim: group.label)
        } footer: {
            if let small = group.options.first(where: { $0.selected })?.small {
                Text(verbatim: small)
            }
        }
    }

    private func row(_ button: CoreButton, systemImage: String) -> some View {
        Button {
            model.send(button.action)
        } label: {
            Label {
                Text(verbatim: button.label.plainText())
            } icon: {
                Image(systemName: systemImage)
            }
        }
        .disabled(!button.enabled)
        .accessibilityLabel(Text(button.spokenLabel))
        .accessibilityIdentifier(button.id)
    }
}
