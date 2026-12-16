import Foundation

public enum ServerChoice: String, Codable, CaseIterable, Sendable {
    case prod, dev
}

public enum ServerConfig {
    static func host(_ c: ServerChoice) -> String {
        switch c {
        case .prod: return "plebus.milan-kostic.ch"
        case .dev: return "plebus-dev.milan-kostic.ch"
        }
    }

    /// The game server's WebSocket.
    public static func url(_ c: ServerChoice) -> URL {
        URL(string: "wss://\(host(c))/ws")!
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
