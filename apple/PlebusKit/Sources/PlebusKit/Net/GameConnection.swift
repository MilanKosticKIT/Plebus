import Foundation

public protocol Cancellable: AnyObject {
    func cancel()
}

/// Timers, injectable so tests run without waiting.
public protocol Scheduler: AnyObject {
    func after(seconds: Double, _ work: @escaping () -> Void) -> Cancellable
}

/// The default scheduler: `DispatchQueue.main.asyncAfter`.
public final class MainQueueScheduler: Scheduler {
    final class Item: Cancellable {
        let work: DispatchWorkItem
        init(_ work: DispatchWorkItem) { self.work = work }
        func cancel() { work.cancel() }
    }

    public init() {}

    public func after(seconds: Double, _ work: @escaping () -> Void) -> Cancellable {
        let item = DispatchWorkItem(block: work)
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: item)
        return Item(item)
    }
}

/// WebSocket to the game server that reconnects on its own (port of client/src/net.ts
/// `Connection`). In the background (`setActive(false)`) it does not try; it tries at once when
/// the app is active again — the browser's `document.hidden` logic.
public final class GameConnection {
    /// Close code "Service Restart": the server is being replaced, e.g. by a deploy.
    static let serviceRestart = 1012

    public var onMessage: (String) -> Void = { _ in }
    public var onStatus: (Bool) -> Void = { _ in }
    public var onLost: () -> Void = {}
    /// Size of every message in characters (nerd mode).
    public var onRaw: (Int) -> Void = { _ in }

    private let url: URL
    private let makeTransport: () -> WebSocketTransport
    private let scheduler: Scheduler
    private let random: () -> Double
    private var socket: WebSocketTransport?
    private var open = false
    /// Failed tries since the last successful connection.
    private var attempt = 0
    private var timer: Cancellable?
    /// Waiting to reconnect: by timer, or for the app to come back.
    private var waiting = false
    private var active = true

    public init(url: URL, makeTransport: @escaping () -> WebSocketTransport, scheduler: Scheduler = MainQueueScheduler(), random: @escaping () -> Double = { Double.random(in: 0..<1) }) {
        self.url = url
        self.makeTransport = makeTransport
        self.scheduler = scheduler
        self.random = random
    }

    public func connect() {
        timer?.cancel()
        timer = nil
        waiting = false
        let ws = makeTransport()
        socket = ws
        open = false
        ws.onOpen = { [weak self, weak ws] in
            guard let self, let ws, ws === self.socket else { return }
            self.open = true
            self.attempt = 0
            self.onStatus(true)
        }
        ws.onText = { [weak self, weak ws] text in
            guard let self, let ws, ws === self.socket else { return }
            self.onRaw(text.count)
            self.onMessage(text)
        }
        ws.onClose = { [weak self, weak ws] code in
            guard let self, let ws, ws === self.socket else { return }
            self.open = false
            self.onLost()
            self.onStatus(false)
            self.retry(restart: code == Self.serviceRestart)
        }
        ws.connect(to: url)
    }

    private func retry(restart: Bool) {
        waiting = true
        // In the background: no tries until the app is active again.
        guard active else { return }
        let delay = Backoff.reconnectDelay(attempt: attempt, restart: restart, random: random)
        attempt += 1
        timer = scheduler.after(seconds: delay / 1000) { [weak self] in self?.connect() }
    }

    /// Dropped while not open, like the browser.
    public func send(_ json: String) {
        guard open else { return }
        socket?.send(json)
    }

    /// Scene phase: inactive stops retrying, active reconnects at once if it was waiting.
    public func setActive(_ isActive: Bool) {
        active = isActive
        if isActive, waiting { connect() }
    }

    /// Closes for good (e.g. switching servers); no reconnect.
    public func close() {
        timer?.cancel()
        timer = nil
        waiting = false
        let ws = socket
        socket = nil
        open = false
        ws?.close()
    }
}
