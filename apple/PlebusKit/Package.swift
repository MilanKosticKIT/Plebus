// swift-tools-version: 6.0
// 6.0 (not 5.10 as first planned): `.macOS(.v15)` needs it. Language mode stays 5 (PLAN §3).
import PackageDescription

let package = Package(
    name: "PlebusKit",
    platforms: [.iOS(.v18), .macOS(.v15)],
    products: [.library(name: "PlebusKit", targets: ["PlebusKit"])],
    targets: [
        .target(name: "PlebusKit"),
        .testTarget(name: "PlebusKitTests", dependencies: ["PlebusKit"], resources: [.copy("Fixtures")]),
    ],
    swiftLanguageModes: [.v5]
)
