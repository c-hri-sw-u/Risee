import AppKit
import SwiftUI
import Observation

@MainActor
final class HistoryWindowController: NSWindowController {
    private static let defaultSize = NSSize(width: 680, height: 640)
    static let minimumSize = NSSize(width: 560, height: 400)   // below this the toolbar hides its items

    init() {
        let window = NSWindow(contentRect: NSRect(origin: .zero, size: Self.defaultSize),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                              backing: .buffered, defer: true)
        window.title = "History"
        window.titlebarAppearsTransparent = false
        window.isReleasedWhenClosed = false
        let host = NSHostingController(rootView: HistoryView()
            .frame(minWidth: Self.minimumSize.width, maxWidth: .infinity,
                   minHeight: Self.minimumSize.height, maxHeight: .infinity))
        host.sizingOptions = .minSize   // the frame above becomes the window's minimum size
        window.contentViewController = host
        window.setContentSize(Self.defaultSize)
        window.center()
        super.init(window: window)
        windowFrameAutosaveName = "History"   // remembers size and position
    }

    required init?(coder: NSCoder) { fatalError() }

    /// Opens History, at the entry or the words in `focus` if given.
    func show(focus: HistoryTarget? = nil) {
        if let focus { HistoryFocus.shared.request(focus) }
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
    }
}

/// What History is opened at: one entry, scrolled to and marked, or every entry saved with the same words.
enum HistoryTarget: Equatable {
    case entry(String)
    case words(String)
}

/// The entry or words History should show, asked for from outside the window.
@MainActor
@Observable
final class HistoryFocus {
    static let shared = HistoryFocus()
    private(set) var target: HistoryTarget?
    /// Changes with every request, so the same entry can be asked for again.
    private(set) var token = 0
    func request(_ target: HistoryTarget) {
        self.target = target
        token += 1
    }
}

struct HistoryView: View {
    private var model: AppModel { .shared }
    private var focus: HistoryFocus { .shared }
    @State private var marked: String?
    @State private var search = ""
    @State private var filter: String = "__all__"
    @State private var showTrash = false
    @State private var pendingDelete: HistoryEntry?
    /// Showing only the entries saved with these words. Apart from the search: left with the capsule at the top.
    @State private var group: String?

    private var entries: [HistoryEntry] {
        if let group { return SavedWords.entries(with: group, in: model.history) }
        return model.history.filter { e in
            (showTrash ? e.deletedAt != nil : e.deletedAt == nil)
                && (filter == "__all__" || (filter == "__saved__" ? e.savedFromSelection == true : e.processId == filter))
                && (search.isEmpty || e.input.localizedCaseInsensitiveContains(search)
                    || e.output.localizedCaseInsensitiveContains(search))
        }
    }

    var body: some View {
        ScrollViewReader { proxy in
            List { rows }
                .safeAreaInset(edge: .top) { if let group { backCapsule(group) } }
                .task(id: focus.token) { await reveal(proxy) }
                .onChange(of: group) { if let id = entries.first?.id { proxy.scrollTo(id, anchor: .top) } }
        }
        .overlay {
            if entries.isEmpty {
                ContentUnavailableView(showTrash ? "Trash is empty" : "No history yet",
                                       systemImage: showTrash ? "trash" : "clock")
            }
        }
        .alert("Delete this entry forever?",
               isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
               presenting: pendingDelete) { entry in
            Button("Delete", role: .destructive) { model.deleteHistoryForever(id: entry.id) }
            Button("Cancel", role: .cancel) {}.keyboardShortcut(.defaultAction)
        } message: { _ in
            Text("You can't undo this.")
        }
        .searchable(text: $search, placement: .toolbar)
        .onChange(of: search) { if !search.isEmpty { group = nil } }
        .onChange(of: filter) { if filter != "__all__" { group = nil } }
        .onChange(of: showTrash) { if showTrash { group = nil } }
        .toolbar {
            ToolbarItem {
                Picker("Action", selection: $filter) {
                    Text("All Actions").tag("__all__")
                    Text("Saved from Selection").tag("__saved__")
                    Divider()
                    ForEach(model.actions) { Text("\($0.icon ?? "") \($0.name)").tag($0.id) }
                }
            }
            ToolbarItem {
                Toggle(isOn: $showTrash) { Label("Trash", systemImage: "trash") }
                    .help("Show items deleted in the last 30 days")
            }
        }
    }

