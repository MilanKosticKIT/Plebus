import XCTest

final class LaunchTests: XCTestCase {
    func testLaunchShowsName() {
        let app = XCUIApplication()
        app.launchArguments += ["-plebus.server", "dev"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Plebus"].waitForExistence(timeout: 10))
    }
}
