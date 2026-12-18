import Foundation
import Observation

/// Single source of truth for settings, actions and history.
/// Persisted as small JSON files in ~/Library/Application Support/com.chriswu.risee/.
@MainActor
@Observable
final class AppModel {
    static let shared = AppModel()

    var config: AppConfig { didSet { save(config, to: "config") } }
    var actions: [Action] { didSet { save(actions, to: "actions") } }
    var history: [HistoryEntry] { didSet { save(history.filter { !$0.isDemo }, to: "history") } }

    /// The quick panel shortcut is let go while a new one is being typed in Settings.
    var hotKeyPaused = false
    /// The system refused the quick panel shortcut, usually because another app has it.
    var hotKeyFailed = false

    @ObservationIgnored private let directory: URL

    private init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        directory = base.appendingPathComponent("com.chriswu.risee", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)

        let firstLaunch = !FileManager.default.fileExists(atPath: directory.appendingPathComponent("config.json").path)

        config = Self.load(AppConfig.self, from: directory, name: "config") ?? AppConfig()
        actions = Self.load([Action].self, from: directory, name: "actions") ?? Action.defaults
        history = Self.load([HistoryEntry].self, from: directory, name: "history") ?? []

        if firstLaunch {
            let languages = Language.guess(from: Locale.preferredLanguages)
            config.nativeLanguage = languages.native
            config.targetLanguages = languages.targets
            ElectronImporter.importIfAvailable(into: self)
            save(config, to: "config")
        }
        if config.defaultActionsVersion < 1 {
            actions = Action.addingNewDefaults(to: actions.map(\.upToDate))
            config.defaultActionsVersion = 1
            save(actions, to: "actions")
            save(config, to: "config")
        }
        cleanupTrash()
    }

    // MARK: History

    @discardableResult
    func addHistory(processId: String, input: String, output: String,
                    inputLanguage: String?, outputLanguage: String?, fromSelection: Bool = false, isDemo: Bool = false) -> String {
        let entry = HistoryEntry(id: UUID().uuidString.lowercased(), processId: processId,
                                 input: input, output: output,
                                 inputLanguage: inputLanguage, outputLanguage: outputLanguage,
                                 createdAt: Date().timeIntervalSince1970 * 1000,
                                 savedFromSelection: fromSelection ? true : nil, isDemo: isDemo)
        history.insert(entry, at: 0)
        return entry.id
    }

    func updateHistoryOutput(id: String, output: String) {
        guard let i = history.firstIndex(where: { $0.id == id }) else { return }
        history[i].output = output
    }

    /// The user rewrote one half of an entry, or filled in an empty one.
    func editHistory(id: String, input: Bool, text: String, language: String? = nil) {
        guard let i = history.firstIndex(where: { $0.id == id }) else { return }
        var entry = history[i]
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text != (input ? entry.input : entry.output) else { return }
        // Languages the user picked stay. The others follow the new text.
        let found = text.isEmpty ? nil : language ?? LanguageDetect.detect(text, hints: [input ? entry.inputLanguage : entry.outputLanguage])
        if input { entry.input = text; entry.inputLanguage = found } else { entry.output = text; entry.outputLanguage = found }
        entry.editedAt = Date().timeIntervalSince1970 * 1000
        history[i] = entry
    }

    /// The user corrected the language of an entry's input or output.
    func setHistoryLanguage(id: String, input: Bool, language: String) {
        guard let i = history.firstIndex(where: { $0.id == id }) else { return }
        if input { history[i].pickedInputLanguage = language } else { history[i].pickedOutputLanguage = language }
    }

    func trashHistory(id: String) {
        guard let i = history.firstIndex(where: { $0.id == id }) else { return }
        history[i].deletedAt = Date().timeIntervalSince1970 * 1000
    }

    func restoreHistory(id: String) {
        guard let i = history.firstIndex(where: { $0.id == id }) else { return }
        history[i].deletedAt = nil
    }

    func deleteHistoryForever(id: String) {
        history.removeAll { $0.id == id }
    }

    func cleanupTrash() {
        let cutoff = (Date().timeIntervalSince1970 - 30 * 24 * 3600) * 1000
        let kept = history.filter { ($0.deletedAt ?? .infinity) > cutoff }
        if kept.count != history.count { history = kept }
    }

    func threshold(for processId: String?) -> Int {
        guard let processId else { return 30 }
        return config.processThresholds[processId] ?? 30
    }

    func action(id: String?) -> Action? {
        guard let id else { return nil }
        return actions.first { $0.id == id }
    }

    // MARK: Persistence

    private func save<T: Encodable>(_ value: T, to name: String) {
        let url = directory.appendingPathComponent("\(name).json")
        do {
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
            try encoder.encode(value).write(to: url, options: .atomic)
        } catch {
            NSLog("[Risee] Failed to save \(name): \(error)")
        }
    }

    private static func load<T: Decodable>(_ type: T.Type, from dir: URL, name: String) -> T? {
        let url = dir.appendingPathComponent("\(name).json")
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
}

/// One-time import of data from the Electron version (zustand JSON stores in its userData folder).
enum ElectronImporter {
    private struct Wrapped<T: Decodable>: Decodable { let state: T }
    private struct HistoryState: Decodable { let entries: [HistoryEntry]?; let processThresholds: [String: Int]? }
    private struct ProcessState: Decodable { let processes: [Action]? }
    private struct ConfigState: Decodable {
        let nativeLanguage: String?
        let targetLanguages: [String]?
        let autoCopySelection: Bool?
        let theme: String?
        let reviewPanelEntryLimit: Int?
        let reviewPanelToolbarCollapsed: Bool?
        let reviewPanelSelectedProcessId: String?
    }

    @MainActor
    static func importIfAvailable(into model: AppModel) {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let candidates = ["Risee", "risee-electron", "risee-electron-dev"].map { base.appendingPathComponent($0) }
        guard let dir = candidates.first(where: {
            FileManager.default.fileExists(atPath: $0.appendingPathComponent("risee-history-storage.json").path)
                || FileManager.default.fileExists(atPath: $0.appendingPathComponent("risee-config-storage.json").path)
        }) else { return }

        func read<T: Decodable>(_ name: String, as: T.Type) -> T? {
            guard let data = try? Data(contentsOf: dir.appendingPathComponent(name)) else { return nil }
            return (try? JSONDecoder().decode(Wrapped<T>.self, from: data))?.state
        }

        if let h = read("risee-history-storage.json", as: HistoryState.self) {
            if let entries = h.entries { model.history = entries }
            if let t = h.processThresholds { model.config.processThresholds = t }
        }
        if let p = read("risee-process-storage.json", as: ProcessState.self), let list = p.processes, !list.isEmpty {
            model.actions = list
        }
        if let c = read("risee-config-storage.json", as: ConfigState.self) {
            if let v = c.nativeLanguage { model.config.nativeLanguage = v }
            if let v = c.targetLanguages, !v.isEmpty { model.config.targetLanguages = v }
            if let v = c.autoCopySelection { model.config.autoCopySelection = v }
            if let v = c.theme, let a = Appearance(rawValue: v) { model.config.appearance = a }
            if let v = c.reviewPanelEntryLimit { model.config.eyeEntryLimit = v }
            if let v = c.reviewPanelToolbarCollapsed { model.config.eyeToolbarCollapsed = v }
            model.config.eyeSelectedProcessId = c.reviewPanelSelectedProcessId
        }
        NSLog("[Risee] Imported data from Electron app at \(dir.path)")
    }
}
