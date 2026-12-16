import XCTest
@testable import PlebusKit

final class PackageTests: XCTestCase {
    func testName() {
        XCTAssertEqual(PlebusKit.name, "PlebusKit")
    }
}
