import AppKit
import SwiftUI

/// The system blur of whatever is behind the window, cut to a path. The window itself is a
/// transparent rectangle; without the mask the whole rectangle would show as a grey box.
/// macOS turns the blur off by itself when "Reduce transparency" is on.
struct BoardBlur: View {
    let path: Path
    var body: some View {
        MaskedBlur(path: path).allowsHitTesting(false).accessibilityHidden(true)
    }
}

/// Blur under a capsule board. Animates along the ring together with the board.
struct RingBlur: View, Animatable {
    let ring: RingGeometry
    var start: CGFloat
    var length: CGFloat

    var animatableData: AnimatablePair<CGFloat, CGFloat> {
        get { AnimatablePair(start, length) }
        set { start = newValue.first; length = newValue.second }
    }

    var body: some View {
        BoardBlur(path: ring.subpath(from: start, length: length)
            .strokedPath(StrokeStyle(lineWidth: QI.capsuleBoardHeight, lineCap: .round, lineJoin: .round)))
    }
}

private struct MaskedBlur: NSViewRepresentable {
    let path: Path

    final class BlurView: NSVisualEffectView {
        var path = Path() { didSet { if path != oldValue { updateMask() } } }

        override func setFrameSize(_ newSize: NSSize) {
            super.setFrameSize(newSize)
            updateMask()
        }

        private func updateMask() {
            guard bounds.width > 0, bounds.height > 0 else { return }
            let cgPath = path.cgPath
            maskImage = NSImage(size: bounds.size, flipped: true) { _ in
                guard let cg = NSGraphicsContext.current?.cgContext else { return false }
                cg.setFillColor(.black)
                cg.addPath(cgPath)
                cg.fillPath()
                return true
            }
        }
    }

    func makeNSView(context: Context) -> BlurView {
        let v = BlurView()
        v.material = .hudWindow
        v.blendingMode = .behindWindow
        v.state = .active          // the panel never activates the app, so it would look inactive
        v.path = path
        return v
    }

    func updateNSView(_ v: BlurView, context: Context) { v.path = path }
}
