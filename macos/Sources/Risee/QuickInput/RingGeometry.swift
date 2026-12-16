import SwiftUI

/// A rounded rectangle "ring" offset outward from the input frame, parametrized by arc length.
/// Mirrors the SVG paths in the Electron QuickInput: starts at the middle of the left edge,
/// runs up, then clockwise (on screen) around the frame.
struct RingGeometry: Equatable {
    var origin: CGPoint      // top-left of the input frame in container coordinates
    var width: CGFloat       // frame width
    var height: CGFloat      // board height (input + output)
    var inset: CGFloat       // distance of the ring outside the frame

    var r: CGFloat { min(24, height / 2) }
    var R: CGFloat { r + inset }
    private var sV: CGFloat { max(0, height - 2 * r) }
    private var sH: CGFloat { max(0, width - 2 * r) }
    private var arc: CGFloat { .pi * R / 2 }

    var length: CGFloat { 2 * sV + 2 * sH + 4 * arc }

    private enum Piece {
        case line(CGPoint, CGPoint)
        case arc(center: CGPoint, from: CGFloat, to: CGFloat)
    }

    private var pieces: [(Piece, CGFloat)] {
        let x0 = origin.x, y0 = origin.y, w = width, h = height, d = inset
        return [
            (.line(CGPoint(x: x0 - d, y: y0 + h / 2), CGPoint(x: x0 - d, y: y0 + r)), sV / 2),
            (.arc(center: CGPoint(x: x0 + r, y: y0 + r), from: .pi, to: 1.5 * .pi), arc),
            (.line(CGPoint(x: x0 + r, y: y0 - d), CGPoint(x: x0 + w - r, y: y0 - d)), sH),
            (.arc(center: CGPoint(x: x0 + w - r, y: y0 + r), from: 1.5 * .pi, to: 2 * .pi), arc),
            (.line(CGPoint(x: x0 + w + d, y: y0 + r), CGPoint(x: x0 + w + d, y: y0 + h - r)), sV),
            (.arc(center: CGPoint(x: x0 + w - r, y: y0 + h - r), from: 0, to: 0.5 * .pi), arc),
            (.line(CGPoint(x: x0 + w - r, y: y0 + h + d), CGPoint(x: x0 + r, y: y0 + h + d)), sH),
            (.arc(center: CGPoint(x: x0 + r, y: y0 + h - r), from: 0.5 * .pi, to: .pi), arc),
            (.line(CGPoint(x: x0 - d, y: y0 + h - r), CGPoint(x: x0 - d, y: y0 + h / 2)), sV / 2)
        ]
    }

    func wrap(_ s: CGFloat) -> CGFloat {
        let L = length
        guard L > 0 else { return 0 }
        let m = s.truncatingRemainder(dividingBy: L)
        return m < 0 ? m + L : m
    }

    /// Point and tangent angle (radians, y-down) at arc length `s`.
    func point(at s: CGFloat) -> (point: CGPoint, angle: CGFloat) {
        var remaining = wrap(s)
        let list = pieces
        for (index, (piece, len)) in list.enumerated() {
            if remaining <= len || index == list.count - 1 {
                let t = len > 0 ? min(1, remaining / len) : 0
                switch piece {
                case let .line(a, b):
                    let p = CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t)
                    return (p, atan2(b.y - a.y, b.x - a.x))
                case let .arc(c, from, to):
                    let theta = from + (to - from) * t
                    return (CGPoint(x: c.x + R * cos(theta), y: c.y + R * sin(theta)), theta + .pi / 2)
                }
            }
            remaining -= len
        }
        return (origin, 0)
    }

    /// Polyline sub-path from `start` covering `length` along the ring (wraps around the start point).
    func subpath(from start: CGFloat, length l: CGFloat, step: CGFloat = 2) -> Path {
        var path = Path()
        guard l > 0, length > 0 else {
            path.move(to: point(at: start).point)
            return path
        }
        let n = max(1, Int(ceil(l / step)))
        for i in 0...n {
            let p = point(at: start + l * CGFloat(i) / CGFloat(n)).point
            if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
        }
        return path
    }

    /// A capsule lying on the ring that flares into the chain where it has a neighbour, as if the
    /// two had melted together. The flare is an arc tangent to both the round end and the chain.
    func fusedCapsule(start: CGFloat, length l: CGFloat, joinsBefore: Bool, joinsAfter: Bool) -> Path {
        let cap = QI.capsuleHeight / 2, neck = QI.chainWidth / 2, r = QI.fusionRadius
        let reach = sqrt((cap + r) * (cap + r) - (neck + r) * (neck + r))   // cap centre → where the flare meets the chain
        let contact = cap * reach / (cap + r)                               // cap centre → where it leaves the round end
        let from = start + cap, to = start + max(l - cap, cap)

        /// Half the width at distance `d` beyond the centre of a round end.
        func halfWidth(_ d: CGFloat, joined: Bool) -> CGFloat {
            if joined && d > contact { return neck + r - sqrt(max(0, r * r - (reach - d) * (reach - d))) }
            return sqrt(max(0, cap * cap - d * d))
        }
        let before = joinsBefore ? reach : cap, after = joinsAfter ? reach : cap
        var samples: [(s: CGFloat, w: CGFloat)] = []
        for i in 0...20 {   // closer together towards the tip, where the outline turns fastest
            let d = before * cos(CGFloat(i) / 20 * .pi / 2)
            samples.append((from - d, halfWidth(d, joined: joinsBefore)))
        }
        let n = max(1, Int((to - from) / 2))
        for i in 1...n { samples.append((from + (to - from) * CGFloat(i) / CGFloat(n), cap)) }
        for i in 1...20 {
            let d = after * sin(CGFloat(i) / 20 * .pi / 2)
            samples.append((to + d, halfWidth(d, joined: joinsAfter)))
        }

        func edge(_ sample: (s: CGFloat, w: CGFloat), _ side: CGFloat) -> CGPoint {
            let (p, a) = point(at: sample.s)
            return CGPoint(x: p.x - sin(a) * sample.w * side, y: p.y + cos(a) * sample.w * side)
        }
        var path = Path()
        path.addLines(samples.map { edge($0, 1) } + samples.reversed().map { edge($0, -1) })
        path.closeSubpath()
        return path
    }

    /// Full closed ring path.
    var fullPath: Path {
        var p = subpath(from: 0, length: length)
        p.closeSubpath()
        return p
    }

    /// Arc-length offset on this ring closest to `target` (coarse sampling then refinement).
    func closestOffset(to target: CGPoint) -> CGFloat {
        let L = length
        guard L > 0 else { return 0 }
        func dist(_ s: CGFloat) -> CGFloat {
            let p = point(at: s).point
            return (p.x - target.x) * (p.x - target.x) + (p.y - target.y) * (p.y - target.y)
        }
        var best: CGFloat = 0, bestD = CGFloat.infinity
        let samples = 72
        for i in 0..<samples {
            let s = CGFloat(i) / CGFloat(samples) * L
            let d = dist(s)
            if d < bestD { bestD = d; best = s }
        }
        var step = L / CGFloat(samples) / 2
        for _ in 0..<10 {
            for delta in [-step, step] {
                let s = wrap(best + delta)
                let d = dist(s)
                if d < bestD { bestD = d; best = s }
            }
            step /= 2
        }
        return best
    }
}
