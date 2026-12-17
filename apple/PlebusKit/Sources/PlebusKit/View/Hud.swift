import Foundation

public struct Chip: Codable, Equatable, Sendable {
    public let icon: Part
    public let amount: String
    public let cap: String?
    public let full: Bool
    public let title: String
}

public struct GoodGroup: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let name: String
    public let open: Bool
    public let full: Bool
    public let head: Chip
    public let chips: [Chip]
    public let toggle: CoreButton
    /// Accessibility value of the head chip: "open" or "closed".
    public let state: String
}

public struct SpeedView: Codable, Equatable, Sendable {
    public struct Option: Codable, Equatable, Sendable {
        public let label: String
        /// The browser's tooltip, "Speed 2×".
        public let title: String
        /// The spoken label, "Speed 2 times" (#100); optional for older cores.
        public let a11y: String?
        public let active: Bool
        public let action: JSONValue
    }

    public let paused: Bool
    public let pause: CoreButton
    public let canPause: Bool
    public let options: [Option]
}

public struct TopBarView: Codable, Equatable, Sendable {
    public let me: CoreButton
    public let money: Chip
    public let groups: [GoodGroup]
    public let people: Chip
    public let players: [CoreButton]
    public let speed: SpeedView
    /// The news center's bell (#22) and its unread count ("3", "9+"), nil without unread news.
    public let news: CoreButton
    public let newsCount: String?
    public let stats: CoreButton
    public let menu: CoreButton
}

public struct BuildTab: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let key: String
    public let name: String
    public let icon: BuildingIcon
    public let active: Bool
    public let open: Bool
    public let action: JSONValue
}

public struct BuildBarView: Codable, Equatable, Sendable {
    public let open: Bool
    public let toggle: CoreButton
    public let tabs: [BuildTab]
}

public struct BuildCard: Codable, Equatable, Identifiable, Sendable {
    public let type: String
    public let key: String
    public let name: String
    public let icon: BuildingIcon
    public let cost: Rich
    public let `yield`: Rich
    public let needs: Rich
    public let cap: String
    public let locked: Bool
    public let poor: Bool
    public let active: Bool
    public let action: JSONValue
    public var id: String { type }
}

public struct BuildMenuView: Codable, Equatable, Sendable {
    public struct Info: Codable, Equatable, Sendable {
        public let title: String?
        public let chain: Rich
        public let text: [Rich]
    }

    public let title: String
    public let cards: [BuildCard]
    public let info: Info
}

public struct PanelView: Codable, Equatable, Sendable {
    public struct Owner: Codable, Equatable, Sendable {
        public let name: String
        public let color: String
        public let you: Bool
        /// The shown text: the name, plus " (you)" on my buildings.
        public let label: String
    }

    public let title: String
    public let type: String
    public let level: Int
    public let help: CoreButton
    public let owner: Owner
    public let rows: [Row]
    public let actions: [CoreButton]
}

public struct PlacingPill: Codable, Equatable, Sendable {
    public let type: String
    public let what: Rich
    public let cost: Rich
    public let stop: CoreButton
}

public struct ConfirmView: Codable, Equatable, Sendable {
    public let text: String
    public let ok: Bool
    public let cancel: CoreButton
    public let build: CoreButton
}

public struct PauseBanner: Codable, Equatable, Sendable {
    public let text: Rich
    public let resume: CoreButton?
}

public struct TipView: Codable, Equatable, Sendable {
    public let text: String
    public let x: Int
    public let y: Int
}

public struct ZoomView: Codable, Equatable, Sendable {
    public let home: CoreButton
    /// Labels of the local zoom buttons.
    public let zoomIn: String
    public let zoomOut: String
}

public struct GameHud: Codable, Equatable, Sendable {
    public let topBar: TopBarView
    public let buildBar: BuildBarView
    public let buildMenu: BuildMenuView?
    public let placingPill: PlacingPill?
    public let confirm: ConfirmView?
    public let panel: PanelView?
    public let pauseBanner: PauseBanner?
    public let tip: TipView?
    public let nerd: NerdView?
    public let zoom: ZoomView
    /// Accessibility label of the map.
    public let mapLabel: String
}
