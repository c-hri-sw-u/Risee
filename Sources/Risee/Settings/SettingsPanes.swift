import AVFoundation
import SwiftUI
import ServiceManagement

// MARK: - General

struct GeneralPane: View {
    let eyeToggle: (Bool) -> Void
    let showWelcome: () -> Void
    @State private var launchAtLogin = SMAppService.mainApp.status == .enabled
    @State var trusted = SelectionGrabber.isTrusted
    @State private var watching = true
    @State private var automaticUpdates = Updates.shared.automatic
    private var model: AppModel { .shared }

    var body: some View {
        @Bindable var model = model
        Form {
            Section {
                Toggle("Open at login", isOn: $launchAtLogin)
                    .onChange(of: launchAtLogin) { _, on in
                        do {
                            if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
                        } catch {
                            launchAtLogin = SMAppService.mainApp.status == .enabled
                        }
                    }
                LabeledContent("Quick panel shortcut") {
                    ShortcutRecorder(shortcut: $model.config.quickShortcut, defaultValue: .quickPanelDefault)
                }
                Toggle(isOn: $model.config.autoCopySelection) {
                    Text("Fill the quick panel with selected text")
                    Text("Copies the current selection when you press the shortcut. Falls back to the clipboard.")
                }
                LabeledContent("Welcome and tour") { Button("Show Again…", action: showWelcome) }
            }

            Section("Eye panel") {
                Toggle("Show the eye panel", isOn: Binding(
                    get: { model.config.eyeVisible },
                    set: { eyeToggle($0) }))
            }

            Section("Appearance") {
                Picker("Appearance", selection: $model.config.appearance) {
                    ForEach(Appearance.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
            }

            if Updates.shared.available {
                Section("Updates") {
                    Toggle("Check for updates automatically", isOn: Binding(
                        get: { automaticUpdates },
                        set: { Updates.shared.automatic = $0; automaticUpdates = $0 }))
                    LabeledContent("Version \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")") {
                        Button("Check Now") { Updates.shared.check() }
                    }
                }
            }

            Section {
                LabeledContent("Accessibility") {
                    HStack(spacing: 10) {
                        HStack(spacing: 4) {
                            Image(systemName: trusted ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
                                .foregroundStyle(trusted ? .green : .orange)
                            Text(trusted ? "Allowed" : "Not allowed").foregroundStyle(.secondary)
                        }
                        .accessibilityElement(children: .combine)
                        if !trusted {
                            Button("Allow…") {
                                SelectionGrabber.requestTrust()
                                SelectionGrabber.openAccessibilitySettings()
                            }
                        }
                    }
                }
            } header: {
                Text("Permissions")
            } footer: {
                Text("Risee needs Accessibility access to copy the text you have selected in other apps."
                     + (trusted ? "" : " If Risee is already on in the system's list, remove it there and add it again."))
                    .foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
        // macOS doesn't tell apps when this permission changes, so look while the window is open.
        .task(id: watching) {
            while watching, !Task.isCancelled {
                trusted = SelectionGrabber.isTrusted
                automaticUpdates = Updates.shared.automatic
                try? await Task.sleep(nanoseconds: 1_000_000_000)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: NSWindow.didBecomeKeyNotification)) { note in
            if Self.isSettings(note) { watching = true }
        }
        .onReceive(NotificationCenter.default.publisher(for: NSWindow.willCloseNotification)) { note in
            if Self.isSettings(note) { watching = false }
        }
    }
}

extension GeneralPane {
    private static func isSettings(_ note: Notification) -> Bool {
        (note.object as? NSWindow)?.windowController is SettingsWindowController
    }
}

// MARK: - Languages

struct LanguagesPane: View {
    private var model: AppModel { .shared }
    @State private var selection: String?
    private static let rowHeight: CGFloat = 32

    private var languageList: some View {
        List(selection: $selection) {
            ForEach(model.config.targetLanguages, id: \.self) { id in
                HStack(spacing: 6) {
                    Text(Language.label(for: id))
                    if let name = Language.find(id)?.englishName, name != Language.label(for: id) {
                        Text(name).foregroundStyle(.secondary)
                    }
                    Spacer()
                }
                .frame(height: Self.rowHeight)
                .listRowInsets(EdgeInsets(top: 0, leading: 2, bottom: 0, trailing: 2))
                .listRowSeparator(.hidden)
                .tag(id)
                .contextMenu { Button("Remove") { remove(id) } }
            }
            .onMove { from, to in model.config.targetLanguages.move(fromOffsets: from, toOffset: to) }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .scrollDisabled(model.config.targetLanguages.count <= 6)
        .environment(\.defaultMinListRowHeight, Self.rowHeight)
        .frame(height: CGFloat(min(model.config.targetLanguages.count, 6)) * Self.rowHeight)
        .onDeleteCommand { removeSelected() }
    }

    private func removeSelected() { if let selection { remove(selection) } }

    private func remove(_ id: String) {
        model.config.targetLanguages.removeAll { $0 == id }
        if selection == id { selection = nil }
    }

    var body: some View {
        @Bindable var model = model
        Form {
            Section {
                Picker("My language", selection: $model.config.nativeLanguage) {
                    ForEach(Language.all) { Text($0.label).tag($0.id) }
                }
            } footer: {
                Text("Text in your language is blurred in the eye panel until you hover over it. Click the eyes in the panel to turn this on or off.")
                    .foregroundStyle(.secondary)
            }

            Section {
                VStack(spacing: 0) {
                    if model.config.targetLanguages.isEmpty {
                        Text("No languages yet").foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, minHeight: Self.rowHeight)
                    } else {
                        languageList
                    }
                    Divider()
                    ListButtonBar(canRemove: selection != nil, addHelp: "Add Language", removeHelp: "Remove Language",
                                  remove: { removeSelected() }) {
                        ForEach(Language.all.filter {
                            !model.config.targetLanguages.contains($0.id) && $0.id != model.config.nativeLanguage
                        }) { lang in
                            Button("\(lang.label) – \(lang.englishName)") {
                                model.config.targetLanguages.append(lang.id)
                                selection = lang.id
                            }
                        }
                    }
                }
                .listRowInsets(EdgeInsets())
            } header: {
                Text("Languages I'm learning")
            } footer: {
                Text("These appear first in the quick panel's language ring. Drag to reorder.")
                    .foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
    }
}

// MARK: - API keys

struct APIKeysPane: View {
    enum Page: String, CaseIterable { case actions = "Actions", readAloud = "Read Aloud" }
    @State var page = Page.actions

    var body: some View {
        VStack(spacing: 0) {
            Picker("Keys for", selection: $page) {
                ForEach(Page.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented).labelsHidden().fixedSize()
            .padding(.top, 16)
            switch page {
            case .actions: ActionKeysForm()
            case .readAloud: ReadAloudForm()
            }
        }
    }
}

/// The voice that reads text aloud: built into macOS, or Google Cloud with the user's own key.
private struct ReadAloudForm: View {
    private var model: AppModel { .shared }
    @State private var voicesVersion = 0

    private var languages: [String] {
        var seen = Set<String>()
        return ([model.config.nativeLanguage] + model.config.targetLanguages).filter { seen.insert($0).inserted }
    }

    var body: some View {
        @Bindable var model = model
        let provider = model.config.speech.provider
        let cloud = provider != .system
        Form {
            Section {
                Picker("Provider", selection: $model.config.speech.provider) {
                    ForEach(SpeechProvider.allCases) { Text($0.displayName).tag($0) }
                }
                switch provider {
                case .system: EmptyView()
                case .openRouter:
                    SpeechKeyField(account: ProviderKind.openRouter.rawValue, page: ProviderKind.openRouter.keyPageURL)
                        .id(provider)
                    LabeledContent("Model") { SpeechModelPicker() }
                case .googleCloud:
                    SpeechKeyField(account: Keychain.googleSpeech,
                                   page: URL(string: "https://console.cloud.google.com/apis/credentials"))
                        .id(provider)
                }
            } footer: {
                Text(Self.about(provider)).foregroundStyle(.secondary)
            }

            Section {
                ForEach(languages, id: \.self) { id in
                    LabeledContent(Language.label(for: id)) {
                        HStack {
                            switch provider {
                            case .system: voicePicker(id)
                            case .openRouter: SpeechVoicePicker(languageId: id)
                            case .googleCloud: EmptyView()
                            }
                            SampleButton(languageId: id)
                        }
                    }
                }
                if cloud, let error = Speech.shared.lastError {
                    Label(error, systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(.orange).lineLimit(3).help(error)
                }
            } header: {
                Text("Voices")
            } footer: {
                if !cloud {
                    HStack(alignment: .firstTextBaseline) {
                        Text("Voices marked Enhanced or Premium sound the most natural. Download them in System Settings → Accessibility, with the spoken content settings.")
                            .foregroundStyle(.secondary)
                        Spacer()
                        Button("Open Accessibility…") {
                            NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.Accessibility-Settings.extension")!)
                        }
                    }
                }
            }
        }
        .formStyle(.grouped)
        .onReceive(NotificationCenter.default.publisher(for: AVSpeechSynthesizer.availableVoicesDidChangeNotification)
            .receive(on: DispatchQueue.main)) { _ in voicesVersion += 1 }
        .onChange(of: model.config.speech) { _, _ in Speech.shared.stop(); Speech.shared.clearError() }
    }

    private static func about(_ provider: SpeechProvider) -> String {
        switch provider {
        case .system:
            return "Free, works offline and needs no key."
        case .openRouter:
            return "This is the same OpenRouter key as under Actions. Text you have read aloud is sent to OpenRouter and billed to your account. If it can't be reached, a macOS voice reads instead."
        case .googleCloud:
            return "Text you have read aloud is sent to Google with your own key, which is stored in your Mac's Keychain. The key's project needs the Cloud Text-to-Speech API turned on. If Google can't be reached, a macOS voice reads instead."
        }
    }

    @ViewBuilder
    private func voicePicker(_ id: String) -> some View {
        let voices = SystemVoices.list(for: Language.find(id)?.speechCode ?? "en-US")
        let natural = voices.filter { !SystemVoices.isRobotic($0.identifier) }
        let robotic = voices.filter { SystemVoices.isRobotic($0.identifier) }
        Picker("Voice", selection: Binding<String?>(
            get: { model.config.speech.systemVoices[id] },
            set: { model.config.speech.systemVoices[id] = $0 })) {
            Text(voices.first.map { "Automatic: \($0.name)" } ?? "No voice installed").tag(String?.none)
            Divider()
            ForEach(natural, id: \.identifier) { Text(Self.title($0)).tag(String?.some($0.identifier)) }
            if !robotic.isEmpty {
                Section("Robotic") {
                    ForEach(robotic, id: \.identifier) { Text(Self.title($0)).tag(String?.some($0.identifier)) }
                }
            }
        }
        .labelsHidden().fixedSize()
        .id(voicesVersion)
    }

    private static func title(_ v: AVSpeechSynthesisVoice) -> String {
        let region = v.language.split(separator: "-").last.map(String.init) ?? v.language
        switch v.quality {
        case .premium: return "\(v.name) (\(region), Premium)"
        case .enhanced: return "\(v.name) (\(region), Enhanced)"
        default: return "\(v.name) (\(region))"
        }
    }
}

private struct SpeechKeyField: View {
    let account: String
    let page: URL?
    @State private var draft = ""
    @State private var saved = ""

    var body: some View {
        LabeledContent("API key") {
            HStack {
                SecureField("API key", text: $draft, prompt: Text("Paste your key"))
                    .labelsHidden()
                    .textFieldStyle(.roundedBorder)
                    .onChange(of: draft) { _, v in
                        guard v != saved else { return }
                        saved = v
                        Keychain.setKey(v, account: account)
                        Speech.shared.clearError()
                    }
                if let page { Link("Get a key", destination: page).font(.callout) }
            }
        }
        .onAppear {
            saved = Keychain.key(account: account) ?? ""
            draft = saved
        }
    }
}

/// A button that shows the current choice and opens a searchable list.
struct SearchButton: View {
    let title: String
    let prompt: String
    let items: [SearchItem]
    let selected: String?
    var allowsCustom = true
    let onPick: (String) -> Void
    @State private var open = false

    var body: some View {
        Button { open = true } label: {
            HStack(spacing: 4) {
                Text(title).lineLimit(1).truncationMode(.middle)
                Image(systemName: "chevron.up.chevron.down").font(.system(size: 9, weight: .semibold))
            }
        }
        .popover(isPresented: $open, arrowEdge: .bottom) {
            SearchList(prompt: prompt, items: items, selected: selected, allowsCustom: allowsCustom) { id in
                onPick(id)
                open = false
            }
        }
    }
}

private struct SpeechModelPicker: View {
    private var model: AppModel { .shared }
    private var catalog: SpeechCatalog { .shared }

    var body: some View {
        let chosen = model.config.speech.openRouterModel
        VStack(alignment: .trailing, spacing: 4) {
            SearchButton(title: chosen, prompt: "Search, or type a model ID", items: items, selected: chosen) {
                model.config.speech.openRouterModel = $0
            }
            if let error = catalog.error {
                note("Couldn't load the list: \(error)")
            } else if catalog.models != nil, catalog.model(chosen) == nil {
                note("This model isn't in OpenRouter's list. It may have been retired.")
            }
        }
        .task { await catalog.load() }
    }

    private var items: [SearchItem] {
        let best = OpenRouterSpeech.defaultModel
        return [SearchItem(id: best.id, title: best.id, detail: best.name, badge: "Recommended")]
            + (catalog.models ?? []).filter { $0.id != best.id }.map { SearchItem(id: $0.id, title: $0.id, detail: $0.name) }
    }

    private func note(_ text: String) -> some View {
        Text(text).font(.caption).foregroundStyle(.orange).lineLimit(2).help(text)
    }
}

private struct SpeechVoicePicker: View {
    let languageId: String
    private var model: AppModel { .shared }

    var body: some View {
        let speech = model.config.speech
        let details = SpeechCatalog.shared.model(speech.openRouterModel)
            ?? (speech.openRouterModel == OpenRouterSpeech.defaultModel.id ? OpenRouterSpeech.defaultModel : nil)
        let key = OpenRouterSpeech.voiceKey(model: speech.openRouterModel, languageId: languageId)
        let chosen = speech.openRouterVoices[key]
        let automatic = details.flatMap { OpenRouterSpeech.automaticVoice($0, languageId: languageId) }
        SearchButton(title: chosen ?? automatic.map { "Automatic: \($0)" } ?? "Automatic",
                     prompt: "Search, or type a voice ID",
                     items: [SearchItem(id: "", title: "Automatic", detail: automatic)]
                        + (details?.voices ?? []).map { SearchItem(id: $0, title: $0) },
                     selected: chosen ?? "") {
            model.config.speech.openRouterVoices[key] = $0.isEmpty ? nil : $0
        }
    }
}

/// Says the name of the language in that language.
private struct SampleButton: View {
    let languageId: String
    @State private var hover = false

    var body: some View {
        let id = "sample-\(languageId)"
        Button { Speech.shared.toggle(Language.label(for: languageId), languageId: languageId, id: id) } label: {
            SpeakSymbol(id: id, hovering: hover).frame(width: 20)
        }
        .onHover { hover = $0 }
        .help("Play a sample")
    }
}

/// Shows the chosen model and opens the provider's own list of models to choose another.
struct ModelPicker: View {
    let apiKey: String
    private var model: AppModel { .shared }
    private var catalog: ModelCatalog { .shared }

    var body: some View {
        let settings = model.config.provider
        let list = catalog.list(settings)
        let loading = catalog.isLoading(settings)
        VStack(alignment: .trailing, spacing: 4) {
            HStack(spacing: 6) {
                SearchButton(title: settings.model.isEmpty ? "Choose…" : settings.model,
                             prompt: "Search, or type a model ID", items: Self.items(list, kind: settings.kind),
                             selected: settings.model) { model.config.provider.model = $0 }
                if loading {
                    ProgressView().controlSize(.small).frame(width: 20)
                } else {
                    Button { refresh(force: true) } label: { Image(systemName: "arrow.clockwise").frame(width: 20) }
                        .buttonStyle(.borderless).disabled(apiKey.isEmpty)
                        .help("Update the list of models").accessibilityLabel("Update the list of models")
                }
            }
            if let error = catalog.error(settings) {
                note("Couldn't load the list: \(error)")
            } else if let list, !list.isEmpty, !settings.model.isEmpty, !list.contains(where: { $0.id == settings.model }) {
                note("This model isn't in the provider's list. It may have been retired.")
            }
        }
        // Waits for typing to pause, so a key is not tried letter by letter.
        .task(id: "\(settings.kind.rawValue)|\(settings.baseURL)|\(apiKey)") {
            try? await Task.sleep(nanoseconds: 600_000_000)
            if !Task.isCancelled { refresh(force: false) }
        }
    }

    private func note(_ text: String) -> some View {
        Text(text).font(.caption).foregroundStyle(.orange).lineLimit(2).help(text)
    }

    private func refresh(force: Bool) {
        let settings = model.config.provider
        Task { await catalog.load(settings, apiKey: apiKey, force: force) }
    }

    /// The recommended model first, then the provider's list.
    static func items(_ list: [ModelInfo]?, kind: ProviderKind) -> [SearchItem] {
        let best = kind.defaultModel
        let rest = (list ?? []).filter { $0.id != best }.map { SearchItem(id: $0.id, title: $0.id, detail: $0.name) }
        guard !best.isEmpty else { return rest }
        let name = list?.first { $0.id == best }?.name
        return [SearchItem(id: best, title: best, detail: name, badge: "Recommended")] + rest
    }
}

/// The model that runs the actions.
private struct ActionKeysForm: View {
    private var model: AppModel { .shared }
    @State private var keyDraft = ""
    @State private var testState: TestState = .idle

    enum TestState: Equatable { case idle, running, ok, failed(String) }

    var body: some View {
        @Bindable var model = model
        let kind = model.config.provider.kind
        Form {
            Section {
                Picker("Provider", selection: Binding(
                    get: { model.config.provider.kind },
                    set: { newKind in
                        model.config.provider.kind = newKind
                        model.config.provider.model = newKind.defaultModel
                        keyDraft = Keychain.apiKey(for: newKind) ?? ""
                        testState = .idle
                    })) {
                    ForEach(ProviderKind.allCases) { Text($0.displayName).tag($0) }
                }

                LabeledContent("API key") {
                    HStack {
                        SecureField("API key", text: $keyDraft, prompt: Text("Paste your key"))
                            .labelsHidden()
                            .textFieldStyle(.roundedBorder)
                            .onSubmit { Keychain.setAPIKey(keyDraft, for: kind) }
                            .onChange(of: keyDraft) { _, v in Keychain.setAPIKey(v, for: kind); testState = .idle }
                        if let url = kind.keyPageURL {
                            Link("Get a key", destination: url).font(.callout)
                        }
                    }
                }

                LabeledContent("Model") { ModelPicker(apiKey: keyDraft) }

                if kind == .custom {
                    TextField("Base URL", text: $model.config.provider.customBaseURL,
                              prompt: Text("https://example.com/v1"))
                }
            } footer: {
                Text("Risee calls the provider directly with your own key. The key is stored in your Mac's Keychain and is never sent anywhere else.")
                    .foregroundStyle(.secondary)
            }

            Section {
                HStack {
                    Button("Test Connection") { test() }
                        .disabled(keyDraft.isEmpty || testState == .running)
                    Spacer()
                    switch testState {
                    case .idle: EmptyView()
                    case .running: ProgressView().controlSize(.small)
                    case .ok: Label("Working", systemImage: "checkmark.circle.fill").foregroundStyle(.green)
                    case .failed(let msg):
                        Label(msg, systemImage: "exclamationmark.triangle.fill")
                            .foregroundStyle(.orange).lineLimit(2).help(msg)
                    }
                }
            }
        }
        .formStyle(.grouped)
        .onAppear { keyDraft = Keychain.apiKey(for: model.config.provider.kind) ?? "" }
    }

    private func test() {
        testState = .running
        let settings = model.config.provider
        let key = keyDraft
        Task { @MainActor in
            do {
                _ = try await LLMClient.complete(messages: [ChatMessage(role: "user", content: "Reply with OK.")],
                                                 settings: settings, apiKey: key)
                testState = .ok
            } catch {
                testState = .failed(error.localizedDescription)
            }
        }
    }
}

// MARK: - Actions

struct ActionsPane: View {
    private var model: AppModel { .shared }
    @State private var selection: String?
    @State private var pendingDelete: Action?
    @State private var pendingReset: Action?

    var body: some View {
        HStack(alignment: .top, spacing: 20) {
            sidebar.frame(width: 180)
            if let action = model.action(id: selection) {
                detail(action)
            } else {
                Text("Select an action").foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .padding(20)
        .onAppear { if selection == nil { selection = model.actions.first?.id } }
        .alert(deleteTitle, isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
               presenting: pendingDelete) { action in
            Button("Delete", role: .destructive) { remove(action.id) }
            Button("Cancel", role: .cancel) {}.keyboardShortcut(.defaultAction)
        } message: { _ in
            Text("You can't undo this. Results already saved in History stay there.")
        }
        .alert("Replace the instructions of “\(pendingReset?.name ?? "")”?",
               isPresented: Binding(get: { pendingReset != nil }, set: { if !$0 { pendingReset = nil } }),
               presenting: pendingReset) { action in
            Button("Replace", role: .destructive) {
                if let original = action.original { edit(action.id) { $0.prompt = original.prompt } }
            }
            Button("Cancel", role: .cancel) {}.keyboardShortcut(.defaultAction)
        } message: { _ in
            Text("Your own instructions for this action will be lost. The icon and the name stay.")
        }
    }

    private var deleteTitle: String {
        guard let a = pendingDelete else { return "" }
        return "Delete “\([a.icon ?? "", a.name].filter { !$0.isEmpty }.joined(separator: " "))”?"
    }

    private var sidebar: some View {
        VStack(spacing: 0) {
            List(selection: $selection) {
                ForEach(model.actions) { action in
                    HStack(spacing: 8) {
                        Text(action.icon ?? "").frame(width: 20)
                        Text(action.name.isEmpty ? "Untitled" : action.name).lineLimit(1)
                    }
                    .padding(.vertical, 3)
                    .listRowSeparator(.hidden)
                    .tag(action.id)
                    .contextMenu {
                        Button("Delete…", role: .destructive) { askToDelete(action.id) }
                            .disabled(model.actions.count <= 1)
                    }
                }
                .onMove { from, to in model.actions.move(fromOffsets: from, toOffset: to) }
            }
            .listStyle(.inset)
            .scrollContentBackground(.hidden)
            .onDeleteCommand { askToDelete(selection) }
            Divider()
            ListButtonBar(canRemove: selectedIndex != nil && model.actions.count > 1,
                          addHelp: "Add Action", removeHelp: "Delete Action",
                          remove: { askToDelete(selection) }) {
                Button("New Action") { add(Action(id: UUID().uuidString.lowercased(), name: "New Action", icon: "✨",
                                                  prompt: "", addToHistory: true, isPreset: false)) }
                let missing = Action.defaults.filter { d in !model.actions.contains { $0.original?.id == d.id } }
                if !missing.isEmpty {
                    Section("Defaults") {
                        ForEach(missing) { d in Button("\(d.icon ?? "") \(d.name)") { add(d) } }
                    }
                }
            }
        }
        .fieldBox()
    }

    private func detail(_ action: Action) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 10) {
                GridRow {
                    Text("Icon")
                    EmojiField(text: Binding(
                        get: { model.action(id: action.id)?.icon ?? "" },
                        set: { icon in edit(action.id) { $0.icon = icon } }))
                        .frame(width: 48, height: 28)   // macOS 27's rounder fields need room around the emoji
                        .help("Click to choose an emoji")
                }
                GridRow {
                    Text("Name")
                    TextField("Name", text: field(action, \.name)).labelsHidden().textFieldStyle(.roundedBorder)
                }
                GridRow {
                    Text("History")
                    Toggle("Save results to history", isOn: field(action, \.addToHistory)).toggleStyle(.checkbox)
                }
            }
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Instructions")
                    Spacer()
                    if let original = action.original, original.prompt != action.prompt {
                        Button("Use Default…") { pendingReset = action }.controlSize(.small)
                            .help("Replace these instructions with the ones that come with Risee")
                    }
                }
                TextEditor(text: field(action, \.prompt))
                    .font(.body)
                    .scrollContentBackground(.hidden)
                    .overlay(alignment: .topLeading) {
                        if action.prompt.isEmpty {
                            Text("What should this action do with the text?")
                                .foregroundStyle(.tertiary).padding(.leading, 5).allowsHitTesting(false)
                        }
                    }
                    .padding(8)
                    .frame(maxHeight: .infinity)
                    .fieldBox()
                    .accessibilityLabel("Instructions")
            }
        }
        .id(action.id)   // separate undo history and focus per action
    }

    // Look actions up by id: a field can still be read once after its action was deleted.
    private func field<T>(_ action: Action, _ key: WritableKeyPath<Action, T>) -> Binding<T> {
        Binding(get: { (model.action(id: action.id) ?? action)[keyPath: key] },
                set: { value in edit(action.id) { $0[keyPath: key] = value } })
    }

    private func edit(_ id: String, _ change: (inout Action) -> Void) {
        guard let i = model.actions.firstIndex(where: { $0.id == id }) else { return }
        change(&model.actions[i])
    }

    private var selectedIndex: Int? { model.actions.firstIndex { $0.id == selection } }

    private func add(_ a: Action) {
        model.actions.append(a)
        selection = a.id
    }

    /// Every way to delete an action goes through the confirmation alert.
    private func askToDelete(_ id: String?) {
        guard model.actions.count > 1 else { return }
        pendingDelete = model.action(id: id)
    }

    private func remove(_ id: String) {
        guard model.actions.count > 1, let i = model.actions.firstIndex(where: { $0.id == id }) else { return }
        model.actions.remove(at: i)
        if selection == id { selection = model.actions[min(i, model.actions.count - 1)].id }
    }
}
