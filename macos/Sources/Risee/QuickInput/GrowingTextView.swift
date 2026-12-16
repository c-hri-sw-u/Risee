import SwiftUI
import AppKit

final class KeyTextView: NSTextView {
    var onKey: ((NSEvent) -> Bool)?
    var onBlur: (() -> Void)?

    override func keyDown(with event: NSEvent) {
        if onKey?(event) == true { return }
        super.keyDown(with: event)
    }

    override func resignFirstResponder() -> Bool {
        let ok = super.resignFirstResponder()
        if ok { onBlur?() }
        return ok
    }
}

/// Multi-line text field that reports its natural height (like the auto-growing <textarea>).
struct GrowingTextView: NSViewRepresentable {
    @Binding var text: String
    @Binding var height: CGFloat
    var textColor: NSColor
    var font: NSFont = .systemFont(ofSize: 14)
    var minHeight: CGFloat = QI.minBoxHeight
    var maxHeight: CGFloat = QI.maxBoxHeight
    var verticalInset: CGFloat = 10
    var focusToken: Int = 0
    var selectAllOnFocus: Bool = false
    var onKey: ((NSEvent) -> Bool)? = nil
    var onBlur: (() -> Void)? = nil

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeNSView(context: Context) -> NSScrollView {
        let scroll = NSScrollView()
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = false
        scroll.hasHorizontalScroller = false
        scroll.borderType = .noBorder
        scroll.autohidesScrollers = true

        let tv = KeyTextView()
        tv.isRichText = false
        tv.allowsUndo = true
        tv.drawsBackground = false
        tv.font = font
        tv.textColor = textColor
        tv.insertionPointColor = textColor
        tv.textContainerInset = NSSize(width: 0, height: verticalInset)
        tv.textContainer?.lineFragmentPadding = 0
        tv.textContainer?.widthTracksTextView = true
        tv.isVerticallyResizable = true
        tv.isHorizontallyResizable = false
        tv.autoresizingMask = [.width]
        tv.isAutomaticQuoteSubstitutionEnabled = false
        tv.isAutomaticDashSubstitutionEnabled = false
        tv.isAutomaticTextReplacementEnabled = false
        tv.delegate = context.coordinator
        tv.string = text
        scroll.documentView = tv
        context.coordinator.textView = tv
        return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        context.coordinator.parent = self
        guard let tv = context.coordinator.textView else { return }
        tv.onKey = onKey
        tv.onBlur = onBlur
        tv.textColor = textColor
        tv.insertionPointColor = textColor
        if tv.string != text {
            tv.string = text
        }
        context.coordinator.measure()
        if context.coordinator.lastFocusToken != focusToken {
            context.coordinator.lastFocusToken = focusToken
            DispatchQueue.main.async {
                tv.window?.makeFirstResponder(tv)
                if selectAllOnFocus { tv.selectAll(nil) }
            }
        }
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        var parent: GrowingTextView
        weak var textView: KeyTextView?
        var lastFocusToken = -1

        init(_ parent: GrowingTextView) { self.parent = parent }

        func textDidChange(_ notification: Notification) {
            guard let tv = textView else { return }
            parent.text = tv.string
            measure()
        }

        func measure() {
            guard let tv = textView, let lm = tv.layoutManager, let tc = tv.textContainer else { return }
            lm.ensureLayout(for: tc)
            let used = lm.usedRect(for: tc).height
            let natural = used + parent.verticalInset * 2 + 6
            let h = min(max(parent.minHeight, natural.rounded(.up)), parent.maxHeight)
            if abs(h - parent.height) > 0.5 {
                DispatchQueue.main.async { self.parent.height = h }
            }
        }
    }
}