    /// Back to all of History from the entries saved with the same words.
    private func backCapsule(_ words: String) -> some View {
        Button { withAnimation { group = nil } } label: {
            HStack(spacing: 6) {
                Image(systemName: "chevron.left").font(.system(size: 11, weight: .semibold))
                Text("All History")
                Text("·").foregroundStyle(.tertiary)
                Text("“\(KnownWordsLine.line(words))” \(entries.count)×").foregroundStyle(.secondary).lineLimit(1)
            }
            .padding(.horizontal, 6)
        }
        .buttonStyle(.bordered).buttonBorderShape(.capsule).controlSize(.large)
        .keyboardShortcut(.cancelAction)
        .help("Show all of History again (Esc)")
        .padding(.vertical, 6)
        .frame(maxWidth: .infinity)
    }

    /// Shows what was asked for: an entry is scrolled to and marked for a moment, words show every entry
    /// saved with them. Everything that could hide them is turned off first.
    private func reveal(_ proxy: ScrollViewProxy) async {
        switch focus.target {
        case .words(let words)?:
            if !search.isEmpty { search = "" }
            if filter != "__all__" { filter = "__all__" }
            if showTrash { showTrash = false }
            group = words
            return
        case .entry(let id)?:
            await reveal(id, proxy)
        case nil: return
        }
    }

    private func reveal(_ id: String, _ proxy: ScrollViewProxy) async {
        guard model.history.contains(where: { $0.id == id }) else { return }
        if group != nil { group = nil }
        let trashed = model.history.first { $0.id == id }?.deletedAt != nil
        if !search.isEmpty { search = "" }
        if filter != "__all__" { filter = "__all__" }
        if showTrash != trashed { showTrash = trashed }
        try? await Task.sleep(nanoseconds: 100_000_000)   // let the list show it first
        withAnimation { proxy.scrollTo(id, anchor: .center) }
        marked = id
        try? await Task.sleep(nanoseconds: 1_600_000_000)
        withAnimation(.easeOut(duration: 0.6)) { if marked == id { marked = nil } }
    }

    /// The half of a saved entry that other saved entries have too, and how many have it. The one more
    /// entries share if both are.
    private func same(_ e: HistoryEntry, _ counts: [String: Int]) -> (words: String, count: Int)? {
        guard e.savedFromSelection == true, e.deletedAt == nil, group == nil else { return nil }
        let halves = [e.input, e.output].map { ($0, counts[SavedWords.fold($0)] ?? 0) }
        guard let best = halves.max(by: { $0.1 < $1.1 }), best.1 > 1 else { return nil }
        return (best.0.trimmingCharacters(in: .whitespacesAndNewlines), best.1)
    }

    private func row(_ e: HistoryEntry, _ counts: [String: Int]) -> HistoryRow {
        HistoryRow(entry: e, inTrash: showTrash, search: search, same: same(e, counts),
                   showSame: { words in showGroup(words) }, askToDelete: { pendingDelete = e })
    }

    private func showGroup(_ words: String) {
        search = ""
        filter = "__all__"
        withAnimation { group = words }
    }

    private var rows: some View {
            let counts = SavedWords.counts(model.history)
            return ForEach(entries) { e in
                row(e, counts)
                .id(e.id)
                .listRowSeparator(.hidden)
                .listRowBackground(RoundedRectangle(cornerRadius: 8)
                    .fill(Color.accentColor.opacity(marked == e.id ? 0.15 : 0)).padding(.horizontal, 6))
                .contextMenu {
                    Button("Copy Result") {
                        NSPasteboard.general.clearContents()
                        NSPasteboard.general.setString(e.output, forType: .string)
                    }
                    .disabled(e.output.isEmpty)
                    Button(Speech.shared.playingId == "history-out-\(e.id)" ? "Stop Speaking" : "Speak Result") {
                        Speech.shared.toggle(e.output, languageId: e.outputLanguageId, id: "history-out-\(e.id)")
                    }
                    .disabled(e.output.isEmpty)
                    Divider()
                    if showTrash {
                        Button("Restore") { model.restoreHistory(id: e.id) }
                        Button("Delete Forever…", role: .destructive) { pendingDelete = e }
                    } else {
                        Button("Move to Trash", role: .destructive) { model.trashHistory(id: e.id) }
                    }
                }
            }
    }
}
