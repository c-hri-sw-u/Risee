import AppKit
import SwiftUI

@MainActor
final class EyeController {
    let state = EyeState()
    private var panel: FloatingPanel?
    private let dragger = WindowDragger(window: nil)
    private var contentHeight: CGFloat = 160
    private var leaveTimer: Timer?
    private var model: AppModel { .shared }

    var isVisible: Bool { panel?.isVisible ?? false }
    var frame: NSRect? { panel?.frame }
    /// Open even if docked and the mouse is elsewhere, while the tour points at it.
    var staysOpen = false {
        didSet {
            state.isExpanded = staysOpen && state.edge != nil
            place()
        }
    }

    init(openHistory: @escaping () -> Void, openSettings: @escaping () -> Void) {
        state.onOpenHistory = openHistory
        state.onOpenSettings = openSettings
        state.onClose = { [weak self] in self?.hide() }
        state.onExpand = { [weak self] in self?.expand() }
        state.onHeight = { [weak self] h in
            self?.contentHeight = h
            self?.place()
        }
        dragger.onMoved = { [weak self] _ in self?.dropped() }
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification,
                                               object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.place() }
        }
    }

    private func makePanel() -> FloatingPanel {
        let panel = FloatingPanel(size: NSSize(width: EyePlacement.panelWidth, height: contentHeight))
        panel.allowsKey = false          // never steal typing focus from other apps
        panel.level = .floating
        let host = FirstMouseHostingView(rootView: EyeView(state: state, dragger: dragger))
        host.sizingOptions = []
        panel.contentView = host
        dragger.attach(panel)
        self.panel = panel
        // If another app moves or resizes the panel (a window manager, say), put it back.
        for name in [NSWindow.didMoveNotification, NSWindow.didResizeNotification] {
            NotificationCenter.default.addObserver(forName: name, object: panel, queue: .main) { [weak self] _ in
                DispatchQueue.main.async { self?.place() }
            }
        }
        state.edge = model.config.eyeEdge
        place()
        return panel
    }

    func show() {
        let panel = self.panel ?? makePanel()
        panel.orderFrontRegardless()
        model.config.eyeVisible = true
    }

    func hide() {
        collapse()
        panel?.orderOut(nil)
        model.config.eyeVisible = false
    }

    func toggle() { isVisible ? hide() : show() }

    // MARK: Position

    private var topLeft: NSPoint {
        if let saved = model.config.eyeTopLeft { return saved }
        let frame = NSScreen.main?.frame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        return NSPoint(x: frame.maxX - 520, y: frame.maxY - 100)
    }

    /// Puts the window where it belongs for the current state. A drag in progress moves it instead.
    private func place() {
        guard let panel, !dragger.isDragging else { return }
        let anchor = topLeft
        let inside = NSPoint(x: anchor.x + 10, y: anchor.y - 10)
        let screen = NSScreen.screens.first { NSMouseInRect(inside, $0.frame, false) } ?? NSScreen.main
        guard let screen else { return }
        let frame = EyePlacement.frame(topLeft: anchor, contentHeight: contentHeight, edge: state.edge,
                                       expanded: state.isExpanded, in: screen.visibleFrame)
        let now = panel.frame
        if abs(now.minX - frame.minX) > 1 || abs(now.minY - frame.minY) > 1
            || abs(now.width - frame.width) > 1 || abs(now.height - frame.height) > 1 {
            panel.setFrame(frame, display: true)
        }
        state.isLeftSide = frame.minX < screen.frame.midX
    }

    private func dropped() {
        guard let panel, let area = (panel.screen ?? NSScreen.main)?.visibleFrame else { return }
        let frame = panel.frame
        state.edge = EyePlacement.edge(forDropped: frame, in: area)
        model.config.eyeEdge = state.edge
        model.config.eyeTopLeft = NSPoint(x: frame.minX, y: frame.maxY)
        collapse()
        place()
    }

    // MARK: Docked to a screen edge

    private func expand() {
        guard state.edge != nil, !state.isExpanded else { return }
        state.isExpanded = true
        place()
        // The window changes size under the mouse, so "mouse left" events are not reliable here.
        let timer = Timer(timeInterval: 0.15, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.collapseIfMouseLeft() }
        }
        RunLoop.main.add(timer, forMode: .common)
        leaveTimer = timer
    }

    private func collapseIfMouseLeft() {
        guard let panel, !dragger.isDragging,
              !panel.frame.insetBy(dx: -4, dy: -4).contains(NSEvent.mouseLocation) else { return }
        collapse()
        place()
    }

    private func collapse() {
        guard !staysOpen else { return }
        leaveTimer?.invalidate()
        leaveTimer = nil
        state.isExpanded = false
    }
}
