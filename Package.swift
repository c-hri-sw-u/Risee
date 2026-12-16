// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "Risee",
    platforms: [.macOS(.v14)],
    dependencies: [
        // The updater (MIT). scripts/build-app.sh puts its framework in the app
        .package(url: "https://github.com/sparkle-project/Sparkle", .upToNextMinor(from: "2.10.1"))
    ],
    targets: [
        .executableTarget(
            name: "Risee",
            dependencies: [.product(name: "Sparkle", package: "Sparkle")],
            path: "Sources/Risee",
            linkerSettings: [
                .linkedFramework("Carbon"),
                .linkedFramework("AppKit"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("ServiceManagement"),
                .linkedFramework("Security"),
                .unsafeFlags(["-Xlinker", "-rpath", "-Xlinker", "@executable_path/../Frameworks"])
            ]
        )
    ]
)
