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

    /// Opens History, scrolled to the entry with `focus` if given.
    func show(focus: String? = nil) {
        if let focus { HistoryFocus.shared.request(focus) }
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
    }
}

/// The entry History should scroll to and mark, asked for from outside the window.
@MainActor
@Observable
final class HistoryFocus {
    static let shared = HistoryFocus()
    private(set) var id: String?
    /// Changes with every request, so the same entry can be asked for again.
    private(set) var token = 0
    func request(_ id: String) {
        self.id = id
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

    private var entries: [HistoryEntry] {
        model.history.filter { e in
            (showTrash ? e.deletedAt != nil : e.deletedAt == nil)
                && (filter == "__all__" || (filter == "__saved__" ? e.savedFromSelection == true : e.processId == filter))
                && (search.isEmpty || e.input.localizedCaseInsensitiveContains(search)
                    || e.output.localizedCaseInsensitiveContains(search))
        }
    }

    // The toolbar and search go on the outermost view. On the List inside the reader, macOS 27
    // drew the toolbar buttons without their glass.
    var body: some View {
        ScrollViewReader { proxy in
            List { rows }.task(id: focus.token) { await reveal(proxy) }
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

    /// Shows the entry that was asked for: everything that could hide it is turned off, then it is
    /// scrolled to and marked for a moment.
    private func reveal(_ proxy: ScrollViewProxy) async {
        guard let id = focus.id, model.history.contains(where: { $0.id == id }) else { return }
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

    private var rows: some View {
            ForEach(entries) { e in
                HistoryRow(entry: e, inTrash: showTrash, search: search) { pendingDelete = e }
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
