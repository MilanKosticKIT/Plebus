import Foundation

public enum Tone: String, TolerantEnum {
    case good, bad, muted, accent, unknown
}

/// One piece of rich text (`Part` in view.ts). Decoded by which key is present.
public enum Part: Codable, Equatable, Sendable {
    case text(String, bold: Bool, tone: Tone?)
    case good(String)
    case building(String, level: Int)
    case people
    case dot(String)
    case countdown(Countdown)
    case key(String)
    case unknown

    public struct Countdown: Codable, Equatable, Sendable {
        public let untilMs: Double
        public let at: Double
        public let pace: Double

        public init(untilMs: Double, at: Double, pace: Double) {
            self.untilMs = untilMs
            self.at = at
            self.pace = pace
        }

        /// Seconds left at `now`: `ceil(max(0, untilMs − (now − at) · pace) / 1000)` (ui.ts seconds).
        public func seconds(now: Double) -> Int {
            Int((max(0, untilMs - (now - at) * pace) / 1000).rounded(.up))
        }
    }

    private enum Keys: String, CodingKey {
        case text, bold, tone, good, building, level, people, dot, countdown, key
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        if let t = try c.decodeIfPresent(String.self, forKey: .text) {
            self = .text(t, bold: try c.decodeIfPresent(Bool.self, forKey: .bold) ?? false, tone: try c.decodeIfPresent(Tone.self, forKey: .tone))
        } else if let g = try c.decodeIfPresent(String.self, forKey: .good) {
            self = .good(g)
        } else if let b = try c.decodeIfPresent(String.self, forKey: .building) {
            self = .building(b, level: try c.decode(Int.self, forKey: .level))
        } else if c.contains(.people) {
            self = .people
        } else if let d = try c.decodeIfPresent(String.self, forKey: .dot) {
            self = .dot(d)
        } else if let cd = try c.decodeIfPresent(Countdown.self, forKey: .countdown) {
            self = .countdown(cd)
        } else if let k = try c.decodeIfPresent(String.self, forKey: .key) {
            self = .key(k)
        } else {
            self = .unknown
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        switch self {
        case .text(let t, let bold, let tone):
            try c.encode(t, forKey: .text)
            if bold { try c.encode(true, forKey: .bold) }
            try c.encodeIfPresent(tone, forKey: .tone)
        case .good(let g): try c.encode(g, forKey: .good)
        case .building(let b, let level):
            try c.encode(b, forKey: .building)
            try c.encode(level, forKey: .level)
        case .people: try c.encode(true, forKey: .people)
        case .dot(let d): try c.encode(d, forKey: .dot)
        case .countdown(let cd): try c.encode(cd, forKey: .countdown)
        case .key(let k): try c.encode(k, forKey: .key)
        case .unknown: break
        }
    }
}

public typealias Rich = [Part]

extension Array where Element == Part {
    /// The text without icons (icons as their names in brackets), e.g. for accessibility.
    public func plainText(now: Double = 0) -> String {
        map { part -> String in
            switch part {
            case .text(let t, _, _): return t
            case .good(let g): return g
            case .building(let b, _): return b
            case .people: return "residents"
            case .dot: return ""
            case .countdown(let cd): return String(cd.seconds(now: now))
            case .key, .unknown: return ""
            }
        }.joined()
    }
}

public enum ButtonTone: String, TolerantEnum {
    case primary, danger, action, primaryAction, unknown
}

/// Every button carries the complete event it sends (`model.send(button.action)`).
public struct CoreButton: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let label: Rich
    public let enabled: Bool
    public let tone: ButtonTone?
    public let action: JSONValue
    /// The VoiceOver label when the visible one is only icons or numbers (#100).
    public let a11y: String?

    /// What VoiceOver says: the core's `a11y`, else the label as text.
    public var spokenLabel: String { a11y ?? label.plainText() }
}

public struct Row: Codable, Equatable, Sendable {
    public let label: String
    public let value: Rich
}

public struct Toast: Codable, Equatable, Identifiable, Sendable {
    public enum Kind: String, TolerantEnum { case error, info, unknown }
    public let id: Int
    public let text: String
    public let kind: Kind
    public let until: Double
}

/// A building picture at a level, `{ building, level }`.
public struct BuildingIcon: Codable, Equatable, Sendable {
    public let building: String
    public let level: Int
}

public struct ArtCell: Codable, Equatable, Hashable, Sendable {
    public let file: String
    public let col: Int
    public let row: Int

    public init(file: String, col: Int, row: Int) {
        self.file = file
        self.col = col
        self.row = row
    }
}
