import Foundation

public struct CoreError: Error, Equatable, CustomStringConvertible {
    public let message: String
    public init(_ message: String) { self.message = message }
    public var description: String { message }
}

/// The TypeScript core (`globalThis.PlebusCore` in plebus-core.js). The app implements it with
/// JavaScriptCore; tests with a fake.
public protocol CoreBridge: AnyObject {
    func create(_ initJSON: String) throws
    func server(_ raw: String, now: Double) throws -> CoreOutput
    func event(_ event: JSONValue, now: Double) throws -> CoreOutput
    func connection(online: Bool, now: Double) throws -> CoreOutput
    func view(now: Double) throws -> AppView
    /// The scene; parts whose version is in `known` come back nil (pass nil for everything).
    func scene(known: SceneVersions?) throws -> SceneView
    func terrain() throws -> TerrainView
    func art() throws -> ArtCatalog
}

/// Decoding the core's JSON answers; shared by every bridge.
public enum CoreJSON {
    public static func decode<T: Decodable>(_ type: T.Type, _ text: String) throws -> T {
        do {
            return try JSONDecoder().decode(type, from: Data(text.utf8))
        } catch {
            throw CoreError("Could not decode \(type) from the core: \(error)")
        }
    }

    public static func encode<T: Encodable>(_ value: T) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        guard let data = try? encoder.encode(value), let text = String(data: data, encoding: .utf8) else { return "null" }
        return text
    }
}
