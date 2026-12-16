import PlebusKit
import SwiftUI

/// Shows the screen the core asks for, the overlay on top, toasts and the offline banner.
/// App views are named `…Screen`, `…Sheet`, `…Bar`, `…Card` so they never clash with the
/// view-model types of PlebusKit (`MainMenuView`, `PanelView`, …).
struct RootView: View {
    let model: AppModel

    var body: some View {
        ZStack {
            Color.plebusBg.ignoresSafeArea()
            if let view = model.view {
                screen(view)
                overlays(view)
                ToastsList(toasts: view.toasts)
                if view.offline { OfflineBanner() }
            } else if let error = model.coreError {
                CoreErrorView(error: error)
            } else {
                ProgressView().tint(.plebusMuted)
            }
        }
        .preferredColorScheme(.dark)
    }

    @ViewBuilder
    private func screen(_ view: AppView) -> some View {
        switch view.screen {
        case .main:
            if let menu = view.mainMenu { MainMenuScreen(model: model, menu: menu) }
        case .newgame:
            if let newGame = view.newGame { NewGameScreen(model: model, newGame: newGame) }
        case .load:
            if let load = view.load { LoadScreen(model: model, load: load) }
        case .login:
            if let login = view.login { LoginScreen(model: model, login: login) }
        case .game:
            if let hud = view.game { GameScreen(model: model, hud: hud) }
        case .unknown:
            EmptyView()
        }
    }

    @ViewBuilder
    private func overlays(_ view: AppView) -> some View {
        // The encyclopedia stays alive while closed, so its page and scroll position survive.
        if let help = view.help {
            EncyclopediaSheet(model: model, help: help)
                .opacity(help.open ? 1 : 0)
                .allowsHitTesting(help.open)
        }
        switch view.overlay {
        case .menu:
            if let menu = view.menu { PauseMenuSheet(model: model, menu: menu) }
        case .stats:
            if let stats = view.stats { StatsSheet(model: model, stats: stats) }
        case .research:
            if let research = view.research { ResearchBook(model: model, book: research) }
        case .market:
            if let market = view.market { MarketSheet(model: model, market: market) }
        case .victory:
            if let victory = view.victory { VictorySheet(model: model, victory: victory) }
        case .help, .unknown, nil:
            EmptyView()
        }
    }
}

/// A JS error of the core, on screen instead of a white app.
struct CoreErrorView: View {
    let error: String

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Label("The game core stopped", systemImage: "exclamationmark.triangle.fill")
                    .font(.headline)
                    .foregroundStyle(Color.plebusBad)
                Text(error)
                    .font(.system(.footnote, design: .monospaced))
                    .foregroundStyle(Color.plebusText)
                    .textSelection(.enabled)
            }
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .glass()
            .padding()
        }
    }
}
