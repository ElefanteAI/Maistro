// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "MaestroMobileBridge",
    platforms: [
        .iOS(.v17),
        .macOS(.v14),
    ],
    products: [
        .library(name: "MaestroMobileBridge", targets: ["MaestroMobileBridge"]),
        .executable(name: "MaestroMobileBridgeVerifier", targets: ["MaestroMobileBridgeVerifier"]),
    ],
    targets: [
        .target(name: "MaestroMobileBridge"),
        .executableTarget(name: "MaestroMobileBridgeVerifier", dependencies: ["MaestroMobileBridge"]),
    ],
    swiftLanguageModes: [.v5]
)
