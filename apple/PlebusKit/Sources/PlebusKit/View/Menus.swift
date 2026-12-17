import Foundation

public struct GameEntry: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let title: String
    public let date: String
    public let meta: Rich
    public let open: CoreButton
}

public struct MainMenuView: Codable, Equatable, Sendable {
    public let title: String
    public let subtitle: String
    public let `continue`: CoreButton?
    public let current: Rich
    public let gamesTitle: String
    public let games: [GameEntry]
    public let newGame: CoreButton
    public let loadGame: CoreButton
    public let encyclopedia: CoreButton
    /// "Play offline" on a server, "Play online" on the app's own server (#108).
    public let mode: CoreButton
    /// "Settings" (Auftrag 35).
    public let settings: CoreButton
    public let version: String
}

public struct SegmentOption: Codable, Equatable, Sendable {
    public let label: String
    public let small: String?
    public let selected: Bool
    public let action: JSONValue
}

public struct SegmentGroup: Codable, Equatable, Identifiable, Sendable {
    public let key: String
    public let label: String
    public let options: [SegmentOption]
    public var id: String { key }
}

public struct MapPreview: Codable, Equatable, Sendable {
    public let width: Int
    public let height: Int
    /// One character per cell (`g f s o m`).
    public let tiles: String
    public let key: String
}

public struct NewGameView: Codable, Equatable, Sendable {
    public let title: String
    public let groups: [SegmentGroup]
    public let seedLabel: String
    public let seed: String
    public let randomSeed: CoreButton
    public let hint: String
    public let preview: MapPreview
    /// Accessibility label of the preview.
    public let previewLabel: String
    /// Terrain code → "#rrggbb".
    public let colors: [String: String]
    public let sizeText: String
    public let back: CoreButton
    public let start: CoreButton
}

public struct SaveEntry: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let name: String
    public let date: String
    public let meta: Rich
    public let load: CoreButton
}

public struct LoadView: Codable, Equatable, Sendable {
    public let title: String
    public let loading: Bool
    public let empty: String
    public let saves: [SaveEntry]
    public let back: CoreButton
}

public struct ColorSwatch: Codable, Equatable, Sendable {
    public let color: String
    /// Accessibility label, "Colour red".
    public let label: String
    public let selected: Bool
    public let enabled: Bool
    public let action: JSONValue
}

public struct LoginView: Codable, Equatable, Sendable {
    public let title: String
    public let game: Rich
    public let continueAs: [CoreButton]
    public let nameLabel: String
    public let name: String
    public let namePlaceholder: String
    public let nameMax: Int
    public let colorLabel: String
    public let colors: [ColorSwatch]
    public let error: String
    public let join: CoreButton
    public let back: CoreButton
}

public struct PauseMenuView: Codable, Equatable, Sendable {
    public struct Control: Codable, Equatable, Sendable {
        public let term: String
        public let text: String
    }

    public let title: String
    public let saveTitle: String
    public let saveName: String
    public let saveMax: Int
    public let save: CoreButton
    public let controlsTitle: String
    public let controls: [Control]
    public let encyclopedia: CoreButton
    /// "Settings" (Auftrag 35): nerd mode, sound, frame rate and renderer moved there.
    public let settings: CoreButton
    public let loadGame: CoreButton
    public let mainMenu: CoreButton
    public let hint: String
    public let endGame: CoreButton
    /// Shown in an alert before `endGame` is sent (the browser's confirm()).
    public let endGameConfirm: String
    public let close: CoreButton
    public let version: String
}

/// The settings (app only, Auftrag 35, view.ts `SettingsView`).
public struct SettingsView: Codable, Equatable, Sendable {
    public let title: String
    /// "Interface size": 75 % … 200 %.
    public let uiScale: SegmentGroup
    /// The map's frame rate: 30, 60 or 120 fps.
    public let fps: SegmentGroup
    /// "Sound: on" / "Sound: off" (#37).
    public let sound: CoreButton
    public let nerd: CoreButton
    /// Nerd mode only (#99): "Map renderer", 2D or 3D (prototype).
    public let renderer: SegmentGroup?
    /// "Done".
    public let close: CoreButton
}
