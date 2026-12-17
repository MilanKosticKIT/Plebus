import XCTest
@testable import PlebusKit

final class PartTimesTests: XCTestCase {
    func testAveragesOverTheLastTwoSeconds() {
        let t = PartTimes()
        t.record("core.server", ms: 1, now: 0)
        t.record("core.server", ms: 3, now: 1)
        t.record("map.buildings", ms: 5, now: 1.5)
        XCTAssertEqual(t.averages(now: 1.5), ["core.server": 2, "map.buildings": 5])
        // The first sample falls out of the window.
        XCTAssertEqual(t.averages(now: 2.5)["core.server"], 3)
        // Nothing for a while: the part disappears.
        XCTAssertEqual(t.averages(now: 10), [:])
    }
}
