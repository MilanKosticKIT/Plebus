import XCTest
@testable import PlebusKit

final class GroundCameraTests: XCTestCase {
    let w = 400.0, h = 800.0

    func testTheScreenCentreIsTheTarget() throws {
        let cam = GroundCamera(targetX: 64.5, targetZ: 40.5, distance: 30)
        let g = try XCTUnwrap(cam.ground(atX: w / 2, y: h / 2, width: w, height: h))
        XCTAssertEqual(g.x, 64.5, accuracy: 1e-9)
        XCTAssertEqual(g.z, 40.5, accuracy: 1e-9)
        XCTAssertEqual(cam.cell(atX: w / 2, y: h / 2, width: w, height: h, mapWidth: 128, mapHeight: 80)?.x, 64)
    }

    func testScreenPointAndGroundAreInverse() throws {
        let cam = GroundCamera(targetX: 20, targetZ: 30, distance: 50, pitch: 55, fov: 40)
        for (gx, gz) in [(15.0, 28.0), (25.5, 35.0), (20.0, 22.0)] {
            let p = try XCTUnwrap(cam.screenPoint(x: gx, z: gz, width: w, height: h))
            let g = try XCTUnwrap(cam.ground(atX: p.x, y: p.y, width: w, height: h))
            XCTAssertEqual(g.x, gx, accuracy: 1e-6)
            XCTAssertEqual(g.z, gz, accuracy: 1e-6)
        }
        // Further up the screen is further north (smaller z), right is larger x.
        let top = try XCTUnwrap(cam.ground(atX: w / 2, y: h * 0.3, width: w, height: h))
        XCTAssertLessThan(top.z, 30)
        let right = try XCTUnwrap(cam.ground(atX: w * 0.8, y: h / 2, width: w, height: h))
        XCTAssertGreaterThan(right.x, 20)
    }

    func testPanMovesTheGroundWithTheFinger() throws {
        var cam = GroundCamera(targetX: 50, targetZ: 50, distance: 40)
        let before = try XCTUnwrap(cam.ground(atX: w / 2, y: h / 2, width: w, height: h))
        cam.pan(dx: 40, dy: 0, height: h)
        // The point that was under the centre is now 40 pt to the right.
        let moved = try XCTUnwrap(cam.ground(atX: w / 2 + 40, y: h / 2, width: w, height: h))
        XCTAssertEqual(moved.x, before.x, accuracy: 1e-6)
    }

    func testZoomIsClampedAndOffMapIsNil() {
        var cam = GroundCamera(targetX: 5, targetZ: 5, distance: 40)
        cam.zoom(by: 100)
        XCTAssertEqual(cam.distance, GroundCamera.minDistance)
        cam.zoom(by: 0.001)
        XCTAssertEqual(cam.distance, GroundCamera.maxDistance)
        XCTAssertNil(GroundCamera(targetX: -50, targetZ: -50).cell(atX: w / 2, y: h / 2, width: w, height: h, mapWidth: 10, mapHeight: 10))
    }
}
