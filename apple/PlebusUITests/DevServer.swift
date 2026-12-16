import Foundation

/// The game as the dev server sends it, read through a second WebSocket like `serverGame()` in
/// tests/ui.mjs. Only `listGames` and `watch`: the test never changes a game through this.
struct ServerGame {
    struct Building {
        let type: String
        let owner: String
        let x: Int
        let y: Int
        let main: Bool
    }

    let width: Int
    let height: Int
    let tiles: [Character]
    let players: [(id: String, name: String)]
    let buildings: [Building]

    func me(_ name: String) -> String? { players.first { $0.name == name }?.id }
}

final class ResultBox: @unchecked Sendable {
    var game: ServerGame?
}

enum DevServer {
    static let url = URL(string: "wss://plebus-dev.milan-kostic.ch/ws")!

    /// The map and state of the game a player named `player` is in.
    static func game(player: String, timeout: TimeInterval = 8) async throws -> ServerGame {
        let task = URLSession.shared.webSocketTask(with: url)
        task.resume()
        defer { task.cancel(with: .normalClosure, reason: nil) }
        try await task.send(.string(#"{"t":"listGames"}"#))
        var map: [String: Any]?
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            let message = try await task.receive()
            guard case .string(let text) = message,
                  let json = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
                  let t = json["t"] as? String else { continue }
            if t == "games", map == nil {
                let games = json["games"] as? [[String: Any]] ?? []
                let mine = games.first { game in
                    (game["players"] as? [[String: Any]] ?? []).contains { ($0["name"] as? String) == player }
                } ?? games.first
                if let id = mine?["id"] as? String {
                    try await task.send(.string(#"{"t":"watch","id":"\#(id)"}"#))
                }
            }
            if t == "map" { map = json }
            if t == "state", let map {
                return ServerGame(
                    width: map["width"] as? Int ?? 0,
                    height: map["height"] as? Int ?? 0,
                    tiles: Array(map["tiles"] as? String ?? ""),
                    players: (json["players"] as? [[String: Any]] ?? []).map { ($0["id"] as? String ?? "", $0["name"] as? String ?? "") },
                    buildings: (json["buildings"] as? [[String: Any]] ?? []).map {
                        ServerGame.Building(type: $0["type"] as? String ?? "", owner: $0["owner"] as? String ?? "", x: $0["x"] as? Int ?? 0, y: $0["y"] as? Int ?? 0, main: $0["main"] as? Bool ?? false)
                    })
            }
        }
        throw NSError(domain: "DevServer", code: 1, userInfo: [NSLocalizedDescriptionKey: "no game state"])
    }

    /// `game(player:)` for synchronous tests: blocks the calling thread until the answer.
    static func gameSync(player: String) -> ServerGame? {
        let box = ResultBox()
        let done = DispatchSemaphore(value: 0)
        Task.detached {
            box.game = try? await game(player: player)
            done.signal()
        }
        done.wait()
        return box.game
    }

    static func buildingCount(player: String) -> Int {
        gameSync(player: player)?.buildings.count ?? -1
    }

    /// A free 2×2 spot in the player's land, kept a cell away from every building (freeSpot()).
    static func freeSpot(in game: ServerGame, player: String) -> (x: Int, y: Int)? {
        guard let me = game.me(player), let base = game.buildings.first(where: { $0.owner == me && $0.main }) else { return nil }
        let others = game.buildings.filter { $0.main && $0.owner != me }
        func buildable(_ x: Int, _ y: Int) -> Bool {
            let c = game.tiles[y * game.width + x]
            return c == "g" || c == "f"
        }
        func taken(_ x: Int, _ y: Int) -> Bool {
            game.buildings.contains { x > $0.x - 3 && x < $0.x + 3 && y > $0.y - 3 && y < $0.y + 3 }
        }
        func dist(_ x: Int, _ y: Int, _ b: ServerGame.Building) -> Double {
            hypot(Double(x - b.x), Double(y - b.y))
        }
        var best: (x: Int, y: Int, d: Double)?
        for y in 0..<(game.height - 1) {
            for x in 0..<(game.width - 1) {
                guard buildable(x, y), buildable(x + 1, y), buildable(x, y + 1), buildable(x + 1, y + 1), !taken(x, y),
                      dist(x, y, base) <= 6, others.allSatisfy({ dist(x, y, $0) > 14 }) else { continue }
                let d = dist(x, y, base)
                if best == nil || d < best!.d { best = (x, y, d) }
            }
        }
        return best.map { ($0.x, $0.y) }
    }
}
