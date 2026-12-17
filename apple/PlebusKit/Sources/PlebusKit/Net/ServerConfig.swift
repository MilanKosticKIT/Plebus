import Foundation

public enum ServerChoice: String, Codable, CaseIterable, Sendable {
    /// `offline`: the app's own server (#108), the real lobby in a second JavaScriptCore context.
    case prod, dev, offline

    /// A server on the internet.
    public var isOnline: Bool { self != .offline }
}

public enum ServerConfig {
    static func host(_ c: ServerChoice) -> String {
        switch c {
        // The encyclopedia of the app's own server is the website's, when there is a connection.
        case .prod, .offline: return "plebus.milan-kostic.ch"
        case .dev: return "plebus-dev.milan-kostic.ch"
        }
    }

    /// The game server's WebSocket.
    public static func url(_ c: ServerChoice) -> URL {
        // Never dialled: LocalServerTransport ignores the URL.
        if c == .offline { return URL(string: "plebus-local://app/ws")! }
        return URL(string: "wss://\(host(c))/ws")!
    }

    /// The encyclopedia's base, as the core's `manualBase` ("https://…/manual/").
    public static func manualBase(_ c: ServerChoice) -> String {
        "https://\(host(c))/manual/"
    }

    /// An encyclopedia page (`index.html` without a page).
    public static func encyclopedia(_ c: ServerChoice, page: String? = nil) -> URL {
        URL(string: manualBase(c) + (page ?? "index.html"))!
    }
}
