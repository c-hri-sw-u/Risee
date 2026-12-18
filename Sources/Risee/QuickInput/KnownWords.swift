import Foundation

/// A word or phrase in one of the boxes that was saved to History from a selection before.
struct KnownWord: Equatable {
    let range: NSRange
    let entryId: String
    /// The half of that entry found here, as it was saved.
    let words: String
    /// The other half of that entry: what it was paired with.
    let other: String
}

/// The same words can be saved more than once, each time with a different other half. These find them.
enum SavedWords {
    nonisolated static func fold(_ s: String) -> String {
        s.trimmingCharacters(in: .whitespacesAndNewlines)
            .folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: nil)
    }

    /// Entries saved from a selection, not in the Trash.
    nonisolated static func live(_ history: [HistoryEntry]) -> [HistoryEntry] {
        history.filter { $0.savedFromSelection == true && $0.deletedAt == nil && !$0.isDemo }
    }

    /// The saved entries that have these words as one of their halves, newest first.
    nonisolated static func entries(with words: String, in history: [HistoryEntry]) -> [HistoryEntry] {
        let key = fold(words)
        guard !key.isEmpty else { return [] }
        return live(history).filter { fold($0.input) == key || fold($0.output) == key }
    }

    /// For each half (folded), how many saved entries have it.
    nonisolated static func counts(_ history: [HistoryEntry]) -> [String: Int] {
        var counts: [String: Int] = [:]
        for e in live(history) {
            for key in Set([fold(e.input), fold(e.output)]) where !key.isEmpty { counts[key, default: 0] += 1 }
        }
        return counts
    }
}

/// Finds the words saved to History (with the bookmark in the selection bubble) in a text, so they can
/// be tinted. Only entries saved from a selection count: whole translations would match nearly anything.
/// Remembers the last answer for each box, so it is cheap to ask on every redraw.
@MainActor
final class KnownWords {
    private var cache: [TextSide: (text: String, entries: [HistoryEntry], hits: [KnownWord])] = [:]

    func hits(in text: String, side: TextSide, history: [HistoryEntry]) -> [KnownWord] {
        let entries = history.filter { $0.savedFromSelection == true && $0.deletedAt == nil && !$0.isDemo }
        if let c = cache[side], c.text == text, c.entries == entries { return c.hits }
        let hits = Self.find(in: text, entries: entries)
        cache[side] = (text, entries, hits)
        return hits
    }

    /// Longer words first, so "take off" wins over "take". For the same words the newest entry wins.
    /// Ignores case, accents and full-width forms. Latin words count only as whole words; Chinese and
    /// Japanese match anywhere.
    nonisolated static func find(in text: String, entries: [HistoryEntry]) -> [KnownWord] {
        let s = text as NSString
        guard s.length > 0 else { return [] }
        var seen = Set<String>()
        var needles: [(words: String, length: Int, entryId: String, other: String)] = []
        for e in entries {   // newest first, as History keeps them
            for (half, other) in [(e.input, e.output), (e.output, e.input)] {
                let words = half.trimmingCharacters(in: .whitespacesAndNewlines)
                let other = other.trimmingCharacters(in: .whitespacesAndNewlines)
                let length = (words as NSString).length
                guard length > 0, length <= s.length, !other.isEmpty,
                      seen.insert(words.folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: nil)).inserted
                else { continue }
                needles.append((words: words, length: length, entryId: e.id, other: other))
            }
        }
        let ordered = needles.enumerated().sorted { a, b in
            a.element.length != b.element.length ? a.element.length > b.element.length : a.offset < b.offset
        }.map(\.element)

        var found: [KnownWord] = []
        for n in ordered {
            var from = 0
            while from < s.length {
                let r = s.range(of: n.words, options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive],
                                range: NSRange(location: from, length: s.length - from))
                guard r.location != NSNotFound, r.length > 0 else { break }
                from = NSMaxRange(r)
                guard TextMatch.isWhole(r, in: s),
                      !found.contains(where: { NSIntersectionRange($0.range, r).length > 0 }) else { continue }
                found.append(KnownWord(range: r, entryId: n.entryId, words: n.words, other: n.other))
            }
        }
        return found.sorted { $0.range.location < $1.range.location }
    }
}
