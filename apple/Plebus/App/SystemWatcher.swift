import Network
import UIKit

/// What the system says about the device (#102): whether there is a network at all
/// (`NWPathMonitor`) and when memory gets tight. Both arrive on the main thread.
@MainActor
final class SystemWatcher {
    static let shared = SystemWatcher()

    /// The network path is usable (Wi-Fi, cellular, wired) or not.
    var onReachable: ((Bool) -> Void)?
    /// `UIApplication.didReceiveMemoryWarningNotification`.
    var onMemoryWarning: (() -> Void)?
    private(set) var reachable = true
    private let monitor = NWPathMonitor()

    private init() {
        monitor.pathUpdateHandler = { path in
            let ok = path.status == .satisfied
            DispatchQueue.main.async {
                MainActor.assumeIsolated { SystemWatcher.shared.update(reachable: ok) }
            }
        }
        monitor.start(queue: DispatchQueue(label: "plebus.network"))
        NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { SystemWatcher.shared.onMemoryWarning?() }
        }
    }

    private func update(reachable ok: Bool) {
        guard ok != reachable else { return }
        reachable = ok
        onReachable?(ok)
    }
}
