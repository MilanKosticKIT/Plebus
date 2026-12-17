import PlebusKit
import SwiftUI

/// The browser's `#main` as a native list: subtitle, running games, New game / Load game /
/// Encyclopedia rows, version; Continue as the prominent glass button at the bottom.
/// A long press on the version opens the hidden prod/dev switch (PLAN §3).
struct MainMenuScreen: View {
    let model: AppModel
    let menu: MainMenuView
    @State private var showServerSwitch = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text(menu.subtitle)
                        .foregroundStyle(.secondary)
                    if !menu.current.isEmpty {
                        RichTextView(rich: menu.current, size: 13, color: .plebusMuted)
                    }
                }
                if !menu.games.isEmpty {
                    Section {
                        ForEach(menu.games) { game in
                            EntryRow(model: model, button: game.open, title: [.text(game.title, bold: false, tone: nil)], date: game.date, meta: game.meta)
                        }
                    } header: {
                        Text(menu.gamesTitle)
                    }
                }
                Section {
                    EntryRow(model: model, button: menu.newGame, title: menu.newGame.label)
                    EntryRow(model: model, button: menu.loadGame, title: menu.loadGame.label)
                    EntryRow(model: model, button: menu.encyclopedia, title: menu.encyclopedia.label)
                    // "Play offline" / "Play online" (#108).
                    EntryRow(model: model, button: menu.mode, title: menu.mode.label)
                    EntryRow(model: model, button: menu.settings, title: menu.settings.label)
                } footer: {
                    Text(menu.version)
                        .monospacedDigit()
                        .frame(maxWidth: .infinity)
                        .padding(.top, 12)
                        .contentShape(Rectangle())
                        .onLongPressGesture { showServerSwitch = true }
                        .accessibilityIdentifier("version")
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.plebusBg)
            .navigationTitle(menu.title)
            .navigationBarTitleDisplayMode(.large)
            .safeAreaInset(edge: .bottom) {
                if let resume = menu.continue {
                    CoreButtonView(button: resume, model: model, fill: true)
                        .padding(.horizontal, 20)
                        .padding(.bottom, 8)
                }
            }
            .confirmationDialog("Server", isPresented: $showServerSwitch, titleVisibility: .visible) {
                ForEach(ServerChoice.allCases, id: \.self) { choice in
                    Button(choice == model.server ? "\(choice.rawValue) (current)" : choice.rawValue) {
                        model.switchServer(to: choice)
                    }
                }
                Button("Cancel", role: .cancel) {}
            }
        }
    }
}
