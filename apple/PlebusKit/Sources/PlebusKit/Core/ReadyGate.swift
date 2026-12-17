import Foundation

/// Waits for a number of background jobs (e.g. the shore bitmaps of a new map) and calls `onReady`
/// once, when the last one is done or after `timeout` seconds, whichever comes first. A new
/// `start` drops the old round: late jobs of an older map do not count.
public final class ReadyGate {
    public var onReady: () -> Void = {}

    private let scheduler: Scheduler
    private let timeout: Double
    private var pending = 0
    private var round = 0
    private var open = true
    private var timer: Cancellable?

    public init(timeout: Double, scheduler: Scheduler = MainQueueScheduler()) {
        self.timeout = timeout
        self.scheduler = scheduler
    }

    /// The gate is open (ready) now.
    public var isReady: Bool { open }

    /// A new round of `jobs`; returns its number for `done`. With no jobs it opens on the next turn.
    @discardableResult
    public func start(jobs: Int) -> Int {
        round += 1
        pending = jobs
        open = false
        timer?.cancel()
        let current = round
        timer = scheduler.after(seconds: jobs == 0 ? 0 : timeout) { [weak self] in
            guard let self, self.round == current else { return }
            self.finish()
        }
        return current
    }

    /// One job of round `round` is done.
    public func done(round: Int) {
        guard round == self.round, !open else { return }
        pending -= 1
        if pending <= 0 { finish() }
    }

    private func finish() {
        guard !open else { return }
        open = true
        timer?.cancel()
        timer = nil
        onReady()
    }
}
