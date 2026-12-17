import Foundation

public enum Haptic: String, TolerantEnum {
    case light, success, warning, error, unknown
}

public struct KnownSession: Codable, Equatable, Sendable {
    public let token: String
    public let name: String
    public let gameId: String?

    public init(token: String, name: String, gameId: String? = nil) {
        self.token = token
        self.name = name
        self.gameId = gameId
    }
}

public struct CurrentSession: Codable, Equatable, Sendable {
    public let token: String
    public let gameId: String?

    public init(token: String, gameId: String?) {
        self.token = token
        self.gameId = gameId
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(token, forKey: .token)
        try c.encode(gameId, forKey: .gameId) // explicit null, like the core
    }
}

/// What the core wants persisted (view.ts `StoreOp`).
public enum StoreOp: Codable, Equatable, Sendable {
    case known([KnownSession])
    case current(CurrentSession?)
    case nerd(Bool)
    case fps(Int)
    case renderer(String)
    case buildBarOpen(Bool)
    /// Sound on (#37).
    case sound(Bool)
    /// Interface size (Auftrag 35).
    case uiScale(Double)
    case unknown(String)

    private enum Keys: String, CodingKey { case set, value }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        let set = try c.decode(String.self, forKey: .set)
        switch set {
        case "known": self = .known(try c.decode([KnownSession].self, forKey: .value))
        case "current": self = .current(try c.decodeIfPresent(CurrentSession.self, forKey: .value))
        case "nerd": self = .nerd(try c.decode(Bool.self, forKey: .value))
        case "fps": self = .fps(try c.decode(Int.self, forKey: .value))
        case "renderer": self = .renderer(try c.decode(String.self, forKey: .value))
        case "buildBarOpen": self = .buildBarOpen(try c.decode(Bool.self, forKey: .value))
        case "sound": self = .sound(try c.decode(Bool.self, forKey: .value))
        case "uiScale": self = .uiScale(try c.decode(Double.self, forKey: .value))
        default: self = .unknown(set)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        switch self {
        case .known(let v): try c.encode("known", forKey: .set); try c.encode(v, forKey: .value)
        case .current(let v): try c.encode("current", forKey: .set); try c.encode(v, forKey: .value)
        case .nerd(let v): try c.encode("nerd", forKey: .set); try c.encode(v, forKey: .value)
        case .fps(let v): try c.encode("fps", forKey: .set); try c.encode(v, forKey: .value)
        case .renderer(let v): try c.encode("renderer", forKey: .set); try c.encode(v, forKey: .value)
        case .buildBarOpen(let v): try c.encode("buildBarOpen", forKey: .set); try c.encode(v, forKey: .value)
        case .sound(let v): try c.encode("sound", forKey: .set); try c.encode(v, forKey: .value)
        case .uiScale(let v): try c.encode("uiScale", forKey: .set); try c.encode(v, forKey: .value)
        case .unknown(let s): try c.encode(s, forKey: .set)
        }
    }
}

public struct OpenURL: Codable, Equatable, Sendable {
    public let url: String
}

public struct CameraCommand: Codable, Equatable, Sendable {
    public struct Cell: Codable, Equatable, Sendable {
        public let x: Double
        public let y: Double
    }

    public let centerOn: Cell?
    public let zoomBy: Double?
    /// Counts up per command, so the same command twice is still two commands.
    public let seq: Int
}

/// The core asks to switch servers (#108): to the app's own, or back online.
public enum ServerSwitch: String, TolerantEnum {
    case offline, online, unknown
}

/// The result of every core call (view.ts `Output`).
public struct CoreOutput: Codable, Equatable, Sendable {
    /// Client messages to send over the socket, as they are.
    public let send: [JSONValue]
    public let store: [StoreOp]
    public let haptic: Haptic?
    public let open: OpenURL?
    public let camera: CameraCommand?
    public let viewChanged: Bool
    public let sceneChanged: Bool
    public let terrainChanged: Bool
    /// The new view and scene delta, inlined by the bundle entry so one JS call is enough
    /// (#103); nil from older bundles and fakes, then the driver calls `view()`/`scene()`.
    public let view: AppView?
    public let scene: SceneView?
    /// Switch servers (#108); nil from older bundles.
    public let server: ServerSwitch?

    public init(send: [JSONValue] = [], store: [StoreOp] = [], haptic: Haptic? = nil, open: OpenURL? = nil, camera: CameraCommand? = nil, viewChanged: Bool = false, sceneChanged: Bool = false, terrainChanged: Bool = false, view: AppView? = nil, scene: SceneView? = nil, server: ServerSwitch? = nil) {
        self.send = send
        self.store = store
        self.haptic = haptic
        self.open = open
        self.camera = camera
        self.viewChanged = viewChanged
        self.sceneChanged = sceneChanged
        self.terrainChanged = terrainChanged
        self.view = view
        self.scene = scene
        self.server = server
    }
}

/// What the app passes to the core's `create` (view.ts `InitData`).
public struct InitData: Codable, Equatable, Sendable {
    public var version: String
    public var known: [KnownSession]
    public var current: CurrentSession?
    public var nerd: Bool
    /// The saved frame rate; nil lets the core choose its default.
    public var fps: Int?
    /// The saved map renderer (#99); nil means 2D.
    public var renderer: String?
    /// A hardware keyboard is connected (iPad with keyboard, Mac).
    public var keyboard: Bool
    public var buildBarOpen: Bool
    public var manualBase: String
    public var randomSeed: Int
    public var epochMs: Double
    public var nowMs: Double
    /// Open this game as soon as the list shows it (App Store screenshots, #101).
    public var openGame: String?
    /// Playing on the app's own server (#108).
    public var local: Bool
    /// The saved sound switch (#37).
    public var sound: Bool
    /// The saved interface size (Auftrag 35); nil = 100 %.
    public var uiScale: Double?

    public init(version: String, known: [KnownSession], current: CurrentSession?, nerd: Bool, fps: Int? = nil, renderer: String? = nil, keyboard: Bool = false, buildBarOpen: Bool, manualBase: String, randomSeed: Int, epochMs: Double, nowMs: Double, local: Bool = false, sound: Bool = false, uiScale: Double? = nil) {
        self.version = version
        self.known = known
        self.current = current
        self.nerd = nerd
        self.fps = fps
        self.renderer = renderer
        self.keyboard = keyboard
        self.buildBarOpen = buildBarOpen
        self.manualBase = manualBase
        self.randomSeed = randomSeed
        self.epochMs = epochMs
        self.nowMs = nowMs
        self.local = local
        self.sound = sound
        self.uiScale = uiScale
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(version, forKey: .version)
        try c.encode(known, forKey: .known)
        try c.encode(current, forKey: .current)
        try c.encode(nerd, forKey: .nerd)
        try c.encodeIfPresent(fps, forKey: .fps)
        try c.encodeIfPresent(renderer, forKey: .renderer)
        try c.encode(keyboard, forKey: .keyboard)
        try c.encode(buildBarOpen, forKey: .buildBarOpen)
        try c.encode(manualBase, forKey: .manualBase)
        try c.encode(randomSeed, forKey: .randomSeed)
        try c.encode(epochMs, forKey: .epochMs)
        try c.encode(nowMs, forKey: .nowMs)
        try c.encodeIfPresent(openGame, forKey: .openGame)
        try c.encode(local, forKey: .local)
        try c.encode(sound, forKey: .sound)
        try c.encodeIfPresent(uiScale, forKey: .uiScale)
    }
}
