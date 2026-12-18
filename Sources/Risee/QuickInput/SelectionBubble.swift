import SwiftUI
import Observation

/// What is selected in one of the two boxes. The rects are the first and last selected line, as far as
/// they are in view, in the coordinates of that box's text.
struct TextSelection: Equatable {
    var side: TextSide
    var range: NSRange
    var text: String
    var first: CGRect
    var last: CGRect
}

/// The bubble over a selection in the quick panel: show the matching part, read aloud, add to history.
/// It stays until the selection or a text changes, so the three can be used one after another.
@MainActor
@Observable
final class SelectionBubble {
    enum Match: Equatable { case none, loading, found([NSRange]), missing, failed(String) }

    static let speechId = "quick-selection"

    private(set) var selection: TextSelection?
    private(set) var match: Match = .none
    /// The history entry made from this selection.
    var savedId: String? {
        guard let entryId, AppModel.shared.history.contains(where: { $0.id == entryId && $0.deletedAt == nil }) else { return nil }
        return entryId
    }
    private var entryId: String?
    private(set) var isSaving = false

    @ObservationIgnored weak var owner: QuickInputState?
    /// Asks the model. Tests answer by themselves.
    @ObservationIgnored var ask: ([ChatMessage]) async throws -> String = {
        try await LLMClient.complete(messages: $0, settings: AppModel.shared.config.provider)
    }
    /// Finds the match without a model, in the tour.
    @ObservationIgnored var lookUp: ((TextSide, NSRange) -> [NSRange])?
    @ObservationIgnored var hasKey: () -> Bool = { Keychain.apiKey(for: AppModel.shared.config.provider.kind) != nil }
    @ObservationIgnored private var lookup: Task<[NSRange], Error>?
    /// What was highlighted or saved, by the pair of texts it is in.
    @ObservationIgnored private var links: [String: [Link]] = [:]

    private struct Link {
        let side: TextSide
        let range: NSRange
        let text: String
        var matches: [NSRange] = []
        var matchTexts: [String] = []
        var isHighlighted = false
        var entryId: String?

        /// The parts of the other text to highlight if this is selected: the matches, or from the other
        /// side what they belong to. Nil if this link is about something else.
        func parts(side: TextSide, range: NSRange) -> [NSRange]? {
            if side == self.side { return range == self.range ? matches : nil }
            return matches.contains(range) ? [self.range] : nil
        }
        func parts(side: TextSide, text: String) -> [NSRange]? {
            if side == self.side { return text == self.text ? matches : nil }
            return matchTexts.contains(text) ? [self.range] : nil
        }
    }
    /// Whether the matching part can be looked up: there is a result, and a key to ask with.
    private(set) var canMatch = false

    // MARK: Selection

    func select(_ new: TextSelection?) {
        if let new, let old = selection, new.side == old.side, new.range == old.range, new.text == old.text {
            if new != old { selection = new }   // only scrolled
            return
        }
        clear()
        guard let new, !new.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        canMatch = owner?.result != nil && (lookUp != nil || hasKey())
        selection = new
        // The same words again, or the part that matched them: as it was before.
        let known = known(anywhere: true)
        if canMatch, let hit = known.first(where: { $0.link.isHighlighted }) { match = .found(hit.parts) }
        entryId = known.first { hit in AppModel.shared.history.contains { $0.id == hit.link.entryId && $0.deletedAt == nil } }?.link.entryId
    }

    private var group: String {
        guard let owner else { return "" }
        return [owner.result?.processId ?? "", owner.value, owner.output].joined(separator: "\u{1}")
    }

    /// The selection without spaces at its ends, which make no difference.
    private var words: (side: TextSide, range: NSRange, text: String)? {
        guard let selection else { return nil }
        let text = selection.text.trimmingCharacters(in: .whitespacesAndNewlines)
        let start = (selection.text as NSString).rangeOfCharacter(from: .whitespacesAndNewlines.inverted).location
        guard start != NSNotFound else { return nil }
        return (selection.side, NSRange(location: selection.range.location + start, length: (text as NSString).length), text)
    }

