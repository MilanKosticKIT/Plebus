import Foundation
import JavaScriptCore
import PlebusKit

/// The game server for offline play (#108): `plebus-server.js` (the real lobby and game server)
/// in its own `JSContext`, apart from the core's. Strings and numbers in, JSON out, like
/// JSCoreBridge. Use from the main thread only.
final class JSLocalServer: LocalServerBridge {
    private let context: JSContext
    private var server: JSValue?
    private var lastException: String?

    init() throws {
        guard let context = JSContext() else { throw CoreError("JavaScriptCore is not available") }
        self.context = context
        context.exceptionHandler = { [weak self] _, exception in
            let message = exception?.toString() ?? "unknown error"
            let stack = exception?.objectForKeyedSubscript("stack")?.toString() ?? ""
            let text = stack.isEmpty ? message : "\(message)\n\(stack)"
            Log.server.error("exception: \(text, privacy: .public)")
            self?.lastException = text
        }
        guard let url = Bundle.main.url(forResource: "plebus-server", withExtension: "js") else {
            throw CoreError("plebus-server.js is missing from the app bundle (run npm run build:core)")
        }
        let source = try String(contentsOf: url, encoding: .utf8)
        context.evaluateScript(source, withSourceURL: url)
        try check()
        let server = context.objectForKeyedSubscript("PlebusLocalServer")
        guard let server, !server.isUndefined else { throw CoreError("plebus-server.js did not define PlebusLocalServer") }
        self.server = server
    }

    private func check() throws {
        if let text = lastException {
            lastException = nil
            throw CoreError(text)
        }
    }

    @discardableResult
    private func call(_ name: String, _ args: [Any] = []) throws -> JSValue? {
        guard let server else { throw CoreError("local server not loaded") }
        lastException = nil
        let result = Measure.run("server.\(name)") { server.invokeMethod(name, withArguments: args) }
        try check()
        return result
    }

    func create(_ initJSON: String) throws {
        try call("create", [initJSON])
    }

    func connect() throws -> Int {
        Int(try call("connect")?.toInt32() ?? 0)
    }

    func message(client: Int, raw: String) throws {
        try call("message", [client, raw])
    }

    func disconnect(client: Int) throws {
        try call("disconnect", [client])
    }

    func tick(dtMs: Double, nowMs: Double) throws {
        try call("tick", [dtMs, nowMs])
    }

    func saveAll() throws {
        try call("saveAll")
    }

    func drain() throws -> LocalDrain {
        guard let text = try call("drain")?.toString() else { return LocalDrain() }
        return try CoreJSON.decode(LocalDrain.self, text)
    }
}
