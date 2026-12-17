import Foundation

public enum Screen: String, TolerantEnum {
    case main, newgame, load, login, game, unknown
}

public enum Overlay: String, TolerantEnum {
    case menu, settings, stats, news, research, market, help, victory, unknown
}

/// Everything the UI shows, from `CoreBridge.view(now:)` (view.ts `AppView`).
public struct AppView: Codable, Equatable, Sendable {
    public let screen: Screen
    /// The overlay on top (only one is open at a time).
    public let overlay: Overlay?
    public let version: String
    public let offline: Bool
    /// "Connection lost, reconnecting…".
    public let offlineText: String
    /// "Play offline" in the offline banner, after 10 s without the server (#108).
    public let offlinePlay: CoreButton?
    /// Frames per second of the map: 30, 60 or 120.
    public let fps: Int
    /// The map renderer to show (#99): "3d" only in nerd mode with the prototype chosen.
    public let renderer: String
    /// The ambient track plays (#37); Swift also stops it in the background.
    public let sound: Bool
    /// Interface size (Auftrag 35): HUD and menus drawn this much larger; 1 = 100 %.
    public let uiScale: Double
    /// A hardware keyboard is there: show `{key}` parts (the browser's key hints).
    public let keyboard: Bool
    /// The Mac menu bar (#95).
    public let commands: CommandsView
    public let toasts: [Toast]
    public let mainMenu: MainMenuView?
    public let newGame: NewGameView?
    public let load: LoadView?
    public let login: LoginView?
    public let game: GameHud?
    public let menu: PauseMenuView?
    /// The settings (Auftrag 35).
    public let settings: SettingsView?
    public let stats: StatsView?
    public let research: ResearchView?
    public let market: MarketView?
    /// The news center (#22) with the village's quests (#25).
    public let news: NewsView?
    /// The encyclopedia page; kept while closed so the page survives.
    public let help: HelpView?
    public let victory: VictoryView?
}

public struct HelpView: Codable, Equatable, Sendable {
    public let url: String
    public let open: Bool
    public let close: CoreButton
    /// "Encyclopedia".
    public let title: String
    /// Label of the link that opens the page in Safari.
    public let external: String
    /// Shown when the page cannot load: "The encyclopedia needs a connection." (#108).
    public let failText: String
}

public struct VictoryView: Codable, Equatable, Sendable {
    public let title: String
    public let text: String
    public let close: CoreButton
}

/// Menu bar items (Mac Catalyst): buttons of the screens, enabled where they work.
public struct CommandsView: Codable, Equatable, Sendable {
    public let newGame: CoreButton
    public let save: CoreButton
    public let load: CoreButton
    public let encyclopedia: CoreButton
    public let pause: CoreButton
    /// "Settings…" (⌘,, Auftrag 35).
    public let settings: CoreButton
}
