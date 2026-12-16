import Foundation

/// How long to wait before reconnecting (client/src/backoff.ts): 1 s, 2 s, 4 s … at most 30 s,
/// each ± 20 %. When the server said it restarts (close code 1012), the first try waits 3 s.
public enum Backoff {
    public static let minMs = 1_000.0
    public static let maxMs = 30_000.0
    public static let restartWaitMs = 3_000.0
    static let jitter = 0.2

    /// Milliseconds before try number `attempt` (0 = first try after a loss).
    public static func reconnectDelay(attempt: Int, restart: Bool = false, random: () -> Double = { Double.random(in: 0..<1) }) -> Double {
        let base = restart && attempt == 0 ? restartWaitMs : min(maxMs, minMs * pow(2, Double(attempt)))
        return min(maxMs, base * (1 - jitter + 2 * jitter * random())).rounded()
    }
}
