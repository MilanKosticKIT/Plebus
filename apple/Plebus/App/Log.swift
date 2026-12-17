import Foundation
import os
import PlebusKit
import QuartzCore

/// The app's logging (#103): one `Logger` per area, visible in Console.app and Xcode, and the
/// signposter whose intervals show in Instruments under "Points of Interest".
enum Log {
    static let subsystem = Bundle.main.bundleIdentifier ?? "ch.milan-kostic.plebus"
    static let net = Logger(subsystem: subsystem, category: "net")
    static let core = Logger(subsystem: subsystem, category: "core")
    /// The app's own game server for offline play (#108).
    static let server = Logger(subsystem: subsystem, category: "server")
    static let map = Logger(subsystem: subsystem, category: "map")
    static let ui = Logger(subsystem: subsystem, category: "ui")
    static let signposter = OSSignposter(subsystem: subsystem, category: .pointsOfInterest)
}

/// Measures one part: a signpost interval named "part" whose message is the part's name
/// (stable names: `core.server`, `decode.view`, `map.buildings`, …), and a sample for nerd
/// mode's rolling averages. Main thread only (`times` is not locked).
enum Measure {
    static let times = PartTimes()

    static func run<T>(_ part: String, _ work: () throws -> T) rethrows -> T {
        let state = Log.signposter.beginInterval("part", id: Log.signposter.makeSignpostID(), "\(part, privacy: .public)")
        let start = CACurrentMediaTime()
        defer {
            Log.signposter.endInterval("part", state)
            record(part, ms: (CACurrentMediaTime() - start) * 1000)
        }
        return try work()
    }

    /// A part measured elsewhere (e.g. on a background thread), recorded on the main thread.
    static func record(_ part: String, ms: Double) {
        times.record(part, ms: ms, now: CACurrentMediaTime())
    }

    /// Average ms per part over the last 2 s, for `nerdClient.parts`.
    static func averages() -> [String: Double] {
        times.averages(now: CACurrentMediaTime())
    }
}
