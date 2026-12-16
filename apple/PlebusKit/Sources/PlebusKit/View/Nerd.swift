import Foundation

public enum NerdTone: String, TolerantEnum {
    case bad, warn, unknown
}

public struct NerdRow: Codable, Equatable, Sendable {
    public let label: String
    public let value: String
    public let tone: NerdTone?
}

public struct NerdView: Codable, Equatable, Sendable {
    public struct Table: Codable, Equatable, Sendable {
        public struct Line: Codable, Equatable, Sendable {
            public let cells: [String]
            public let tone: NerdTone?
        }

        public let head: [String]
        public let rows: [Line]
    }

    public struct Section: Codable, Equatable, Sendable {
        public let title: String
        public let rows: [NerdRow]
        public let table: Table?
        public let notes: [String]?
    }

    public let title: String
    public let sections: [Section]
}
