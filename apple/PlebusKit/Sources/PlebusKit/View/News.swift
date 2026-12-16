import Foundation

/// news.ts renderNews and renderQuests (#22, #25), view.ts `NewsView`.
public struct NewsView: Codable, Equatable, Sendable {
    public struct Kind: Codable, Equatable, Identifiable, Sendable {
        public var id: String { kind }
        public let kind: String
        public let label: Rich
        public let on: Bool
        public let action: JSONValue
    }

    public let title: String
    /// The village's quests: offers to take or turn down, accepted ones with Deliver.
    public let quests: [QuestCard]
    /// Newest first.
    public let items: [NewsEntry]
    /// Shown when there is nothing at all.
    public let empty: String?
    /// The kinds that can be switched off.
    public let kinds: [Kind]
    public let hint: String
    public let close: CoreButton
}

public struct NewsEntry: Codable, Equatable, Identifiable, Sendable {
    public let id: Int
    public let kind: String
    /// The kind's emoji (ART-FALLBACK until the painted ui-icons atlas exists).
    public let icon: String
    public let text: String
    /// "5 min ago · lapses in 3 min".
    public let small: String
    public let unread: Bool
    /// Centre the map on the place and select what stands there.
    public let show: CoreButton?
}

public struct QuestCard: Codable, Equatable, Identifiable, Sendable {
    public let id: Int
    public let icon: String
    public let text: Rich
    public let small: Rich
    /// Delivered share of an accepted quest, 0…1; nil for an offer.
    public let progress: Double?
    public let buttons: [CoreButton]
}
