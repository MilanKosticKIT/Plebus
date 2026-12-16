import Foundation
import JavaScriptCore
import PlebusKit
import QuartzCore

/// The TypeScript core (`plebus-core.js`) in JavaScriptCore. Every function takes and returns
/// strings and numbers only; objects travel as JSON. Use from the main thread only.
final class JSCoreBridge: CoreBridge {
    private let context: JSContext
    private var core: JSValue?
    /// The last JS exception (message + stack), cleared before every call.
    private var lastException: String?
    /// Duration of the last call, for nerd mode.
    private(set) var lastCallMs: Double = 0

    init() throws {
        guard let context = JSContext() else { throw CoreError("JavaScriptCore is not available") }
        self.context = context
        context.exceptionHandler = { [weak self] _, exception in
            let message = exception?.toString() ?? "unknown error"
            let stack = exception?.objectForKeyedSubscript("stack")?.toString() ?? ""
            let text = stack.isEmpty ? message : "\(message)\n\(stack)"
            print("[core] exception: \(text)")
            self?.lastException = text
        }
        installConsole()
        guard let url = Bundle.main.url(forResource: "plebus-core", withExtension: "js") else {
            throw CoreError("plebus-core.js is missing from the app bundle (run npm run build:core)")
        }
        let source = try String(contentsOf: url, encoding: .utf8)
        context.evaluateScript(source, withSourceURL: url)
        try check()
        let core = context.objectForKeyedSubscript("PlebusCore")
        guard let core, !core.isUndefined else { throw CoreError("plebus-core.js did not define PlebusCore") }
        self.core = core
    }

    private func installConsole() {
        let console = JSValue(newObjectIn: context)
        for level in ["log", "info", "warn", "error", "debug"] {
            let fn: @convention(block) () -> Void = {
                let args = JSContext.currentArguments()?.compactMap { ($0 as? JSValue)?.toString() } ?? []
                print("[core] \(level): \(args.joined(separator: " "))")
            }
            console?.setObject(fn, forKeyedSubscript: level as NSString)
        }
        context.setObject(console, forKeyedSubscript: "console" as NSString)
    }

    private func check() throws {
        if let text = lastException {
            lastException = nil
            throw CoreError(text)
        }
    }

    /// Calls `PlebusCore.<name>(args…)` and returns its string result.
    private func call(_ name: String, _ args: [Any]) throws -> String {
        guard let core else { throw CoreError("core not loaded") }
        lastException = nil
        let start = CACurrentMediaTime()
        let result = core.invokeMethod(name, withArguments: args)
        lastCallMs = (CACurrentMediaTime() - start) * 1000
        try check()
        guard let result, result.isString else { return "" }
        return result.toString()
    }

    func create(_ initJSON: String) throws {
        _ = try call("create", [initJSON])
    }

    func server(_ raw: String, now: Double) throws -> CoreOutput {
        try CoreJSON.decode(CoreOutput.self, call("server", [raw, now]))
    }

    func event(_ event: JSONValue, now: Double) throws -> CoreOutput {
        try CoreJSON.decode(CoreOutput.self, call("event", [event.jsonString(), now]))
    }

    func connection(online: Bool, now: Double) throws -> CoreOutput {
        try CoreJSON.decode(CoreOutput.self, call("connection", [online, now]))
    }

    func view(now: Double) throws -> AppView {
        try CoreJSON.decode(AppView.self, call("view", [now]))
    }

    func scene(known: SceneVersions?) throws -> SceneView {
        try CoreJSON.decode(SceneView.self, call("scene", [known.map { CoreJSON.encode($0) } ?? ""]))
    }

    func terrain() throws -> TerrainView {
        try CoreJSON.decode(TerrainView.self, call("terrain", []))
    }

    func art() throws -> ArtCatalog {
        try CoreJSON.decode(ArtCatalog.self, call("art", []))
    }
}
