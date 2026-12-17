import XCTest
@testable import PlebusKit

/// The cases of client/test/reconnect.test.ts `Connection`, with a fake socket and clock.
final class GameConnectionTests: XCTestCase {
    var sockets: [FakeTransport] = []
    var scheduler = FakeScheduler()
    var statuses: [Bool] = []

    func makeConnection() -> GameConnection {
        sockets = []
        scheduler = FakeScheduler()
        let c = GameConnection(url: ServerConfig.url(.dev), makeTransport: { [unowned self] in
            let t = FakeTransport()
            self.sockets.append(t)
            return t
        }, scheduler: scheduler, random: { 0.5 })
        c.onStatus = { [unowned self] in self.statuses.append($0) }
        return c
    }

    func fail(_ code: Int = 1006) { sockets.last!.onClose!(code) }

    /// The reconnect delays asked for (without the open and silence timers).
    var retries: [Double] {
        scheduler.delays.filter { $0 != GameConnection.openTimeout && $0 != GameConnection.silenceCheck }
    }

    func testBacksOffWhileTheServerIsAway() {
        let c = makeConnection()
        c.connect()
        fail()
        var failed = 1
        for _ in 0..<60 {
            scheduler.advance(1)
            if sockets.count > failed {
                failed = sockets.count
                fail()
            }
        }
        XCTAssertLessThanOrEqual(sockets.count, 8)
        XCTAssertGreaterThanOrEqual(sockets.count, 6)
        XCTAssertEqual(Array(retries.prefix(6)), [1, 2, 4, 8, 16, 30])
    }

    func testStartsAtOneSecondAfterSuccess() {
        let c = makeConnection()
        c.connect()
        fail()
        scheduler.advance(1)
        fail()
        scheduler.advance(2)
        sockets.last!.onOpen!()
        fail()
        let before = sockets.count
        scheduler.advance(1)
        XCTAssertEqual(sockets.count, before + 1)
        XCTAssertEqual(statuses, [false, false, true, false])
    }

    func testInactiveDoesNotTryAndActiveTriesAtOnce() {
        let c = makeConnection()
        c.connect()
        c.setActive(false)
        fail()
        scheduler.advance(600)
        XCTAssertEqual(sockets.count, 1)
        c.setActive(true)
        XCTAssertEqual(sockets.count, 2)
    }

    func testActiveWithoutWaitingDoesNotReconnect() {
        let c = makeConnection()
        c.connect()
        c.setActive(false)
        c.setActive(true)
        XCTAssertEqual(sockets.count, 1)
    }

    func testWaitsLongerAfterServiceRestart() {
        let c = makeConnection()
        c.connect()
        fail(1012)
        scheduler.advance(Backoff.restartWaitMs / 1000 - 0.001)
        XCTAssertEqual(sockets.count, 1)
        scheduler.advance(0.001)
        XCTAssertEqual(sockets.count, 2)
    }

    func testSendIsDroppedWhileNotOpen() {
        let c = makeConnection()
        c.connect()
        c.send("{\"t\":\"listGames\"}")
        XCTAssertEqual(sockets[0].sent, [])
        sockets[0].onOpen!()
        c.send("{\"t\":\"listGames\"}")
        XCTAssertEqual(sockets[0].sent, ["{\"t\":\"listGames\"}"])
        fail()
        c.send("{\"t\":\"listGames\"}")
        XCTAssertEqual(sockets[0].sent.count, 1)
    }

    func testMessagesAndSizes() {
        let c = makeConnection()
        var messages: [String] = []
        var sizes: [Int] = []
        c.onMessage = { messages.append($0) }
        c.onRaw = { sizes.append($0) }
        c.connect()
        sockets[0].onOpen!()
        sockets[0].onText!("{\"t\":\"games\"}")
        XCTAssertEqual(messages, ["{\"t\":\"games\"}"])
        XCTAssertEqual(sizes, [13])
        XCTAssertEqual(sockets[0].url, URL(string: "wss://plebus-dev.milan-kostic.ch/ws"))
    }

    func testCloseOfAnOldSocketIsIgnored() {
        let c = makeConnection()
        c.connect()
        let old = sockets[0]
        c.connect()
        old.onClose!(1006)
        XCTAssertEqual(statuses, [])
        XCTAssertTrue(retries.isEmpty)
    }

    func testCloseStopsReconnecting() {
        let c = makeConnection()
        c.connect()
        c.close()
        XCTAssertTrue(sockets[0].closed)
        scheduler.advance(60)
        XCTAssertEqual(sockets.count, 1)
    }

    // MARK: - #102

    func testNoTriesWithoutNetworkAndAtOnceWhenItIsBack() {
        let c = makeConnection()
        c.connect()
        sockets[0].onOpen!()
        c.setReachable(false)
        fail()
        scheduler.advance(600)
        XCTAssertEqual(sockets.count, 1)
        c.setReachable(true)
        XCTAssertEqual(sockets.count, 2)
        // Back while nothing was waiting: no extra socket.
        sockets[1].onOpen!()
        c.setReachable(false)
        c.setReachable(true)
        XCTAssertEqual(sockets.count, 2)
    }

    func testLosingTheNetworkCancelsAPlannedTry() {
        let c = makeConnection()
        c.connect()
        fail()
        c.setReachable(false)
        scheduler.advance(60)
        XCTAssertEqual(sockets.count, 1)
        c.setReachable(true)
        XCTAssertEqual(sockets.count, 2)
    }

    func testASocketThatDoesNotOpenIsGivenUp() {
        let c = makeConnection()
        c.connect()
        scheduler.advance(GameConnection.openTimeout - 0.001)
        XCTAssertFalse(sockets[0].closed)
        scheduler.advance(0.001)
        XCTAssertTrue(sockets[0].closed)
        XCTAssertEqual(statuses, [false])
        // Its late close event changes nothing; the next try comes after the backoff.
        sockets[0].onClose!(1006)
        XCTAssertEqual(statuses, [false])
        scheduler.advance(1)
        XCTAssertEqual(sockets.count, 2)
        sockets[1].onOpen!()
        scheduler.advance(60)
        XCTAssertFalse(sockets[1].closed)
    }

    func testSilenceWhileWatchingCountsAsDead() {
        let c = makeConnection()
        c.connect()
        sockets[0].onOpen!()
        // Not watching a game: quiet is normal.
        scheduler.advance(60)
        XCTAssertFalse(sockets[0].closed)
        c.watching = true
        for _ in 0..<20 {
            sockets[0].onText!("{\"t\":\"state\"}")
            scheduler.advance(1)
        }
        XCTAssertFalse(sockets[0].closed)
        scheduler.advance(GameConnection.silenceTimeout + GameConnection.silenceCheck)
        XCTAssertTrue(sockets[0].closed)
        XCTAssertEqual(statuses, [true, false])
        scheduler.advance(1)
        XCTAssertEqual(sockets.count, 2)
    }

    func testRetryTellsTheDelay() {
        let c = makeConnection()
        var delays: [Double] = []
        c.onRetry = { delays.append($0) }
        c.connect()
        fail()
        scheduler.advance(1)
        fail()
        XCTAssertEqual(delays, [1, 2])
    }
}
