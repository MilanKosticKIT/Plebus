import XCTest
@testable import PlebusKit

final class GameKeyNamesTests: XCTestCase {
    func testGameKeysGetTheBrowsersNames() {
        XCTAssertEqual(GameKeyNames.name(characters: "1", special: .other, command: false), "1")
        XCTAssertEqual(GameKeyNames.name(characters: "R", special: .other, command: false), "R")
        XCTAssertEqual(GameKeyNames.name(characters: "r", special: .other, command: false), "r")
        XCTAssertEqual(GameKeyNames.name(characters: "", special: .escape, command: false), "Escape")
        XCTAssertEqual(GameKeyNames.name(characters: "", special: .backspace, command: false), "Delete")
        XCTAssertEqual(GameKeyNames.name(characters: "", special: .deleteForward, command: false), "Delete")
        XCTAssertEqual(GameKeyNames.name(characters: " ", special: .space, command: false), " ")
    }

    func testOtherKeysAndShortcutsStayTheSystems() {
        XCTAssertNil(GameKeyNames.name(characters: "q", special: .other, command: false))
        XCTAssertNil(GameKeyNames.name(characters: "0", special: .other, command: false))
        XCTAssertNil(GameKeyNames.name(characters: "s", special: .other, command: true), "⌘S is the menu's")
        XCTAssertNil(GameKeyNames.name(characters: "r", special: .other, command: false, control: true))
        XCTAssertNil(GameKeyNames.name(characters: "", special: .escape, command: false, option: true))
    }
}
