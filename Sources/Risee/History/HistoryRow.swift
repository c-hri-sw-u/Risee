import AppKit
import SwiftUI

/// One history entry: what went in and what came out, each in its own box with its own buttons.
struct HistoryRow: View {
    let entry: HistoryEntry
    let inTrash: Bool
    /// What History is searching for, marked in the text.
    var search = ""
    /// Other saved entries have the same words, each with its own other half: which words, and how many in all.
    var same: (words: String, count: Int)? = nil
    var showSame: (String) -> Void = { _ in }
    let askToDelete: () -> Void
    private var model: AppModel { .shared }

    var body: some View {
        let action = model.action(id: entry.processId)
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text("\(action?.icon ?? "") \(action?.name ?? entry.processId)").foregroundStyle(.secondary)
                Text(Date(timeIntervalSince1970: entry.createdAt / 1000), format: .relative(presentation: .named))
                    .foregroundStyle(.tertiary)
                if entry.savedFromSelection == true {
                    Image(systemName: "bookmark.fill").foregroundStyle(Color(nsColor: .systemYellow))
                        .help("Saved from selection").accessibilityLabel("Saved from selection")
                }
                if let same {
                    SameCount(count: same.count, words: same.words) { showSame(same.words) }
                }
                Spacer()
                if inTrash {
                    RowButton(symbol: "arrow.uturn.backward", help: "Restore") { model.restoreHistory(id: entry.id) }
                    RowButton(symbol: "trash.slash", help: "Delete forever…", action: askToDelete)
                } else {
                    RowButton(symbol: "trash", help: "Move to Trash") {
                        if Speech.shared.playingId?.hasSuffix(entry.id) == true { Speech.shared.stop() }
                        model.trashHistory(id: entry.id)
                    }
                }
            }
            .font(.caption)
            ForEach([true, false], id: \.self) { input in
                HistoryBox(text: input ? entry.input : entry.output, search: search,
                           language: input ? entry.inputLanguageId : entry.outputLanguageId,
                           speechId: "history-\(input ? "in" : "out")-\(entry.id)", canEdit: !inTrash,
                           onEdit: { model.editHistory(id: entry.id, input: input, text: $0) },
                           onPickLanguage: { model.setHistoryLanguage(id: entry.id, input: input, language: $0) })
            }
        }
        .padding(.vertical, 6)
    }
}

private struct HistoryBox: View {
    let text: String
    let search: String
    let language: String?
    let speechId: String
    let canEdit: Bool
    let onEdit: (String) -> Void
    let onPickLanguage: (String) -> Void
    @State private var picking = false
    @State private var copied = false
    @State private var editing = false

    /// The text with every place it contains the search tinted, as in the quick panel.
    static func marked(_ text: String, _ search: String) -> AttributedString {
        var result = AttributedString(text)
        let words = search.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !words.isEmpty else { return result }
        var from = text.startIndex
        while let r = text.range(of: words, options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive],
                                 range: from..<text.endIndex, locale: .current), !r.isEmpty {
            if let a = Range(r, in: result) { result[a].backgroundColor = Color(nsColor: TextTint.background) }
            from = r.upperBound
        }
        return result
    }

    private static let languages = Language.all.map { SearchItem(id: $0.id, title: $0.label, detail: $0.englishName) }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if editing {
                EntryEditor(text: text, onSave: { onEdit($0); editing = false }, onCancel: { editing = false })
            } else if text.isEmpty {
                Text(canEdit ? "Add text…" : "Empty").foregroundStyle(.tertiary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                    .onTapGesture { if canEdit { editing = true } }
            } else {
                Text(Self.marked(text, search)).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
            }
            HStack(spacing: 2) {
                Button { picking = true } label: {
                    HStack(spacing: 3) {
                        Text(language.map(Language.label(for:)) ?? "Language?")
                        Image(systemName: "chevron.down").font(.system(size: 7, weight: .bold))
                    }
                    .font(.caption).foregroundStyle(.secondary)
                    .padding(.horizontal, 7).padding(.vertical, 2)
                    .background(Capsule().fill(Color.primary.opacity(0.07)))
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .opacity(text.isEmpty ? 0 : 1).disabled(text.isEmpty)
                .help("Wrong language? Click to change it.")
                .popover(isPresented: $picking, arrowEdge: .bottom) {
                    SearchList(prompt: "Search languages", items: Self.languages, selected: language) { id in
                        onPickLanguage(id)
                        picking = false
                    }
                }
                Spacer()
                if editing {
                    Text("Return to save, Esc to cancel").font(.caption).foregroundStyle(.tertiary)
                } else if canEdit {
                    RowButton(symbol: "pencil", help: "Edit") { editing = true }
                }
                RowButton(symbol: "speaker.wave.2", speechId: speechId, help: "Read aloud") {
                    Speech.shared.toggle(text, languageId: language, id: speechId)
                }
                .disabled(text.isEmpty).opacity(text.isEmpty ? 0.35 : 1)
                RowButton(symbol: copied ? "checkmark" : "doc.on.doc", help: "Copy") {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(text, forType: .string)
                    copied = true
                    Task { try? await Task.sleep(nanoseconds: 1_000_000_000); copied = false }
                }
                .disabled(text.isEmpty).opacity(text.isEmpty ? 0.35 : 1)
            }
        }
        .padding(.horizontal, 10).padding(.top, 8).padding(.bottom, 6)
        .background(RoundedRectangle(cornerRadius: 8).fill(Color.primary.opacity(0.035)))
        .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(editing ? Color.accentColor : Color(nsColor: .separatorColor)))
    }
}

private struct RowButton: View {
    let symbol: String
    var speechId: String? = nil
    let help: String
    let action: () -> Void
    @State private var hover = false

    var body: some View {
        Button(action: action) {
            Group {
                if let speechId { SpeakSymbol(id: speechId, hovering: hover) } else { Image(systemName: symbol) }
            }
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(hover ? .primary : .secondary)
            .frame(width: 24, height: 22)
            .background(RoundedRectangle(cornerRadius: 5).fill(hover ? Color.primary.opacity(0.08) : .clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .help(help).accessibilityLabel(help)
        .onHover { hover = $0 }
    }
}

/// How many saved entries have the same words. Click to see them together.
struct SameCount: View {
    let count: Int
    let words: String
    let action: () -> Void
    @State private var hover = false

    var body: some View {
        let help = "“\(KnownWordsLine.line(words))” is saved \(count) times. Click to see them together."
        Button(action: action) {
            Text("\(count)").font(.caption2.weight(.semibold)).monospacedDigit()
                .foregroundStyle(hover ? Color.primary : Color.secondary)
                .padding(.horizontal, 6).frame(minWidth: 18, minHeight: 15)
                .background(Capsule().fill(Color(nsColor: .systemYellow).opacity(hover ? 0.45 : 0.28)))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .help(help).accessibilityLabel(help)
        .onHover { hover = $0 }
    }
}

/// Words on one line, for labels.
enum KnownWordsLine {
    static func line(_ text: String, max: Int = 40) -> String {
        let one = text.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }.joined(separator: " ")
        return one.count > max ? String(one.prefix(max - 1)) + "…" : one
    }
}
