import AppKit

// Draws the DMG window's background, in code, so it can be remade.
//   swift scripts/make-dmg-background.swift out.png [scale]

let args = CommandLine.arguments
let ink = NSColor(white: 0.10, alpha: 1)

func render(_ w: Int, _ h: Int, _ draw: (CGContext) -> Void) -> NSBitmapImageRep {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4,
                               hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.current = ctx
    draw(ctx.cgContext)
    NSGraphicsContext.restoreGraphicsState()
    return rep
}

func gradient(_ top: CGFloat, _ bottom: CGFloat) -> CGGradient {
    CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
               colors: [NSColor(white: top, alpha: 1).cgColor, NSColor(white: bottom, alpha: 1).cgColor] as CFArray,
               locations: [0, 1])!
}

/// The DMG window's background, 640 x 400 pt: the app on the left, Applications on the right, an arrow between.
/// Light, so that the icons' names, which Finder writes in black on a picture, can be read.
func dmgBackground(scale: CGFloat) -> NSBitmapImageRep {
    let w: CGFloat = 640, h: CGFloat = 400
    return render(Int(w * scale), Int(h * scale)) { c in
        c.scaleBy(x: scale, y: scale)
        c.drawLinearGradient(gradient(0.97, 0.87), start: CGPoint(x: 0, y: h), end: .zero, options: [])
        func text(_ s: String, _ y: CGFloat, size: CGFloat, white: CGFloat, weight: NSFont.Weight = .regular) {
            let ps = NSMutableParagraphStyle(); ps.alignment = .center
            (s as NSString).draw(in: NSRect(x: 0, y: y, width: w, height: size * 1.5), withAttributes: [
                .font: NSFont.systemFont(ofSize: size, weight: weight),
                .foregroundColor: NSColor(white: white, alpha: 1), .paragraphStyle: ps])
        }
        text("Risee", h - 70, size: 26, white: 0.1, weight: .semibold)
        text("Drag Risee into Applications", h - 100, size: 13, white: 0.35)
        // The arrow between the two icons (icons sit at x 170 and 470, y 210 from the top)
        let y = h - 210
        c.setStrokeColor(ink.cgColor)
        c.setLineWidth(5); c.setLineCap(.round); c.setLineJoin(.round)
        c.move(to: CGPoint(x: 266, y: y)); c.addLine(to: CGPoint(x: 372, y: y)); c.strokePath()
        c.move(to: CGPoint(x: 352, y: y + 16)); c.addLine(to: CGPoint(x: 374, y: y)); c.addLine(to: CGPoint(x: 352, y: y - 16)); c.strokePath()
        text("Then open it from Applications. It lives in the menu bar.", 34, size: 11, white: 0.4)
    }
}

let rep = dmgBackground(scale: args.count > 2 ? CGFloat(Double(args[2]) ?? 1) : 1)
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[1]))
