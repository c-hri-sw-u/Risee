import SwiftUI
import AppKit

final class KeyTextView: NSTextView {
    var onKey: ((NSEvent) -> Bool)?
    var onBlur: (() -> Void)?
    /// The selection changed and the mouse was let go. True if the user did it.
    var onSelect: ((Bool) -> Void)?
    /// Set while the app itself changes the selection.
    var selectsByItself = false
    var placeholder = "" { didSet { if placeholder != oldValue { needsDisplay = true } } }
    var placeholderColor = NSColor.placeholderTextColor

    /// Drawn by the same layout as the text, so the line does not move when typing starts.
    /// `string` includes what an input method is composing, so the placeholder hides for that too.
    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        guard string.isEmpty, !placeholder.isEmpty, let width = textContainer?.size.width else { return }
        let layout = LineLayout(placeholder, color: placeholderColor, width: width)
        layout.manager.drawGlyphs(forGlyphRange: layout.manager.glyphRange(for: layout.container), at: textContainerOrigin)
    }

    /// New text takes over the font of the text it replaces, which for Korean or Chinese is a fallback
    /// font. Left alone, English that follows Korean would be drawn in the Korean font.
    func resetFont() {
        guard !hasMarkedText(), let storage = textStorage else { return }
        storage.addAttribute(.font, value: LineLayout.font, range: NSRange(location: 0, length: storage.length))
        typingAttributes[.font] = LineLayout.font
    }

    override func setMarkedText(_ string: Any, selectedRange: NSRange, replacementRange: NSRange) {
        super.setMarkedText(string, selectedRange: selectedRange, replacementRange: replacementRange)
        needsDisplay = true
    }

    override func didChangeText() {
        super.didChangeText()
        needsDisplay = true
    }

    override func setSelectedRanges(_ ranges: [NSValue], affinity: NSSelectionAffinity, stillSelecting: Bool) {
        super.setSelectedRanges(ranges, affinity: affinity, stillSelecting: stillSelecting)
        if !stillSelecting { onSelect?(!selectsByItself) }
    }

    /// The first and the last selected line, as far as they are in view, from the top left of the view's box.
    func selectedLines() -> (first: CGRect, last: CGRect)? {
        guard let manager = layoutManager, let container = textContainer, let clip = enclosingScrollView?.contentView,
              selectedRange().length > 0 else { return nil }
        let glyphs = manager.glyphRange(forCharacterRange: selectedRange(), actualCharacterRange: nil)
        guard glyphs.length > 0 else { return nil }
        func line(_ glyph: Int) -> CGRect {
            var range = NSRange()
            let whole = manager.lineFragmentRect(forGlyphAt: glyph, effectiveRange: &range)
            let part = manager.boundingRect(forGlyphRange: NSIntersectionRange(range, glyphs), in: container)
            var r = CGRect(x: part.minX, y: whole.minY, width: part.width, height: whole.height)
                .offsetBy(dx: textContainerOrigin.x - clip.bounds.minX, dy: textContainerOrigin.y - clip.bounds.minY)
            r.origin.y = min(max(r.minY, 0), max(clip.bounds.height - r.height, 0))
            return r
        }
        return (line(glyphs.location), line(NSMaxRange(glyphs) - 1))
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

/// How much text is scrolled out of sight above and below, up to the length of the fade.
struct HiddenText: Equatable {
    static let fade: CGFloat = 24
    var above: CGFloat = 0
    var below: CGFloat = 0
}

/// Fades the edges behind which there is more text. The fade grows with the scrolling, so it never pops in.
struct ScrollFade: View {
    let hidden: HiddenText

    var body: some View {
        VStack(spacing: 0) {
            edge(hidden.above, from: .top, to: .bottom)
            Color.black
            edge(hidden.below, from: .bottom, to: .top)
        }
    }

    private func edge(_ amount: CGFloat, from: UnitPoint, to: UnitPoint) -> some View {
        LinearGradient(colors: [.black.opacity(1 - amount / HiddenText.fade), .black], startPoint: from, endPoint: to)
            .frame(height: HiddenText.fade)
    }
}

/// Multi-line text field that reports its natural height (like the auto-growing <textarea>).
struct GrowingTextView: NSViewRepresentable {
    @Binding var text: String
    @Binding var height: CGFloat
    @Binding var hidden: HiddenText
    var textColor: NSColor
    var focusToken: Int = 0
    var selectAllOnFocus: Bool = false
    var placeholder = ""
    var placeholderColor = NSColor.placeholderTextColor
    var onKey: ((NSEvent) -> Bool)? = nil
    var onBlur: (() -> Void)? = nil
    var isEditable = true
    var side: TextSide = .input
    var highlights: [NSRange] = []
    /// Words saved to History before, tinted more softly than the highlights.
    var known: [NSRange] = []
    /// The bubble is about a selection in the other box, so this one's is given up.
    var dropsSelection = false
    var onSelect: ((TextSelection?) -> Void)? = nil
    /// The selection is the same but somewhere else on screen.
    var onScrollSelection: ((TextSelection) -> Void)? = nil

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeNSView(context: Context) -> NSScrollView {
        let scroll = NSScrollView()
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = false
        scroll.hasHorizontalScroller = false
        scroll.borderType = .noBorder
        scroll.autohidesScrollers = true

        let tv = KeyTextView(usingTextLayoutManager: false)   // LineLayout needs NSLayoutManager
        tv.layoutManager?.delegate = FixedLines.shared
        tv.isRichText = false
        tv.allowsUndo = true
        tv.drawsBackground = false
        tv.font = LineLayout.font
        tv.defaultParagraphStyle = LineLayout.paragraph
        tv.typingAttributes = LineLayout.attributes(color: textColor)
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
        // In this order: a text view that gets its text before it is in the scroll view grows upwards,
        // ends up above the top, and a long text then opens already scrolled down.
        scroll.documentView = tv
        tv.string = text
        tv.setFrameOrigin(.zero)
        context.coordinator.textView = tv
        tv.onSelect = { [weak coordinator = context.coordinator] byUser in coordinator?.selected(byUser: byUser) }
        scroll.contentView.postsBoundsChangedNotifications = true
        scroll.contentView.postsFrameChangedNotifications = true
        tv.postsFrameChangedNotifications = true
        let moved = #selector(Coordinator.scrolled)
        NotificationCenter.default.addObserver(context.coordinator, selector: moved, name: NSView.boundsDidChangeNotification, object: scroll.contentView)
        let resized = #selector(Coordinator.resized)
        NotificationCenter.default.addObserver(context.coordinator, selector: resized, name: NSView.frameDidChangeNotification, object: scroll.contentView)
        NotificationCenter.default.addObserver(context.coordinator, selector: resized, name: NSView.frameDidChangeNotification, object: tv)
        NotificationCenter.default.addObserver(context.coordinator, selector: #selector(Coordinator.userScrolls), name: NSScrollView.willStartLiveScrollNotification, object: scroll)
        return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        context.coordinator.parent = self
        guard let tv = context.coordinator.textView else { return }
        tv.onKey = onKey
        tv.onBlur = onBlur
        tv.placeholderColor = placeholderColor
        tv.placeholder = placeholder
        tv.textColor = textColor
        tv.insertionPointColor = textColor
        if tv.string != text, !tv.hasMarkedText() {
            tv.string = text
            tv.resetFont()
            context.coordinator.staysAtTop = true
            context.coordinator.resized()
            tv.needsDisplay = true
            context.coordinator.shownHighlights = []
            context.coordinator.shownKnown = []
        }
        if tv.isEditable != isEditable { tv.isEditable = isEditable }
        context.coordinator.measure()
        context.coordinator.showHighlights()
        if dropsSelection, tv.selectedRange().length > 0, tv.window?.firstResponder !== tv {
            let end = NSMaxRange(tv.selectedRange())
            let report = tv.onSelect
            tv.onSelect = nil
            tv.setSelectedRange(NSRange(location: end, length: 0))
            tv.onSelect = report
        }
        if context.coordinator.lastFocusToken != focusToken {
            context.coordinator.lastFocusToken = focusToken
            DispatchQueue.main.async {
                tv.window?.makeFirstResponder(tv)
                if selectAllOnFocus {
                    tv.selectsByItself = true
                    tv.selectAll(nil)
                    tv.selectsByItself = false
                }
            }
        }
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        var parent: GrowingTextView
        weak var textView: KeyTextView?
        var lastFocusToken = -1
        /// New text is read from its top. While the box grows to fit it, AppKit scrolls it down, so it
        /// is put back until the user types or scrolls.
        var staysAtTop = true

        var shownHighlights: [NSRange] = []
        var shownKnown: [NSRange] = []

        init(_ parent: GrowingTextView) { self.parent = parent }

        // MARK: Selection

        /// Selecting everything when the panel opens is not a selection the user made.
        func selected(byUser: Bool) {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.parent.onSelect?(byUser ? self.selection() : nil)
                self.hasBubble = byUser && self.textView?.selectedRange().length ?? 0 > 0
            }
        }
        private var hasBubble = false

        private func selection() -> TextSelection? {
            guard let tv = textView, !tv.hasMarkedText(), let lines = tv.selectedLines() else { return nil }
            let range = tv.selectedRange()
            return TextSelection(side: parent.side, range: range, text: (tv.string as NSString).substring(with: range),
                                 first: lines.first, last: lines.last)
        }

        func showHighlights() {
            guard let tv = textView, let manager = tv.layoutManager,
                  shownHighlights != parent.highlights || shownKnown != parent.known else { return }
            let moved = shownHighlights != parent.highlights
            shownHighlights = parent.highlights
            shownKnown = parent.known
            let all = NSRange(location: 0, length: (tv.string as NSString).length)
            manager.removeTemporaryAttribute(.backgroundColor, forCharacterRange: all)
            for r in shownKnown where NSMaxRange(r) <= all.length {
                manager.addTemporaryAttribute(.backgroundColor, value: TextTint.known, forCharacterRange: r)
            }
            let ranges = shownHighlights.filter { NSMaxRange($0) <= all.length }
            for r in ranges { manager.addTemporaryAttribute(.backgroundColor, value: TextTint.background, forCharacterRange: r) }
            if moved, let first = ranges.first, tv.selectedRange() != first {
                staysAtTop = false
                DispatchQueue.main.async { tv.scrollRangeToVisible(first) }
            }
        }

        func textDidChange(_ notification: Notification) {
            guard let tv = textView else { return }
            staysAtTop = false
            tv.resetFont()
            parent.text = tv.string
            measure()
        }

        @objc func userScrolls() { staysAtTop = false }

        @objc func resized() {
            DispatchQueue.main.async { [weak self] in
                guard let self, self.staysAtTop, let scroll = self.textView?.enclosingScrollView,
                      scroll.contentView.bounds.minY != 0 else { return }
                scroll.contentView.scroll(to: .zero)
                scroll.reflectScrolledClipView(scroll.contentView)
            }
            scrolled()
        }

        @objc func scrolled() {
            // Later, because this can arrive while SwiftUI is laying out the view.
            DispatchQueue.main.async { [weak self] in
                guard let self, let tv = self.textView, let clip = tv.enclosingScrollView?.contentView else { return }
                func amount(_ distance: CGFloat) -> CGFloat {
                    min(max(distance - BoxMetrics.verticalInset, 0), HiddenText.fade)
                }
                let now = HiddenText(above: amount(clip.bounds.minY), below: amount(tv.frame.height - clip.bounds.maxY))
                if now != self.parent.hidden { self.parent.hidden = now }
                if self.hasBubble, !self.parent.dropsSelection, let selection = self.selection() {
                    self.parent.onScrollSelection?(selection)
                }
            }
        }

        func measure() {
            guard let tv = textView else { return }
            let h = BoxMetrics.height(of: tv.string)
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
    static let verticalInset: CGFloat = (QI.minBoxHeight - LineLayout.lineHeight) / 2
    static let leadingPadding: CGFloat = 16
    static let tallThreshold: CGFloat = 65

    static func isTall(_ height: CGFloat) -> Bool { height > tallThreshold }
    static func trailingPadding(tall: Bool) -> CGFloat { tall ? 48 : 80 }

    static func height(of text: String) -> CGFloat {
        let narrow = naturalHeight(of: text, tall: false)
        guard isTall(narrow) else { return max(QI.minBoxHeight, narrow) }
        let wide = naturalHeight(of: text, tall: true)
        return min(max(wide, tallThreshold + 1), QI.maxBoxHeight)
    }

    private static func naturalHeight(of text: String, tall: Bool) -> CGFloat {
        let width = QI.frameWidth - leadingPadding - trailingPadding(tall: tall)
        let layout = LineLayout(text.isEmpty ? " " : text, width: width)
        layout.manager.ensureLayout(for: layout.container)
        return (layout.manager.usedRect(for: layout.container).height + verticalInset * 2).rounded(.up)
    }
}

/// Text laid out the way the boxes show it: every line equally tall. Left alone, a line grows when
/// it holds Chinese or emoji, because those come from a taller fallback font.
struct LineLayout {
    static let font = NSFont.systemFont(ofSize: 14)
    static let lineHeight: CGFloat = 20
    /// Distance from the top of a line to its baseline, with the font centred in the line.
    static let baseline = ((lineHeight + font.ascender + font.descender) / 2).rounded()
    static let paragraph: NSParagraphStyle = {
        let p = NSMutableParagraphStyle()
        p.minimumLineHeight = lineHeight
        p.maximumLineHeight = lineHeight
        return p
    }()

    static func attributes(color: NSColor) -> [NSAttributedString.Key: Any] {
        [.font: font, .paragraphStyle: paragraph, .foregroundColor: color]
    }

    let storage: NSTextStorage   // owns the layout manager
    let manager = NSLayoutManager()
    let container: NSTextContainer

    init(_ text: String, color: NSColor = .textColor, width: CGFloat) {
        storage = NSTextStorage(string: text, attributes: Self.attributes(color: color))
        container = NSTextContainer(size: NSSize(width: width, height: .greatestFiniteMagnitude))
        container.lineFragmentPadding = 0
        manager.delegate = FixedLines.shared
        manager.addTextContainer(container)
        storage.addLayoutManager(manager)
    }
}

final class FixedLines: NSObject, NSLayoutManagerDelegate {
    static let shared = FixedLines()

    func layoutManager(_ layoutManager: NSLayoutManager,
                       shouldSetLineFragmentRect lineFragmentRect: UnsafeMutablePointer<NSRect>,
                       lineFragmentUsedRect: UnsafeMutablePointer<NSRect>,
                       baselineOffset: UnsafeMutablePointer<CGFloat>,
                       in textContainer: NSTextContainer, forGlyphRange glyphRange: NSRange) -> Bool {
        lineFragmentRect.pointee.size.height = LineLayout.lineHeight
        lineFragmentUsedRect.pointee.size.height = LineLayout.lineHeight
        baselineOffset.pointee = LineLayout.baseline
        return true
    }
}
