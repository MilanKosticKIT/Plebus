import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// One WebSocket. `GameConnection` makes a new one per try, like the browser's `new WebSocket`.
public protocol WebSocketTransport: AnyObject {
    var onOpen: (() -> Void)? { get set }
    var onText: ((String) -> Void)? { get set }
    /// Called once, with the close code (1006 when unknown).
    var onClose: ((_ code: Int) -> Void)? { get set }
    func connect(to url: URL)
    func send(_ text: String)
    func close()
}

/// `WebSocketTransport` with `URLSessionWebSocketTask`. Callbacks arrive on the main queue.
public final class URLSessionWebSocketTransport: NSObject, WebSocketTransport, URLSessionWebSocketDelegate, @unchecked Sendable {
    public var onOpen: (() -> Void)?
    public var onText: ((String) -> Void)?
    public var onClose: ((_ code: Int) -> Void)?

    private var session: URLSession?
    private var task: URLSessionWebSocketTask?
    private var closed = false

    public override init() {}

    public func connect(to url: URL) {
        let session = URLSession(configuration: .default, delegate: self, delegateQueue: .main)
        let task = session.webSocketTask(with: url)
        self.session = session
        self.task = task
        task.resume()
        receive()
    }

    public func send(_ text: String) {
        task?.send(.string(text)) { _ in }
    }

    public func close() {
        task?.cancel(with: .normalClosure, reason: nil)
        finish(code: 1000)
    }

    /// The receive loop: re-armed after every message.
    private func receive() {
        task?.receive { [weak self] result in
            let transport = self
            DispatchQueue.main.async {
                guard let self = transport, !self.closed else { return }
                switch result {
                case .success(.string(let text)):
                    self.onText?(text)
                    self.receive()
                case .success(.data(let data)):
                    self.onText?(String(decoding: data, as: UTF8.self))
                    self.receive()
                case .success:
                    self.receive()
                case .failure:
                    let code = self.task?.closeCode.rawValue ?? 0
                    self.finish(code: code == 0 || code == URLSessionWebSocketTask.CloseCode.invalid.rawValue ? 1006 : code)
                }
            }
        }
    }

    private func finish(code: Int) {
        guard !closed else { return }
        closed = true
        session?.invalidateAndCancel()
        onClose?(code)
    }

    public func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol protocol: String?) {
        guard !closed else { return }
        onOpen?()
    }

    public func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
        finish(code: closeCode == .invalid ? 1006 : closeCode.rawValue)
    }

    public func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        finish(code: 1006)
    }
}
