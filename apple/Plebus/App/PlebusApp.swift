import PlebusKit
import SwiftUI

@main
struct PlebusApp: App {
    @State private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView(model: model)
                .preferredColorScheme(.dark)
                #if targetEnvironment(macCatalyst)
                // The Mac window can be made small and large (#95); below this the HUD cannot fit.
                .frame(minWidth: 480, minHeight: 560)
                #endif
        }
        #if targetEnvironment(macCatalyst)
        .defaultSize(width: 1280, height: 800)
        #endif
        .commands {
            GameCommands(model: model)
        }
        .onChange(of: scenePhase) { _, phase in
            model.setActive(phase == .active)
        }
    }
}

/// The menu bar on the Mac (and the iPad's ⌘ shortcut list, #95): the core's
/// `AppView.commands`, each item one of its buttons.
struct GameCommands: Commands {
    let model: AppModel

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            item(model.view?.commands.newGame, shortcut: "n")
            item(model.view?.commands.load, shortcut: "o")
        }
        // The app menu's Settings… with ⌘, (Auftrag 35).
        CommandGroup(replacing: .appSettings) {
            item(model.view?.commands.settings, shortcut: ",")
        }
        CommandGroup(replacing: .saveItem) {
            item(model.view?.commands.save, shortcut: "s")
        }
        CommandMenu("Game") {
            item(model.view?.commands.pause, shortcut: nil)
        }
        CommandGroup(replacing: .help) {
            item(model.view?.commands.encyclopedia, shortcut: "?")
        }
    }

    @ViewBuilder
    private func item(_ button: CoreButton?, shortcut: KeyEquivalent?) -> some View {
        if let button {
            if let shortcut {
                Button(button.label.plainText()) { model.send(button.action) }
                    .keyboardShortcut(shortcut, modifiers: .command)
                    .disabled(!button.enabled)
            } else {
                Button(button.label.plainText()) { model.send(button.action) }
                    .disabled(!button.enabled)
            }
        }
    }
}
