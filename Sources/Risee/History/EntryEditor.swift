import AppKit
import SwiftUI

/// Edits a history text in place. Return or clicking elsewhere saves, Esc cancels, ⇧Return or ⌥Return
/// starts a new line. Grows with the text.
struct EntryEditor: NSViewRepresentable {
    let text: String
    let onSave: (String) -> Void
    let onCancel: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeNSView(context: Context) -> KeyTextView {
        let tv = KeyTextView(usingTextLayoutManager: false)
        tv.isRichText = false
        tv.allowsUndo = true
        tv.drawsBackground = false
        tv.font = .preferredFont(forTextStyle: .body)
        tv.textColor = .textColor
        tv.textContainerInset = .zero
        tv.textContainer?.lineFragmentPadding = 0
        tv.textContainer?.widthTracksTextView = true
        tv.isAutomaticQuoteSubstitutionEnabled = false
        tv.isAutomaticDashSubstitutionEnabled = false
        tv.string = text
        tv.delegate = context.coordinator
        let c = context.coordinator
        tv.onKey = { [weak tv] event in
            guard let tv else { return false }
            switch event.keyCode {
            case 36, 76:
                if !event.modifierFlags.isDisjoint(with: [.shift, .option]) { tv.insertNewlineIgnoringFieldEditor(nil) } else { c.finish(tv.string) }
                return true
            case 53: c.finish(nil); return true
            default: return false
            }
        }
        tv.onBlur = { [weak tv] in if let tv { c.finish(tv.string) } }
        DispatchQueue.main.async { [weak tv] in
            guard let tv else { return }
            tv.window?.makeFirstResponder(tv)
            tv.setSelectedRange(NSRange(location: (tv.string as NSString).length, length: 0))
        }
        return tv
    }

    func updateNSView(_ tv: KeyTextView, context: Context) { context.coordinator.parent = self }

    func sizeThatFits(_ proposal: ProposedViewSize, nsView tv: KeyTextView, context: Context) -> CGSize? {
        let width = max(proposal.width ?? 300, 40)
        guard width.isFinite else { return nil }
        let font = tv.font ?? .systemFont(ofSize: 13)
        // A last empty line counts too.
        let text = tv.string.isEmpty || tv.string.hasSuffix("\n") ? tv.string + " " : tv.string
        let r = NSAttributedString(string: text, attributes: [.font: font])
            .boundingRect(with: NSSize(width: width, height: .greatestFiniteMagnitude), options: [.usesLineFragmentOrigin, .usesFontLeading])
        return CGSize(width: width, height: r.height.rounded(.up))
    }

    static func dismantleNSView(_ tv: KeyTextView, coordinator: Coordinator) {
        // Scrolled away or filtered out while editing: what was typed is kept.
        coordinator.finish(tv.string)
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        var parent: EntryEditor
        private var done = false
        init(_ parent: EntryEditor) { self.parent = parent }

        func textDidChange(_ note: Notification) { (note.object as? NSView)?.invalidateIntrinsicContentSize() }

        /// Once only: ending the editing also takes the focus away.
        func finish(_ text: String?) {
            guard !done else { return }
            done = true
            let parent = parent
            DispatchQueue.main.async { if let text { parent.onSave(text) } else { parent.onCancel() } }
        }
    }
}