    /// The links the selection is part of: first those in the same place, then the same words elsewhere.
    private func known(anywhere: Bool) -> [(link: Link, index: Int, parts: [NSRange])] {
        guard let words else { return [] }
        let all = Array((links[group] ?? []).enumerated()).reversed()   // the latest first
        let here = all.compactMap { i, link in link.parts(side: words.side, range: words.range).map { (link: link, index: i, parts: $0) } }
        guard anywhere else { return here }
        return here + all.compactMap { i, link in
            here.contains { $0.index == i } ? nil : link.parts(side: words.side, text: words.text).map { (link: link, index: i, parts: $0) }
        }
    }

    private func updateLink(_ change: (inout Link) -> Void) {
        guard let words else { return }
        if links.count > 50 { links.removeAll() }
        var all = links[group] ?? []
        let i = all.firstIndex { $0.side == words.side && $0.range == words.range } ?? all.count
        if i == all.count { all.append(Link(side: words.side, range: words.range, text: words.text)) }
        change(&all[i])
        links[group] = all
    }

    /// Also forgets what was highlighted and saved.
    func forget() {
        clear()
        links = [:]
    }

    func clear() {
        lookup?.cancel()
        lookup = nil
        if Speech.shared.playingId == Self.speechId { Speech.shared.stop() }
        if selection != nil { selection = nil }
        if match != .none { match = .none }
        if entryId != nil { entryId = nil }
        if isSaving { isSaving = false }
    }

    /// What to tint in a box: the match, and the selection it belongs to.
    func highlights(in side: TextSide) -> [NSRange] {
        guard let selection, case .found(let ranges) = match else { return [] }
        return side == selection.side ? [selection.range] : ranges
    }

    /// The word saved to History before that the selection is: inside it, or it with only punctuation
    /// around. The newest entry if it was saved more than once.
    var known: KnownWord? {
        guard let words, let owner else { return nil }
        let text = owner.text(of: words.side) as NSString
        return owner.known(in: words.side).first { hit in
            let r = hit.range, w = words.range
            if r.location <= w.location, NSMaxRange(w) <= NSMaxRange(r) { return true }
            guard w.location <= r.location, NSMaxRange(r) <= NSMaxRange(w), NSMaxRange(w) <= text.length else { return false }
            let rest = text.substring(with: NSRange(location: w.location, length: r.location - w.location))
                + text.substring(with: NSRange(location: NSMaxRange(r), length: NSMaxRange(w) - NSMaxRange(r)))
            return rest.trimmingCharacters(in: .whitespacesAndNewlines.union(.punctuationCharacters).union(.symbols)).isEmpty
        }
    }

    /// How many saved entries have the words of `known`, each with its own other half.
    var knownCount: Int {
        guard let known else { return 0 }
        return SavedWords.entries(with: known.words, in: AppModel.shared.history).count
    }

    /// Opens History at the entry, or, when the words were saved more than once, at all of them together.
    func openKnown() {
        guard let known else { return }
        owner?.onOpenHistory(knownCount > 1 ? .words(known.words) : .entry(known.entryId))
    }

    /// Whether the selection in this box is left over from before the one the bubble is about.
    func isStale(_ side: TextSide) -> Bool { selection.map { $0.side != side } ?? false }

    // MARK: Buttons

    func toggleMatch() {
        switch match {
        case .loading: return
        case .found:
            match = .none
            for hit in known(anywhere: true) { links[group]?[hit.index].isHighlighted = false }
        case .none, .missing, .failed: Task { await findMatch() }
        }
    }

