import Foundation

public struct StatsRow: Codable, Equatable, Identifiable, Sendable {
    public let resource: String
    public let name: String
    public let stock: String
    public let cap: String?
    public let full: Bool
    public let made: String
    public let used: String
    public let net: String
    public let netTone: Tone?
    public var id: String { resource }
}

public struct StatsView: Codable, Equatable, Sendable {
    public struct Status: Codable, Equatable, Sendable {
        public let text: String
        public let tone: Tone
    }

    public struct BuildingCount: Codable, Equatable, Sendable {
        public let type: String
        public let count: String
        public let name: String
        public let level: String
        public let title: String
    }

    public struct Reserves: Codable, Equatable, Sendable {
        public struct Good: Codable, Equatable, Sendable {
            public let resource: String
            public let name: String
            public let value: String
        }

        public let title: String
        public let hint: String
        public let goods: [Good]
    }

    public let title: String
    public let players: [CoreButton]
    public let residents: Int
    /// "residents", after the bold count.
    public let residentsLabel: String
    public let status: [Status]
    public let columns: [String]
    public let rows: [StatsRow]
    public let buildingsTitle: String
    public let buildings: [BuildingCount]
    public let buildingsEmpty: String
    public let reserves: Reserves?
    public let hint: String
    public let close: CoreButton
}
