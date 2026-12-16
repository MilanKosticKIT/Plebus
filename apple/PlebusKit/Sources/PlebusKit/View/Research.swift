import Foundation

public struct TechCard: Codable, Equatable, Identifiable, Sendable {
    public enum State: String, TolerantEnum { case done, open, locked, unknown }
    public let id: String
    public let name: String
    public let icon: BuildingIcon
    public let state: State
    public let stateText: String
    public let selected: Bool
    public let action: JSONValue
}

public struct ResearchView: Codable, Equatable, Sendable {
    /// The next library level, or `highest` when the library is at the top.
    public enum Next: Codable, Equatable, Sendable {
        case upgrade(title: String, cost: Rich, text: String, missing: String?, upgrade: CoreButton)
        case highest(title: String)

        private enum Keys: String, CodingKey { case title, cost, text, missing, upgrade, highest }

        public init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Keys.self)
            let title = try c.decode(String.self, forKey: .title)
            if try c.decodeIfPresent(Bool.self, forKey: .highest) == true {
                self = .highest(title: title)
            } else {
                self = .upgrade(
                    title: title,
                    cost: try c.decode(Rich.self, forKey: .cost),
                    text: try c.decode(String.self, forKey: .text),
                    missing: try c.decodeIfPresent(String.self, forKey: .missing),
                    upgrade: try c.decode(CoreButton.self, forKey: .upgrade))
            }
        }

        public func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: Keys.self)
            switch self {
            case .highest(let title):
                try c.encode(title, forKey: .title)
                try c.encode(true, forKey: .highest)
            case .upgrade(let title, let cost, let text, let missing, let upgrade):
                try c.encode(title, forKey: .title)
                try c.encode(cost, forKey: .cost)
                try c.encode(text, forKey: .text)
                try c.encode(missing, forKey: .missing)
                try c.encode(upgrade, forKey: .upgrade)
            }
        }
    }

    public struct Head: Codable, Equatable, Sendable {
        public let icon: BuildingIcon?
        public let title: String
        public let text: String
        public let next: Next?
    }

    public struct Tier: Codable, Equatable, Sendable {
        public enum State: String, TolerantEnum { case current, reached, later, unknown }
        public let label: String
        public let icon: BuildingIcon
        public let lines: [String]
        public let state: State
    }

    public struct Group: Codable, Equatable, Sendable {
        public let title: String
        public let techs: [TechCard]
    }

    public struct Fact: Codable, Equatable, Sendable {
        public let value: Rich
        public let label: String
    }

    public struct Note: Codable, Equatable, Sendable {
        public let text: String
        public let tone: Tone?
    }

    public struct Detail: Codable, Equatable, Sendable {
        public let kicker: String
        public let icon: BuildingIcon
        public let title: String
        public let text: String
        public let facts: [Fact]
        public let requires: Rich
        public let cost: Rich
        public let note: Note?
        public let research: CoreButton
    }

    public let kicker: String
    public let title: String
    public let stock: [Chip]
    public let head: Head
    public let tiers: [Tier]
    public let groups: [Group]
    public let detail: Detail
    public let close: CoreButton
}