    /// The matching ranges in the other box. Asks only once for the same selection.
    @discardableResult
    func findMatch() async -> [NSRange] {
        guard canMatch, let owner, let selection else { return [] }
        if case .found(let ranges) = match { return ranges }
        let input = owner.value, output = owner.output
        if let hit = known(anywhere: false).first(where: { !$0.parts.isEmpty }) {
            links[group]?[hit.index].isHighlighted = true
            match = .found(hit.parts)
            completeSaved()
            return hit.parts
        }

        let task: Task<[NSRange], Error>
        if let lookup { task = lookup } else {
            match = .loading
            let own = (selection.side == .input ? input : output) as NSString
            let position = (Double(selection.range.location) + Double(selection.range.length) / 2) / Double(max(own.length, 1))
            let messages = TextMatch.messages(input: input, output: output, side: selection.side, range: selection.range,
                                              action: AppModel.shared.action(id: owner.result?.processId)?.name)
            task = Task { [ask, lookUp] in
                if let lookUp {
                    try await Task.sleep(nanoseconds: 400_000_000)
                    return lookUp(selection.side, selection.range)
                }
                let reply = try await ask(messages)
                return TextMatch.ranges(reply: reply, in: selection.side == .input ? output : input, position: position) ?? []
            }
            lookup = task
        }
        let result = await task.result
        // Highlight and Add to History can wait for the same answer. Or something else is selected by now.
        guard lookup == task else {
            if case .found(let ranges) = match { return ranges }
            return []
        }
        lookup = nil
        switch result {
        case .success(let ranges) where !ranges.isEmpty:
            let other = owner.text(of: selection.side.other) as NSString
            updateLink {
                $0.matches = ranges
                $0.matchTexts = ranges.map { other.substring(with: $0) }
                $0.isHighlighted = true
            }
            match = .found(ranges)
            completeSaved()
            return ranges
        case .success: match = .missing
        case .failure(let error): match = .failed(error.localizedDescription)
        }
        return []
    }

    var language: String? {
        guard let selection, let owner else { return nil }
        return owner.language(of: selection.text, on: selection.side)
    }

    func speak() {
        guard let selection else { return }
        Speech.shared.toggle(selection.text, languageId: language, id: Self.speechId)
    }

    /// Saves the selection and the highlighted part as a pair. Nothing highlighted: the other half stays
    /// empty, and can be filled in later. A second click takes the entry out again.
    func toggleSaved() async {
        if let savedId {
            AppModel.shared.deleteHistoryForever(id: savedId)
            entryId = nil
            return
        }
        guard let start = selection, let owner, !isSaving else { return }
        if match == .loading {
            isSaving = true
            await findMatch()
            guard isSaving, selection?.range == start.range, selection?.side == start.side else { return }
            isSaving = false
        }
        let pair = pair(start, owner)
        let processId = owner.result?.processId ?? owner.model.action(id: owner.selectedProcessId)?.id
            ?? owner.model.actions.first?.id ?? ""
        let id = AppModel.shared.addHistory(
            processId: processId, input: pair.input, output: pair.output,
            inputLanguage: owner.language(of: pair.input, on: .input),
            outputLanguage: owner.language(of: pair.output, on: .output), fromSelection: true,
            isDemo: owner.demo != nil)
        entryId = id
        updateLink { $0.entryId = id }
    }

    private func pair(_ selection: TextSelection, _ owner: QuickInputState) -> (input: String, output: String) {
        let mine = selection.text.trimmingCharacters(in: .whitespacesAndNewlines)
        var other = ""
        if case .found(let ranges) = match {
            let text = owner.text(of: selection.side.other) as NSString
            other = ranges.map { text.substring(with: $0) }.joined(separator: " … ")
        }
        return selection.side == .input ? (mine, other) : (other, mine)
    }

    /// Highlighted after it was saved: the empty half is known now.
    private func completeSaved() {
        guard let savedId, let selection, let owner,
              let entry = owner.model.history.first(where: { $0.id == savedId }) else { return }
        let side = selection.side.other
        guard (side == .input ? entry.input : entry.output).isEmpty else { return }
        let pair = pair(selection, owner)
        let text = side == .input ? pair.input : pair.output
        owner.model.editHistory(id: savedId, input: side == .input, text: text, language: owner.language(of: text, on: side))
    }
}

// MARK: - View

struct SelectionBubbleView: View {
    let bubble: SelectionBubble
    let palette: QIPalette
    let pointsDown: Bool
    /// How far the pointer is from the middle of the bubble.
    let pointerOffset: CGFloat

    static let height: CGFloat = 28
    static let pointer: CGFloat = 5
    private static let button: CGFloat = 28
    private static let font = NSFont.systemFont(ofSize: 11, weight: .medium)

    static func note(_ match: SelectionBubble.Match) -> String? {
        switch match {
        case .missing: return "No match"
        case .failed: return "Didn’t work"
        default: return nil
        }
    }

