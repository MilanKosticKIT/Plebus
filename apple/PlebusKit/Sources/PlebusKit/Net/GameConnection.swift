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
///
/// Beyond the browser (#102): no tries while the network is gone (`setReachable`), at once when
/// it is back; a socket that does not open within `openTimeout` is given up; and while a game
/// is watched (`watching`, the server sends its state 5× a second) a socket that stays silent
/// for `silenceTimeout` counts as dead.
public final class GameConnection {
    /// Close code "Service Restart": the server is being replaced, e.g. by a deploy.
    static let serviceRestart = 1012
    /// Close code the browser reports for a connection that died without a close frame.
    static let abnormal = 1006
    /// Seconds a new socket may take to open (URLSession's own timeout is much longer).
    public static let openTimeout = 10.0
    /// Seconds without a message, while watching a game, before the socket counts as dead.
    public static let silenceTimeout = 15.0
    /// How often silence is checked.
    static let silenceCheck = 5.0

    public var onMessage: (String) -> Void = { _ in }
    public var onStatus: (Bool) -> Void = { _ in }
    public var onLost: () -> Void = {}
    /// Size of every message in characters (nerd mode).
    public var onRaw: (Int) -> Void = { _ in }
    /// Seconds until the next try, whenever one is planned (the offline banner's countdown).
    public var onRetry: (Double) -> Void = { _ in }
    /// A game is watched, so messages come several times a second (set by the driver).
    public var watching = false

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
    private var reachable = true
    /// Gives up a socket that does not open in time.
    private var openTimer: Cancellable?
    /// Checks for silence while open.
    private var aliveTimer: Cancellable?
    private var heard = false
    private var silentFor = 0.0

    /// Open and not closed yet.
    public var isOpen: Bool { open }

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
            self.openTimer?.cancel()
            self.openTimer = nil
            self.startAliveChecks()
            self.onStatus(true)
        }
        ws.onText = { [weak self, weak ws] text in
            guard let self, let ws, ws === self.socket else { return }
            self.heard = true
            self.onRaw(text.count)
            self.onMessage(text)
        }
        ws.onClose = { [weak self, weak ws] code in
            guard let self, let ws, ws === self.socket else { return }
            self.lost(code: code)
        }
        openTimer?.cancel()
        openTimer = scheduler.after(seconds: Self.openTimeout) { [weak self, weak ws] in
            guard let self, let ws, ws === self.socket, !self.open else { return }
            self.giveUp(ws)
        }
        ws.connect(to: url)
    }

    /// The socket closed (or was given up): tell the owner and plan the next try.
    private func lost(code: Int) {
        openTimer?.cancel()
        openTimer = nil
        aliveTimer?.cancel()
        aliveTimer = nil
        open = false
        onLost()
        onStatus(false)
        retry(restart: code == Self.serviceRestart)
    }

    /// Closes a socket that hangs; its own late close event is ignored (it is no longer `socket`).
    private func giveUp(_ ws: WebSocketTransport) {
        socket = nil
        ws.close()
        lost(code: Self.abnormal)
    }

    private func startAliveChecks() {
        heard = false
        silentFor = 0
        aliveTimer?.cancel()
        aliveTimer = scheduler.after(seconds: Self.silenceCheck) { [weak self] in self?.checkAlive() }
    }

    private func checkAlive() {
        guard open, let ws = socket else { return }
        silentFor = heard || !watching ? 0 : silentFor + Self.silenceCheck
        heard = false
        if silentFor >= Self.silenceTimeout { return giveUp(ws) }
        aliveTimer = scheduler.after(seconds: Self.silenceCheck) { [weak self] in self?.checkAlive() }
    }

    private func retry(restart: Bool) {
        waiting = true
        // In the background or without a network: no tries until that changes.
        guard active, reachable else { return }
        let delay = Backoff.reconnectDelay(attempt: attempt, restart: restart, random: random)
        attempt += 1
        timer = scheduler.after(seconds: delay / 1000) { [weak self] in self?.connect() }
        onRetry(delay / 1000)
    }

    /// Dropped while not open, like the browser.
    public func send(_ json: String) {
        guard open else { return }
        socket?.send(json)
    }

    /// Scene phase: inactive stops retrying, active reconnects at once if it was waiting.
    public func setActive(_ isActive: Bool) {
        active = isActive
        if isActive, reachable, waiting { connect() }
    }

    /// The network path (NWPathMonitor): gone stops trying, back tries at once if it was waiting.
    public func setReachable(_ isReachable: Bool) {
        guard isReachable != reachable else { return }
        reachable = isReachable
        if !isReachable {
            timer?.cancel()
            timer = nil
        } else if active, waiting {
            connect()
        }
    }

    /// Closes for good (e.g. switching servers); no reconnect.
    public func close() {
        timer?.cancel()
        timer = nil
        openTimer?.cancel()
        openTimer = nil
        aliveTimer?.cancel()
        aliveTimer = nil
        waiting = false
        let ws = socket
        socket = nil
        open = false
        ws?.close()
    }
}
