import SwiftUI
import AppKit

final class KeyTextView: NSTextView {
    var onKey: ((NSEvent) -> Bool)?
    var onBlur: (() -> Void)?
    /// Called when an input method starts or stops composing. That text is on screen but is not
    /// reported as a text change until it is committed.
    var onComposing: ((Bool) -> Void)?
    private var wasComposing = false

    private func reportComposing() {
        let composing = hasMarkedText()
        guard composing != wasComposing else { return }
        wasComposing = composing
        onComposing?(composing)
    }

    override func setMarkedText(_ string: Any, selectedRange: NSRange, replacementRange: NSRange) {
        super.setMarkedText(string, selectedRange: selectedRange, replacementRange: replacementRange)
        reportComposing()
    }

    override func unmarkText() {
        super.unmarkText()
        reportComposing()
    }

    override func insertText(_ string: Any, replacementRange: NSRange) {
        super.insertText(string, replacementRange: replacementRange)
        reportComposing()
    }

    override func keyDown(with event: NSEvent) {
        // While an input method is composing (e.g. Pinyin), Return, Esc and arrows belong to it.
        if !hasMarkedText(), onKey?(event) == true { return }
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
    var focusToken: Int = 0
    var selectAllOnFocus: Bool = false
    var onKey: ((NSEvent) -> Bool)? = nil
    var onBlur: (() -> Void)? = nil
    var onComposing: ((Bool) -> Void)? = nil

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
        tv.textContainerInset = NSSize(width: 0, height: BoxMetrics.verticalInset)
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
        tv.onComposing = onComposing
        tv.textColor = textColor
        tv.insertionPointColor = textColor
        if tv.string != text, !tv.hasMarkedText() {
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
            guard let tv = textView else { return }
            let h = BoxMetrics.height(of: tv.string, font: parent.font)
            if abs(h - parent.height) > 0.5 {
                DispatchQueue.main.async { self.parent.height = h }
            }
        }
    }
}

/// Height of the input/output boxes as a pure function of the text.
///
/// A tall box stacks its buttons and so gives the text more width. Measuring the live text view fed
/// that back into the height: some texts wrap to 3 lines when narrow (→ tall) but 2 when wide
/// (→ short), and the box flipped between the two forever. Here the narrow width alone decides.
enum BoxMetrics {
    static let verticalInset: CGFloat = 10
    static let leadingPadding: CGFloat = 16
    static let tallThreshold: CGFloat = 65

    static func isTall(_ height: CGFloat) -> Bool { height > tallThreshold }
    static func trailingPadding(tall: Bool) -> CGFloat { tall ? 48 : 80 }

    static func height(of text: String, font: NSFont) -> CGFloat {
        let narrow = naturalHeight(of: text, font: font, tall: false)
        guard isTall(narrow) else { return max(QI.minBoxHeight, narrow) }
        let wide = naturalHeight(of: text, font: font, tall: true)
        return min(max(wide, tallThreshold + 1), QI.maxBoxHeight)
    }

    private static func naturalHeight(of text: String, font: NSFont, tall: Bool) -> CGFloat {
        let width = QI.frameWidth - leadingPadding - trailingPadding(tall: tall)
        let storage = NSTextStorage(string: text, attributes: [.font: font])
        let container = NSTextContainer(size: NSSize(width: width, height: .greatestFiniteMagnitude))
        container.lineFragmentPadding = 0
        let layout = NSLayoutManager()
        layout.addTextContainer(container)
        storage.addLayoutManager(layout)
        layout.ensureLayout(for: container)
        return (layout.usedRect(for: container).height + verticalInset * 2 + 6).rounded(.up)
    }
}
