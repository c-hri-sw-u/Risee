import AppKit
import SwiftUI

@MainActor
final class EyeController {
    let state = EyeState()
    private var panel: FloatingPanel?
    private let dragger = WindowDragger(window: nil)
    private let width: CGFloat = 200
    private var model: AppModel { .shared }

    var isVisible: Bool { panel?.isVisible ?? false }

    init(openHistory: @escaping () -> Void, openSettings: @escaping () -> Void) {
        state.onOpenHistory = openHistory
        state.onOpenSettings = openSettings
        state.onHeight = { [weak self] h in self?.setHeight(h) }
        dragger.onMoved = { [weak self] origin in
            self?.model.config.eyeOrigin = origin
            self?.updateSide()
        }
    }

    private func makePanel() -> FloatingPanel {
        let panel = FloatingPanel(size: NSSize(width: width, height: 160))
        panel.allowsKey = false          // never steal typing focus from other apps
        panel.level = .floating
        let host = FirstMouseHostingView(rootView: EyeView(state: state, dragger: dragger))
        host.sizingOptions = []
        panel.contentView = host
        dragger.attach(panel)

        let origin = model.config.eyeOrigin ?? defaultOrigin(height: 160)
        let clamped = WindowDragger.clamp(origin: origin, size: panel.frame.size,
                                          near: NSPoint(x: origin.x + 10, y: origin.y + 10))
        panel.setFrameOrigin(clamped)
        self.panel = panel
        updateSide()
        return panel
    }

    private func defaultOrigin(height: CGFloat) -> NSPoint {
        let frame = NSScreen.main?.frame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        return NSPoint(x: frame.maxX - 520, y: frame.maxY - 100 - height)
    }

    func show() {
        let panel = self.panel ?? makePanel()
        panel.orderFrontRegardless()
        model.config.eyeVisible = true
    }

    func hide() {
        panel?.orderOut(nil)
        model.config.eyeVisible = false
    }

    func toggle() { isVisible ? hide() : show() }

    private func setHeight(_ h: CGFloat) {
        guard let panel else { return }
        let height = min(max(h, 40), 600)
        var frame = panel.frame
        guard abs(frame.height - height) > 0.5 else { return }
        frame.origin.y += frame.height - height   // keep the top edge in place
        frame.size.height = height
        panel.setFrame(frame, display: true)
    }

    private func updateSide() {
        guard let panel else { return }
        let screen = panel.screen ?? NSScreen.main
        let mid = screen?.frame.midX ?? 0
        state.isLeftSide = panel.frame.minX < mid
    }
}
