import AppKit
import SwiftUI

@MainActor
final class HistoryWindowController: NSWindowController {
    init() {
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 494, height: 684),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                              backing: .buffered, defer: true)
        window.title = "History"
        window.titlebarAppearsTransparent = false
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 420, height: 316)
        window.contentViewController = NSHostingController(rootView: HistoryView())
        window.setContentSize(NSSize(width: 494, height: 684))
        super.init(window: window)
    }

    required init?(coder: NSCoder) { fatalError() }

    func show() {
        NSApp.activate(ignoringOtherApps: true)
        if window?.isVisible != true { window?.center() }
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
    }
}

struct HistoryView: View {
    private var model: AppModel { .shared }
    @State private var search = ""
    @State private var filter: String = "__all__"
    @State private var showTrash = false
    @State private var pendingDelete: HistoryEntry?

    private var entries: [HistoryEntry] {
        model.history.filter { e in
            (showTrash ? e.deletedAt != nil : e.deletedAt == nil)
                && (filter == "__all__" || e.processId == filter)
                && (search.isEmpty || e.input.localizedCaseInsensitiveContains(search)
                    || e.output.localizedCaseInsensitiveContains(search))
        }
    }

    var body: some View {
        List {
            ForEach(entries) { e in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text("\(model.action(id: e.processId)?.icon ?? "") \(model.action(id: e.processId)?.name ?? e.processId)")
                            .font(.caption).foregroundStyle(.secondary)
                        Spacer()
                        Text(Date(timeIntervalSince1970: e.createdAt / 1000), style: .relative)
                            .font(.caption).foregroundStyle(.tertiary)
                    }
                    Text(e.input).textSelection(.enabled)
                    Text(e.output).foregroundStyle(.secondary).textSelection(.enabled)
                }
                .padding(.vertical, 4)
                .contextMenu {
                    Button("Copy Result") {
                        NSPasteboard.general.clearContents()
                        NSPasteboard.general.setString(e.output, forType: .string)
                    }
                    Button(Speech.shared.playingId == "history-\(e.id)" ? "Stop Speaking" : "Speak Result") {
                        Speech.shared.toggle(e.output, languageId: e.outputLanguage, id: "history-\(e.id)")
                    }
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
                    ForEach(model.actions) { Text("\($0.icon ?? "") \($0.name)").tag($0.id) }
                }
            }
            ToolbarItem {
                Toggle(isOn: $showTrash) { Label("Trash", systemImage: "trash") }
                    .help("Show items deleted in the last 30 days")
            }
        }
    }
}
