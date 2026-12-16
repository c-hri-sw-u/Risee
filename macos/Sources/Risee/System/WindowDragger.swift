import AppKit

/// Moves a borderless window by following the mouse ourselves instead of using a system window drag.
/// A system drag (performDrag / isMovableByWindowBackground) lets macOS offer window tiling when the
/// window touches a screen edge. Third-party window managers do the same for any window that moves
/// during a drag (see FloatingPanel.frameReportedWhileDragging). Either breaks the panels' layout.
/// Here the window is simply clamped to the visible area of the screen under the cursor.
@MainActor
final class WindowDragger {
    private weak var window: NSWindow?
    private var startMouse: NSPoint = .zero
    private var startOrigin: NSPoint = .zero
    private(set) var isDragging = false
    private(set) var hasMoved = false
    var onMoved: ((NSPoint) -> Void)?

    init(window: NSWindow?) { self.window = window }

    func attach(_ window: NSWindow) { self.window = window }

    func begin() {
        guard let window else { return }
        startMouse = NSEvent.mouseLocation
        startOrigin = window.frame.origin
        isDragging = true
        (window as? FloatingPanel)?.frameReportedWhileDragging = window.frame
        hasMoved = false
    }

    func move() {
        guard isDragging, let window else { return }
        let mouse = NSEvent.mouseLocation
        let dx = mouse.x - startMouse.x, dy = mouse.y - startMouse.y
        if !hasMoved && hypot(dx, dy) < 3 { return }
        hasMoved = true
        var origin = NSPoint(x: startOrigin.x + dx, y: startOrigin.y + dy)
        origin = Self.clamp(origin: origin, size: window.frame.size, near: mouse)
        window.setFrameOrigin(origin)
    }

    func end() {
        guard isDragging else { return }
        isDragging = false
        // Window managers handle the same mouse-up; let them finish before the real frame shows.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            guard let self, !self.isDragging else { return }
            (self.window as? FloatingPanel)?.frameReportedWhileDragging = nil
        }
        if hasMoved, let window { onMoved?(window.frame.origin) }
    }

    static func clamp(origin: NSPoint, size: NSSize, near point: NSPoint) -> NSPoint {
        let screen = NSScreen.screens.first { NSMouseInRect(point, $0.frame, false) } ?? NSScreen.main
        guard let area = screen?.visibleFrame else { return origin }
        let x = min(max(origin.x, area.minX), max(area.minX, area.maxX - size.width))
        let y = min(max(origin.y, area.minY), max(area.minY, area.maxY - size.height))
        return NSPoint(x: x, y: y)
    }
}
