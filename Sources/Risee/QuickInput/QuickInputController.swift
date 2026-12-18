import AppKit
import SwiftUI

/// Borderless floating panel that can take keyboard focus without activating the app.
final class FloatingPanel: NSPanel {
    var allowsKey = true
    override var canBecomeKey: Bool { allowsKey }
    override var canBecomeMain: Bool { false }

    /// While we drag the panel, report its starting frame to accessibility clients. Window managers
    /// such as Rectangle detect a window drag by watching that frame, and would offer to snap the
    /// panel to half the screen when the pointer reaches an edge.
    var frameReportedWhileDragging: NSRect?
    override func accessibilityFrame() -> NSRect { frameReportedWhileDragging ?? super.accessibilityFrame() }

    /// Sees every key press before any view does. Returns true when it used the key.
    var onKeyDown: ((NSEvent) -> Bool)?

    override func sendEvent(_ event: NSEvent) {
        if event.type == .keyDown, let onKeyDown, !isComposing, onKeyDown(event) { return }
        super.sendEvent(event)
    }

    /// An input method (e.g. Pinyin) is composing, so the keys belong to it.
    private var isComposing: Bool {
        (firstResponder as? NSTextInputClient)?.hasMarkedText() ?? false
    }

    init(size: NSSize) {
        super.init(contentRect: NSRect(origin: .zero, size: size),
                   styleMask: [.borderless, .nonactivatingPanel, .fullSizeContentView],
                   backing: .buffered, defer: true)
        isFloatingPanel = true
        level = .floating
        backgroundColor = .clear
        isOpaque = false
        hasShadow = false
        hidesOnDeactivate = false
        isMovable = false                  // we move it ourselves (see WindowDragger)
        isMovableByWindowBackground = false
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        animationBehavior = .utilityWindow
    }
}

@MainActor
final class QuickInputController: NSObject, NSWindowDelegate {
    let state = QuickInputState()
    private var panel: FloatingPanel?
    private var dragger = WindowDragger(window: nil)

    var openSettings: (String) -> Void = { _ in }

    /// Called when the panel is closed during the tour.
    var onDemoClosed: () -> Void = {}

    override init() {
        super.init()
        state.onHide = { [weak self] in
            guard let self else { return }
            if self.state.demo != nil { self.onDemoClosed() } else { self.hide() }
        }
        state.onPinChange = { [weak self] pinned in
            guard let self, let panel = self.panel, !pinned, !panel.isKeyWindow else { return }
            self.hide()
        }
        state.onOpenSettings = { [weak self] pane in self?.openSettings(pane) }
    }

    private func makePanel() -> FloatingPanel {
        let panel = FloatingPanel(size: NSSize(width: QI.windowWidth, height: state.windowHeight))
        panel.delegate = self
        // ⌥ + arrows move through the rings wherever the focus is: a click on a capsule takes it
        // from the input field (into the hosting view), and SwiftUI may claim arrow keys first.
        panel.onKeyDown = { [weak self] event in self?.state.handleArrow(event) ?? false }
        let host = FirstMouseHostingView(rootView: QuickInputView(state: state, dragger: dragger))
        host.sizingOptions = []
        panel.contentView = host
        dragger.attach(panel)
        self.panel = panel
        trackHeight()
        return panel
    }

    /// Resize the window whenever the content height changes, keeping the top edge fixed.
    private func trackHeight() {
        withObservationTracking {
            _ = state.windowHeight
        } onChange: { [weak self] in
            DispatchQueue.main.async {
                self?.applyHeight()
                self?.trackHeight()
            }
        }
    }

    private func applyHeight() {
        guard let panel else { return }
        let h = min(max(state.windowHeight, 60), 600)
        var frame = panel.frame
        guard abs(frame.height - h) > 0.5 else { return }
        frame.origin.y += frame.height - h
        frame.size.height = h
        panel.setFrame(frame, display: true)
    }

    func toggleAtCursor(autoCopy: Bool) {
        guard state.demo == nil else { return }
        if let panel, panel.isVisible, panel.isKeyWindow { hide(); return }
        showAtCursor(autoCopy: autoCopy)
    }

    // MARK: Tour

    var frame: NSRect? { panel?.frame }

    /// Opens in the middle of the screen with the tour's text.
    func show(_ demo: Demo) {
        let panel = self.panel ?? makePanel()
        state.startDemo(demo)
        applyHeight()
        let area = (NSScreen.main ?? NSScreen.screens.first)?.visibleFrame ?? .zero
        let top = min(area.midY + 220, area.maxY)   // there is room below for the result
        panel.setFrameTopLeftPoint(NSPoint(x: area.midX - panel.frame.width / 2, y: top))
        panel.makeKeyAndOrderFront(nil)
        state.isOpen = true
    }

    /// Selects words in the result, as the user would.
    func selectInOutput(_ range: NSRange) {
        guard let content = panel?.contentView else { return }
        func find(_ view: NSView) -> KeyTextView? {
            if let tv = view as? KeyTextView, tv.string == state.output { return tv }
            for v in view.subviews { if let hit = find(v) { return hit } }
            return nil
        }
        guard let tv = find(content) else { return }
        panel?.makeFirstResponder(tv)
        tv.setSelectedRange(range)
    }

    func showAtCursor(autoCopy: Bool) {
        guard state.demo == nil else { return }
        Task { @MainActor in
            let clipboard = NSPasteboard.general.string(forType: .string) ?? ""
            var text = ""
            if autoCopy {
                text = await SelectionGrabber.copySelection() ?? clipboard
            }
            let panel = self.panel ?? makePanel()
            state.present(text: text)
            applyHeight()

            let mouse = NSEvent.mouseLocation
            let size = NSSize(width: QI.windowWidth, height: min(max(state.windowHeight, 60), 600))
            var origin = NSPoint(x: mouse.x - size.width / 2, y: mouse.y - size.height / 2)
            origin = WindowDragger.clamp(origin: origin, size: size, near: mouse)
            panel.setFrame(NSRect(origin: origin, size: size), display: true)
            panel.makeKeyAndOrderFront(nil)
            state.isOpen = true
        }
    }

    func hide() {
        panel?.orderOut(nil)
        state.isOpen = false
    }

    // MARK: NSWindowDelegate

    func windowDidResignKey(_ notification: Notification) {
        if !state.isPinned, state.demo == nil { hide() }
    }
}
