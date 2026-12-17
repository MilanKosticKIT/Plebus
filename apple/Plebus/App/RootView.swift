import PlebusKit
import SwiftUI

/// Shows the screen the core asks for, the overlay as a sheet, toasts and the offline banner.
/// App views are named `…Screen`, `…Sheet`, `…Bar`, `…Card` so they never clash with the
/// view-model types of PlebusKit (`MainMenuView`, `PanelView`, …).
struct RootView: View {
    let model: AppModel

    var body: some View {
        ZStack {
            Color.plebusBg.ignoresSafeArea()
            if let view = model.view {
                screen(view)
                ToastsList(toasts: view.toasts)
                if view.offline { OfflineBanner(text: view.offlineText) }
            } else if let error = model.coreError {
                CoreErrorView(error: error)
            } else {
                ProgressView().tint(.plebusMuted)
            }
        }
        // Overlays are native sheets (Liquid Glass on iOS 26). Swiping one away sends the
        // core's close action, so the core stays the only owner of what is open.
        .sheet(item: sheetBinding) { sheet in
            sheetContent(sheet)
                .gameKeys(model)
                .presentationDragIndicator(.visible)
        }
        .gameKeys(model)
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

    // MARK: - Sheets

    enum Sheet: String, Identifiable {
        case menu, stats, news, research, market, help, victory
        var id: String { rawValue }
    }

    /// The open overlay as a sheet; the encyclopedia counts as open when `help.open`.
    private var currentSheet: Sheet? {
        guard let view = model.view else { return nil }
        switch view.overlay {
        case .menu: return view.menu == nil ? nil : .menu
        case .stats: return view.stats == nil ? nil : .stats
        case .news: return view.news == nil ? nil : .news
        case .research: return view.research == nil ? nil : .research
        case .market: return view.market == nil ? nil : .market
        case .victory: return view.victory == nil ? nil : .victory
        case .help: return view.help?.open == true ? .help : nil
        case .unknown, nil: return view.help?.open == true ? .help : nil
        }
    }

    /// The close button of the open overlay (sent when the sheet is swiped away).
    private func closeAction(_ sheet: Sheet) -> JSONValue? {
        guard let view = model.view else { return nil }
        switch sheet {
        case .menu: return view.menu?.close.action
        case .stats: return view.stats?.close.action
        case .news: return view.news?.close.action
        case .research: return view.research?.close.action
        case .market: return view.market?.close.action
        case .help: return view.help?.close.action
        case .victory: return view.victory?.close.action
        }
    }

    private var sheetBinding: Binding<Sheet?> {
        Binding(
            get: { currentSheet },
            set: { newValue in
                // Dismissed by the user (swipe): tell the core. Changes by the core itself
                // arrive through `get` and never land here.
                if newValue == nil, let open = currentSheet, let action = closeAction(open) {
                    model.send(action)
                }
            }
        )
    }

    @ViewBuilder
    private func sheetContent(_ sheet: Sheet) -> some View {
        if let view = model.view {
            switch sheet {
            case .menu:
                if let menu = view.menu { PauseMenuSheet(model: model, menu: menu) }
            case .stats:
                if let stats = view.stats { StatsSheet(model: model, stats: stats) }
            case .news:
                if let news = view.news { NewsSheet(model: model, news: news) }
            case .research:
                if let research = view.research { ResearchBook(model: model, book: research) }
            case .market:
                if let market = view.market { MarketSheet(model: model, market: market) }
            case .help:
                if let help = view.help { EncyclopediaSheet(model: model, help: help) }
            case .victory:
                if let victory = view.victory { VictorySheet(model: model, victory: victory) }
            }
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
