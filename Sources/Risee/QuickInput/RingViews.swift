import SwiftUI
import CoreText

/// A stroked stretch of the ring (capsule boards and chain lines). Animates along the ring.
struct RingStrokeView: View, Animatable {
    let ring: RingGeometry
    var start: CGFloat
    var length: CGFloat
    let lineWidth: CGFloat
    let color: Color
    var shadow: Color? = nil
    var shadowRadius: CGFloat = 6

    var animatableData: AnimatablePair<CGFloat, CGFloat> {
        get { AnimatablePair(start, length) }
        set { start = newValue.first; length = newValue.second }
    }

    var body: some View {
        Canvas { ctx, _ in
            var c = ctx
            if let shadow { c.addFilter(.shadow(color: shadow, radius: shadowRadius / 2)) }
            c.stroke(ring.subpath(from: start, length: length), with: .color(color),
                     style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round))
        }
        .allowsHitTesting(false)
    }
}

/// One capsule: a round-capped stroke along the ring plus its label.
struct CapsuleView: View, Animatable {
    let ring: RingGeometry
    var start: CGFloat
    var length: CGFloat
    let spec: CapsuleSpec
    let fill: Color
    let textColor: Color
    let glow: Color
    /// Flip text when it sits on the bottom edge so it reads upright.
    let autoFlip: Bool
    var chain: Color = .clear
    var joinsBefore = false   // melts into the chain on that side
    var joinsAfter = false

    var animatableData: AnimatablePair<CGFloat, CGFloat> {
        get { AnimatablePair(start, length) }
        set { start = newValue.first; length = newValue.second }
    }

    var body: some View {
        Canvas { ctx, _ in
            var stroke = ctx
            stroke.addFilter(.shadow(color: glow, radius: 2))
            // The flares keep the chain's colour, so a highlighted capsule stays a clean pill on top.
            if joinsBefore || joinsAfter {
                ctx.fill(ring.fusedCapsule(start: start, length: length, joinsBefore: joinsBefore, joinsAfter: joinsAfter),
                         with: .color(chain))
            }
            stroke.fill(ring.fusedCapsule(start: start, length: length, joinsBefore: false, joinsAfter: false),
                        with: .color(fill))

            let center = start + length / 2
            let flip = autoFlip && PathText.isOnBottom(ring: ring, offset: center)
            var labelCenter = center
            if let symbol = spec.symbol {
                var at = center
                if !spec.label.isEmpty {
                    // Symbol first, then the label, along the reading direction.
                    let direction: CGFloat = flip ? -1 : 1
                    let labelWidth = TextMetrics.width(spec.label, font: spec.font)
                    let content = QI.symbolAdvance + labelWidth
                    at = center + direction * (-content / 2 + QI.symbolAdvance / 2 - 1.5)
                    labelCenter = center + direction * (content / 2 - labelWidth / 2)
                }
                // On its own a symbol stays upright; next to a label it follows the ring like the text.
                let (p, angle) = ring.point(at: at)
                var c = ctx
                c.translateBy(x: p.x, y: p.y)
                if !spec.label.isEmpty { c.rotate(by: .radians(flip ? angle + .pi : angle)) }
                c.draw(Text(Image(systemName: symbol)).font(.system(size: 11, weight: .semibold))
                    .foregroundColor(textColor), at: .zero, anchor: .center)
            }
            if !spec.label.isEmpty {
                ctx.withCGContext { cg in
                    PathText.draw(spec.label, font: spec.font, color: NSColor(textColor).cgColor,
                                  ring: ring, centerOffset: labelCenter, flipped: flip, in: cg)
                }
            }
        }
        .allowsHitTesting(false)
    }
}

/// The little triangle marking where a ring starts.
struct RingMarker: View {
    let ring: RingGeometry
    let offset: CGFloat
    let color: Color
    let shadow: Color

    var body: some View {
        Canvas { ctx, _ in
            let (p, angle) = ring.point(at: offset)
            var tri = Path()
            tri.move(to: CGPoint(x: 4, y: 0))
            tri.addLine(to: CGPoint(x: -2, y: 3.5))
            tri.addLine(to: CGPoint(x: -2, y: -3.5))
            tri.closeSubpath()
            let t = CGAffineTransform(translationX: p.x, y: p.y).rotated(by: angle + .pi)
            let path = tri.applying(t)
            var c = ctx
            c.addFilter(.shadow(color: shadow, radius: 3))
            c.fill(path, with: .color(color))
            c.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 3, lineJoin: .round))
        }
        .allowsHitTesting(false)
    }
}

/// Draws shaped text (Core Text glyph runs) along the ring, one glyph at a time.
/// Using glyph runs keeps ligatures, Arabic joining, CJK and emoji fallback fonts correct.
enum PathText {
    static func isOnBottom(ring: RingGeometry, offset: CGFloat) -> Bool {
        let (p, angle) = ring.point(at: offset)
        let horizontal = abs(cos(angle)) >= abs(sin(angle))
        return horizontal && p.y > ring.origin.y + ring.height / 2
    }

    static func draw(_ text: String, font: NSFont, color: CGColor, ring: RingGeometry,
                     centerOffset: CGFloat, flipped: Bool, in cg: CGContext) {
        guard !text.isEmpty else { return }
        let attr = NSAttributedString(string: text, attributes: [.font: font])
        let line = CTLineCreateWithAttributedString(attr)
        let total = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
        let baseline = -(font.capHeight / 2) - 1   // vertically centre on the path (dominant-baseline: middle, dy=1)

        cg.setFillColor(color)
        let runs = CTLineGetGlyphRuns(line) as! [CTRun]
        for run in runs {
            let count = CTRunGetGlyphCount(run)
            guard count > 0 else { continue }
            var glyphs = [CGGlyph](repeating: 0, count: count)
            var positions = [CGPoint](repeating: .zero, count: count)
            var advances = [CGSize](repeating: .zero, count: count)
            CTRunGetGlyphs(run, CFRange(location: 0, length: count), &glyphs)
            CTRunGetPositions(run, CFRange(location: 0, length: count), &positions)
            CTRunGetAdvances(run, CFRange(location: 0, length: count), &advances)
            let attrs = CTRunGetAttributes(run) as NSDictionary
            let runFont: CTFont
            if let f = attrs[kCTFontAttributeName as String] {
                runFont = f as! CTFont
            } else {
                runFont = font as CTFont
            }

            for i in 0..<count {
                let mid = positions[i].x + advances[i].width / 2
                let s = flipped ? centerOffset + total / 2 - mid : centerOffset - total / 2 + mid
                let (p, angle) = ring.point(at: s)
                cg.saveGState()
                cg.translateBy(x: p.x, y: p.y)
                cg.rotate(by: flipped ? angle + .pi : angle)
                cg.scaleBy(x: 1, y: -1)   // Core Text draws y-up
                var g = glyphs[i]
                var origin = CGPoint(x: -advances[i].width / 2, y: baseline + positions[i].y)
                CTFontDrawGlyphs(runFont, &g, &origin, 1, cg)
                cg.restoreGState()
            }
        }
    }
}

/// Hit region for a capsule (used for taps and hover).
extension LaidCapsule {
    func hitPath(on ring: RingGeometry) -> Path {
        ring.subpath(from: dashStart, length: max(dashLength, 0.01))
            .strokedPath(StrokeStyle(lineWidth: QI.capsuleHeight, lineCap: .round))
    }
}
