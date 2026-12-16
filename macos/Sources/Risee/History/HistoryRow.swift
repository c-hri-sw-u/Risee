import AppKit
import SwiftUI

/// One history entry: what went in and what came out, each in its own box with its own buttons.
struct HistoryRow: View {
    let entry: HistoryEntry
    let inTrash: Bool
    let askToDelete: () -> Void
    private var model: AppModel { .shared }

    var body: some View {
        let action = model.action(id: entry.processId)
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text("\(action?.icon ?? "") \(action?.name ?? entry.processId)").foregroundStyle(.secondary)
                Text(Date(timeIntervalSince1970: entry.createdAt / 1000), format: .relative(presentation: .named))
                    .foregroundStyle(.tertiary)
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
            HistoryBox(text: entry.input, language: entry.inputLanguageId, speechId: "history-in-\(entry.id)") {
                model.setHistoryLanguage(id: entry.id, input: true, language: $0)
            }
            HistoryBox(text: entry.output, language: entry.outputLanguageId, speechId: "history-out-\(entry.id)") {
                model.setHistoryLanguage(id: entry.id, input: false, language: $0)
            }
        }
        .padding(.vertical, 6)
    }
}

private struct HistoryBox: View {
    let text: String
    let language: String?
    let speechId: String
    let onPickLanguage: (String) -> Void
    @State private var picking = false
    @State private var copied = false

    private static let languages = Language.all.map { SearchItem(id: $0.id, title: $0.label, detail: $0.englishName) }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(text).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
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
                .help("Wrong language? Click to change it.")
                .popover(isPresented: $picking, arrowEdge: .bottom) {
                    SearchList(prompt: "Search languages", items: Self.languages, selected: language) { id in
                        onPickLanguage(id)
                        picking = false
                    }
                }
                Spacer()
                RowButton(symbol: "speaker.wave.2", speechId: speechId, help: "Read aloud") {
                    Speech.shared.toggle(text, languageId: language, id: speechId)
                }
                RowButton(symbol: copied ? "checkmark" : "doc.on.doc", help: "Copy") {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(text, forType: .string)
                    copied = true
                    Task { try? await Task.sleep(nanoseconds: 1_000_000_000); copied = false }
                }
            }
        }
        .padding(.horizontal, 10).padding(.top, 8).padding(.bottom, 6)
        .background(RoundedRectangle(cornerRadius: 8).fill(Color.primary.opacity(0.035)))
        .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Color(nsColor: .separatorColor)))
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
