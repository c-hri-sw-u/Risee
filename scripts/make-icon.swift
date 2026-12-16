import AppKit

// Draws Risee's app icon (1024 x 1024) and the DMG window's background, in code, so they can be remade.
//   swift scripts/make-icon.swift icon out.png
//   swift scripts/make-icon.swift dmg out.png [scale]
// The icon is the eye panel's two eyes, looking at what you are reading.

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

func icon() -> NSBitmapImageRep {
    render(1024, 1024) { c in
        // macOS's grid: 824 inside 1024, corner radius ~185, with a soft shadow
        let tile = CGRect(x: 100, y: 100, width: 824, height: 824)
        let shape = CGPath(roundedRect: tile, cornerWidth: 185, cornerHeight: 185, transform: nil)
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -12), blur: 30, color: NSColor.black.withAlphaComponent(0.4).cgColor)
        c.addPath(shape); c.setFillColor(ink.cgColor); c.fillPath()
        c.restoreGState()
        c.saveGState()
        c.addPath(shape); c.clip()
        c.drawLinearGradient(gradient(0.24, 0.10), start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
        c.restoreGState()
        for x in [358.0, 666.0] {
            let eye = CGRect(x: x - 130, y: 322, width: 260, height: 380)
            c.saveGState()
            c.addEllipse(in: eye); c.clip()
            c.drawLinearGradient(gradient(1, 0.84), start: CGPoint(x: x, y: eye.maxY), end: CGPoint(x: x, y: eye.minY), options: [])
            c.restoreGState()
            // Looking down and to the right, at the text
            c.setFillColor(ink.cgColor)
            c.fillEllipse(in: CGRect(x: x - 40, y: 376, width: 136, height: 176))
            c.setFillColor(NSColor.white.cgColor)
            c.fillEllipse(in: CGRect(x: x + 32, y: 488, width: 36, height: 36))
        }
    }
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

let rep: NSBitmapImageRep
switch args[1] {
case "icon": rep = icon()
default: rep = dmgBackground(scale: args.count > 3 ? CGFloat(Double(args[3]) ?? 1) : 1)
}
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[2]))