    static func width(_ bubble: SelectionBubble) -> CGFloat {
        let note = note(bubble.match).map { TextMetrics.width($0, font: font).rounded(.up) + 8 } ?? 0
        let known = bubble.known.map { KnownPart.width($0.other, count: bubble.knownCount) } ?? 0
        return button * (bubble.canMatch ? 3 : 2) + 8 + note + known
    }

    /// Above the selection. In the output, where it would cover the input, it goes below instead.
    /// All in the coordinates of the panel.
    static func place(first: CGRect, last: CGRect, width: CGFloat, keepBelow: CGFloat?, panelHeight: CGFloat)
        -> (origin: CGPoint, above: Bool) {
        let space = height + pointer + 2
        let top = first.minY - space
        let above = top >= (keepBelow ?? 0) || last.maxY + space > panelHeight
        let x = (above ? first : last).midX - width / 2
        return (CGPoint(x: min(max(x, 8), QI.windowWidth - 8 - width), y: above ? top : last.maxY + 2), above)
    }

    var body: some View {
        let match = bubble.match
        HStack(spacing: 0) {
            if let known = bubble.known {
                KnownPart(other: known.other, count: bubble.knownCount, palette: palette) { bubble.openKnown() }
            }
            if bubble.canMatch {
                let on: Bool = { if case .found = match { return true } else { return false } }()
                BubbleButton(palette: palette, isOn: on, help: help(match)) { bubble.toggleMatch() } label: {
                    if match == .loading { Spinner() } else { Image(systemName: "sparkle.magnifyingglass") }
                }
                if let note = Self.note(match) {
                    Text(note).font(Font(Self.font)).foregroundStyle(palette.textActive.opacity(0.75))
                        .fixedSize().padding(.trailing, 8).help(help(match))
                }
            }
            SpeakBubbleButton(palette: palette) { bubble.speak() }
            BubbleButton(palette: palette, isOn: bubble.savedId != nil,
                         help: bubble.savedId == nil ? "Add to History" : "Remove from History") {
                Task { await bubble.toggleSaved() }
            } label: {
                if bubble.isSaving { Spinner() } else {
                    Image(systemName: bubble.savedId == nil ? "bookmark" : "bookmark.fill")
                }
            }
        }
        .padding(.horizontal, 4)
        .frame(width: Self.width(bubble), height: Self.height)
        .background(Capsule().fill(palette.capsuleActive))
        .overlay(alignment: pointsDown ? .bottom : .top) {
            BubblePointer().fill(palette.capsuleActive)
                .frame(width: 12, height: Self.pointer + 1)
                .rotationEffect(.degrees(pointsDown ? 0 : 180))
                .offset(x: pointerOffset, y: pointsDown ? Self.pointer : -Self.pointer)
        }
        .shadow(color: .black.opacity(0.25), radius: 4, y: 1)
        .contentShape(Capsule())
        .onContinuousHover { if case .active = $0 { NSCursor.arrow.set() } }
    }

    private func help(_ match: SelectionBubble.Match) -> String {
        switch match {
        case .none: return "Highlight the matching part"
        case .loading: return "Looking for the matching part…"
        case .found: return "Remove the highlight"
        case .missing: return "Nothing in the other text matches this. Click to try again."
        case .failed(let error): return error
        }
    }
}

/// The left end of the bubble when the selection was saved to History before: what it was paired with
/// there. Opens History at that entry.
private struct KnownPart: View {
    let other: String
    /// Saved entries with the same words. Shown when there is more than one.
    let count: Int
    let palette: QIPalette
    let action: () -> Void
    @State private var hover = false

    private static let font = NSFont.systemFont(ofSize: 11, weight: .regular)
    private static let maxText: CGFloat = 150
    /// Icon, gaps and the line that sets it off from the buttons.
    private static let extra: CGFloat = 6 + 11 + 4 + 6 + 5 + 1

