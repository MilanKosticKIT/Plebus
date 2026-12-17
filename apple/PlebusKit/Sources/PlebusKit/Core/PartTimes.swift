import Foundation

/// Rolling averages of measured parts (#103): how long each core call, decoding and map part
/// took, averaged over the last `window` seconds, for nerd mode (`nerdClient.parts`).
public final class PartTimes {
    public let window: Double
    private var samples: [String: [(at: Double, ms: Double)]] = [:]

    public init(window: Double = 2) {
        self.window = window
    }

    /// One measurement of `part` at `now` (seconds, monotonic).
    public func record(_ part: String, ms: Double, now: Double) {
        samples[part, default: []].append((now, ms))
        drop(part, now: now)
    }

    /// Average ms per part over the window; parts without samples in it are left out.
    public func averages(now: Double) -> [String: Double] {
        var out: [String: Double] = [:]
        for part in Array(samples.keys) {
            drop(part, now: now)
            guard let list = samples[part], !list.isEmpty else {
                samples[part] = nil
                continue
            }
            out[part] = list.reduce(0) { $0 + $1.ms } / Double(list.count)
        }
        return out
    }

    private func drop(_ part: String, now: Double) {
        guard var list = samples[part] else { return }
        let cut = list.firstIndex { now - $0.at <= window } ?? list.count
        if cut > 0 {
            list.removeFirst(cut)
            samples[part] = list
        }
    }
}
