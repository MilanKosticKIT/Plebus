import XCTest
@testable import PlebusKit

final class ReadyGateTests: XCTestCase {
    func testOpensWhenTheLastJobIsDone() {
        let scheduler = FakeScheduler()
        let gate = ReadyGate(timeout: 3, scheduler: scheduler)
        var opened = 0
        gate.onReady = { opened += 1 }
        let round = gate.start(jobs: 2)
        XCTAssertFalse(gate.isReady)
        gate.done(round: round)
        XCTAssertEqual(opened, 0)
        gate.done(round: round)
        XCTAssertEqual(opened, 1)
        XCTAssertTrue(gate.isReady)
        scheduler.advance(5)
        XCTAssertEqual(opened, 1, "the timeout does not open it twice")
    }

    func testOpensAfterTheTimeoutWhenJobsHang() {
        let scheduler = FakeScheduler()
        let gate = ReadyGate(timeout: 3, scheduler: scheduler)
        var opened = 0
        gate.onReady = { opened += 1 }
        gate.start(jobs: 5)
        scheduler.advance(2.9)
        XCTAssertEqual(opened, 0)
        scheduler.advance(0.2)
        XCTAssertEqual(opened, 1)
    }

    func testNoJobsOpensOnTheNextTurnAndOldRoundsDoNotCount() {
        let scheduler = FakeScheduler()
        let gate = ReadyGate(timeout: 3, scheduler: scheduler)
        var opened = 0
        gate.onReady = { opened += 1 }
        let old = gate.start(jobs: 1)
        let new = gate.start(jobs: 1)
        gate.done(round: old)
        XCTAssertEqual(opened, 0)
        gate.done(round: new)
        XCTAssertEqual(opened, 1)
        gate.start(jobs: 0)
        XCTAssertEqual(opened, 1)
        scheduler.advance(0)
        XCTAssertEqual(opened, 2)
    }
}
