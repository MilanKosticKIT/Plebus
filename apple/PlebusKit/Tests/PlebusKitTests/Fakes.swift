import Foundation
@testable import PlebusKit

final class FakeTransport: WebSocketTransport {
    var onOpen: (() -> Void)?
    var onText: ((String) -> Void)?
    var onClose: ((Int) -> Void)?
    var sent: [String] = []
    var url: URL?
    var closed = false

    func connect(to url: URL) { self.url = url }
    func send(_ text: String) { sent.append(text) }
    func close() { closed = true }
}

/// A clock you move by hand; timers fire when it passes them.
final class FakeScheduler: Scheduler {
    final class Item: Cancellable {
        let at: Double
        let work: () -> Void
        var cancelled = false
        init(at: Double, work: @escaping () -> Void) {
            self.at = at
            self.work = work
        }
        func cancel() { cancelled = true }
    }

    private(set) var now = 0.0
    private var items: [Item] = []
    /// Delays asked for, in seconds.
    private(set) var delays: [Double] = []

    func after(seconds: Double, _ work: @escaping () -> Void) -> Cancellable {
        delays.append(seconds)
        let item = Item(at: now + seconds, work: work)
        items.append(item)
        return item
    }

    func advance(_ seconds: Double) {
        let end = now + seconds
        while let next = items.filter({ !$0.cancelled && $0.at <= end }).min(by: { $0.at < $1.at }) {
            items.removeAll { $0 === next }
            now = next.at
            next.work()
        }
        now = end
    }
}

/// Fixture files of the core (apple/core/test/fixtures.test.ts).
enum Fixture {
    static var directory: URL {
        Bundle.module.resourceURL!.appendingPathComponent("Fixtures")
    }

    static func names() throws -> [String] {
        try FileManager.default.contentsOfDirectory(atPath: directory.path).filter { $0.hasSuffix(".json") }.sorted()
    }

    static func text(_ name: String) throws -> String {
        try String(contentsOf: directory.appendingPathComponent(name.hasSuffix(".json") ? name : "\(name).json"), encoding: .utf8)
    }

    static func decode<T: Decodable>(_ type: T.Type, _ name: String) throws -> T {
        try CoreJSON.decode(type, text(name))
    }
}

/// A core that answers with fixtures and records the calls.
final class FakeBridge: CoreBridge {
    var calls: [String] = []
    var nextOutput = CoreOutput()
    var sceneKnown: [SceneVersions?] = []
    var sceneFixture = "scene-midgame"
    var viewFixture = "appview-main"
    /// Server messages make the core throw (#102).
    var throwOnServer = false
    struct Thrown: Error {}

    func create(_ initJSON: String) throws { calls.append("create \(initJSON)") }

    func server(_ raw: String, now: Double) throws -> CoreOutput {
        calls.append("server \(raw)")
        if throwOnServer { throw Thrown() }
        return nextOutput
    }

    func event(_ event: JSONValue, now: Double) throws -> CoreOutput {
        calls.append("event \(event.jsonString())")
        return nextOutput
    }

    func connection(online: Bool, now: Double) throws -> CoreOutput {
        calls.append("connection \(online)")
        return nextOutput
    }

    func view(now: Double) throws -> AppView {
        calls.append("view")
        return try Fixture.decode(AppView.self, viewFixture)
    }

    func scene(known: SceneVersions?) throws -> SceneView {
        calls.append("scene")
        sceneKnown.append(known)
        return try Fixture.decode(SceneView.self, sceneFixture)
    }

    func terrain() throws -> TerrainView {
        calls.append("terrain")
        return try Fixture.decode(TerrainView.self, "terrain-small")
    }

    func art() throws -> ArtCatalog { try Fixture.decode(ArtCatalog.self, "art") }
}
