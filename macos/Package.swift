// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "Risee",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "Risee",
            path: "Sources/Risee",
            linkerSettings: [
                .linkedFramework("Carbon"),
                .linkedFramework("AppKit"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("ServiceManagement"),
                .linkedFramework("Security")
            ]
        )
    ]
)
