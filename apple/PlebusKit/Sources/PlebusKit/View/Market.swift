import Foundation

public struct MarketGood: Codable, Equatable, Identifiable, Sendable {
    public struct Auto: Codable, Equatable, Sendable {
        public let enabled: Bool
        public let toggle: CoreButton
        public let keep: String
        public let max: String
        public let order: String
        public let up: CoreButton?
        public let note: String?
    }

    public let resource: String
    public let name: String
    public let have: String
    public let open: Bool
    public let later: String?
    public let offer: String
    public let buyPrice: Rich
    public let buy: [CoreButton]
    public let sellPrice: Rich
    public let sell: [CoreButton]
    public let auto: Auto?
    public var id: String { resource }
}

public struct MarketView: Codable, Equatable, Sendable {
    public struct LogLine: Codable, Equatable, Sendable {
        public let ago: String
        public let text: Rich
        public let money: Rich
        public let tone: Tone
    }

    public let title: String
    public let status: Rich
    public let routes: [CoreButton]
    public let goods: [MarketGood]
    public let logTitle: String
    public let totals: Rich?
    public let log: [LogLine]
    public let logEmpty: String
    public let hint: String
    public let close: CoreButton
    public let labels: Labels

    /// market.ts static HTML: titles of stock and offer, auto-sell labels, max placeholder.
    public struct Labels: Codable, Equatable, Sendable {
        public let have: String
        public let offer: String
        public let keep: String
        public let max: String
        public let all: String
    }
}