    static func line(_ text: String) -> String {
        text.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }.joined(separator: " ")
    }
    static func textWidth(_ text: String) -> CGFloat {
        min(TextMetrics.width(line(text), font: font).rounded(.up) + 1, maxText)
    }
    private static let countFont = NSFont.monospacedDigitSystemFont(ofSize: 10, weight: .semibold)
    static func countWidth(_ count: Int) -> CGFloat {
        count > 1 ? max(TextMetrics.width("\(count)", font: countFont).rounded(.up) + 10, 16) + 4 : 0
    }
    static func width(_ text: String, count: Int) -> CGFloat { textWidth(text) + extra + countWidth(count) }

    var body: some View {
        HStack(spacing: 0) {
            Button(action: action) {
                HStack(spacing: 4) {
                    Image(systemName: "clock.arrow.circlepath").font(.system(size: 10, weight: .medium)).frame(width: 11)
                    Text(Self.line(other)).font(Font(Self.font)).lineLimit(1).truncationMode(.tail)
                        .frame(width: Self.textWidth(other), alignment: .leading)
                    if count > 1 {
                        Text("\(count)").font(Font(Self.countFont))
                            .padding(.horizontal, 5).frame(minWidth: 16, minHeight: 14)
                            .background(Capsule().fill(Color(nsColor: TextTint.on).opacity(0.35)))
                    }
                }
                .foregroundStyle(palette.textActive.opacity(hover ? 1 : 0.8))
                .padding(.horizontal, 6)
                .frame(height: 22)
                .background(RoundedRectangle(cornerRadius: 11).fill(palette.textActive.opacity(hover ? 0.18 : 0)))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .help(count > 1 ? "Saved \(count) times, each with its own pair. The latest: \(other)\nClick to see them together in History."
                            : "In History: \(other)\nClick to open it there.")
            .accessibilityLabel(count > 1 ? "Saved \(count) times. Show them in History" : "In History: \(other). Open in History")
            .onHover { hover = $0 }
            Spacer().frame(width: 5)
            Rectangle().fill(palette.textActive.opacity(0.25)).frame(width: 1, height: 14)
        }
    }
}

struct BubblePointer: Shape {
    func path(in r: CGRect) -> Path {
        Path { p in
            p.move(to: CGPoint(x: r.minX, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
            p.addLine(to: CGPoint(x: r.midX, y: r.maxY))
            p.closeSubpath()
        }
    }
}

private struct SpeakBubbleButton: View {
    let palette: QIPalette
    let action: () -> Void
    @State private var hover = false

    var body: some View {
        BubbleButton(palette: palette, isOn: false, help: "Read aloud", hovering: $hover, action: action) {
            SpeakSymbol(id: SelectionBubble.speechId, hovering: hover)
        }
    }
}

private struct BubbleButton<Label: View>: View {
    let palette: QIPalette
    let isOn: Bool
    let help: String
    var hovering: Binding<Bool>? = nil
    let action: () -> Void
    @ViewBuilder let label: Label
    @State private var hover = false

    init(palette: QIPalette, isOn: Bool, help: String, hovering: Binding<Bool>? = nil,
         action: @escaping () -> Void, @ViewBuilder label: () -> Label) {
        self.palette = palette
        self.isOn = isOn
        self.help = help
        self.hovering = hovering
        self.action = action
        self.label = label()
    }

    var body: some View {
        Button(action: action) {
            label
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(isOn ? Color(nsColor: TextTint.on) : palette.textActive)
                .frame(width: 28, height: 22)
                .background(RoundedRectangle(cornerRadius: 11).fill(palette.textActive.opacity(hover ? 0.18 : 0)))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .help(help).accessibilityLabel(help)
        .onHover { hover = $0; hovering?.wrappedValue = $0 }
    }
}

/// The marker colour behind matching parts, and the same on the buttons that are on.
enum TextTint {
    static let background = NSColor(name: nil) { a in
        NSColor.systemYellow.withAlphaComponent(a.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? 0.38 : 0.5)
    }
    /// Behind words saved to History before: the same marker, paler than a match.
    static let known = NSColor(name: nil) { a in
        NSColor.systemYellow.withAlphaComponent(a.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? 0.16 : 0.2)
    }
    /// The bubble is dark in light mode and light in dark mode.
    static let on = NSColor(name: nil) { a in
        a.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? NSColor(red: 0.62, green: 0.40, blue: 0, alpha: 1) : .systemYellow
    }
}
