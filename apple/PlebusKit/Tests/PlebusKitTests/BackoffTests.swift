import XCTest
@testable import PlebusKit

/// The cases of client/test/reconnect.test.ts.
final class BackoffTests: XCTestCase {
    func testDoublesFromOneSecondUpToThirty() {
        let delays = [0, 1, 2, 3, 4, 5, 6, 10].map { Backoff.reconnectDelay(attempt: $0, random: { 0.5 }) }
        XCTAssertEqual(delays, [1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000])
    }

    func testSpreadsByTwentyPercentNeverBeyondThirtySeconds() {
        XCTAssertEqual(Backoff.reconnectDelay(attempt: 0, random: { 0 }), 800)
        XCTAssertEqual(Backoff.reconnectDelay(attempt: 0, random: { 1 }), 1200)
        XCTAssertEqual(Backoff.reconnectDelay(attempt: 20, random: { 1 }), Backoff.maxMs)
    }

    func testWaitsLongerFirstAfterRestart() {
        XCTAssertEqual(Backoff.reconnectDelay(attempt: 0, restart: true, random: { 0.5 }), Backoff.restartWaitMs)
        XCTAssertEqual(Backoff.reconnectDelay(attempt: 1, restart: true, random: { 0.5 }), 2000)
    }

    func testServerURLs() {
        XCTAssertEqual(ServerConfig.url(.prod).absoluteString, "wss://plebus.milan-kostic.ch/ws")
        XCTAssertEqual(ServerConfig.url(.dev).absoluteString, "wss://plebus-dev.milan-kostic.ch/ws")
        XCTAssertEqual(ServerConfig.encyclopedia(.prod).absoluteString, "https://plebus.milan-kostic.ch/manual/index.html")
        XCTAssertEqual(ServerConfig.encyclopedia(.dev, page: "building-mill.html").absoluteString, "https://plebus-dev.milan-kostic.ch/manual/building-mill.html")
    }
}
