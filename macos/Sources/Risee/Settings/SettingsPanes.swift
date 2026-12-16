import SwiftUI
import ServiceManagement

// MARK: - General

struct GeneralPane: View {
    let eyeToggle: (Bool) -> Void
    @State private var launchAtLogin = SMAppService.mainApp.status == .enabled
    @State private var trusted = SelectionGrabber.isTrusted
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
                    Text("⇧ ⌥ Space").foregroundStyle(.secondary)
                }
                Toggle(isOn: $model.config.autoCopySelection) {
                    Text("Fill the quick panel with selected text")
                    Text("Copies the current selection when you press the shortcut. Falls back to the clipboard.")
                }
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

            Section {
                LabeledContent("Accessibility") {
                    if trusted {
                        Label("Allowed", systemImage: "checkmark.circle.fill").foregroundStyle(.green)
                    } else {
                        Button("Allow…") {
                            SelectionGrabber.requestTrust()
                            SelectionGrabber.openAccessibilitySettings()
                        }
                    }
                }
            } header: {
                Text("Permissions")
            } footer: {
                Text("Risee needs Accessibility access to copy the text you have selected in other apps.")
                    .foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            trusted = SelectionGrabber.isTrusted
        }
    }
}

// MARK: - Languages

struct LanguagesPane: View {
    private var model: AppModel { .shared }

    var body: some View {
        @Bindable var model = model
        Form {
            Section {
                Picker("My language", selection: $model.config.nativeLanguage) {
                    ForEach(Language.all) { Text($0.label).tag($0.id) }
                }
            } footer: {
                Text("Text in your language is blurred in the eye panel until you hover over it.")
                    .foregroundStyle(.secondary)
            }

            Section {
                List {
                    ForEach(model.config.targetLanguages, id: \.self) { id in
                        HStack {
                            Image(systemName: "line.3.horizontal").foregroundStyle(.tertiary)
                            Text(Language.label(for: id))
                            Spacer()
                            Button {
                                model.config.targetLanguages.removeAll { $0 == id }
                            } label: {
                                Image(systemName: "minus.circle.fill").foregroundStyle(.secondary)
                            }
                            .buttonStyle(.plain)
                            .help("Remove")
                        }
                    }
                    .onMove { from, to in model.config.targetLanguages.move(fromOffsets: from, toOffset: to) }
                }
                Menu("Add Language") {
                    ForEach(Language.all.filter {
                        !model.config.targetLanguages.contains($0.id) && $0.id != model.config.nativeLanguage
                    }) { lang in
                        Button(lang.label) { model.config.targetLanguages.append(lang.id) }
                    }
                }
                .fixedSize()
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

                TextField("Model", text: $model.config.provider.model, prompt: Text(kind.defaultModel))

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

    var body: some View {
        HSplitView {
            VStack(spacing: 0) {
                List(selection: $selection) {
                    ForEach(model.actions) { action in
                        HStack(spacing: 6) {
                            Text(action.icon ?? "•")
                            Text(action.name)
                        }
                        .tag(action.id)
                    }
                    .onMove { from, to in model.actions.move(fromOffsets: from, toOffset: to) }
                }
                Divider()
                HStack(spacing: 0) {
                    Button { add() } label: { Image(systemName: "plus").frame(width: 24, height: 20) }
                        .help("Add Action")
                    Button { remove() } label: { Image(systemName: "minus").frame(width: 24, height: 20) }
                        .disabled(selectedIndex == nil || model.actions.count <= 1)
                        .help("Delete Action")
                    Spacer()
                }
                .buttonStyle(.borderless)
                .padding(4)
            }
            .frame(minWidth: 160, idealWidth: 180, maxWidth: 220)

            Group {
                if let action = model.action(id: selection) {
                    Form {
                        TextField("Icon", text: Binding(
                            get: { model.action(id: action.id)?.icon ?? "" },
                            set: { icon in edit(action.id) { $0.icon = String(icon.prefix(2)) } }))
                        TextField("Name", text: field(action, \.name))
                        Toggle("Save results to history", isOn: field(action, \.addToHistory))
                        Section("Instructions") {
                            TextEditor(text: field(action, \.prompt))
                                .font(.body)
                                .frame(minHeight: 140)
                        }
                    }
                    .formStyle(.grouped)
                } else {
                    Text("Select an action").foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .frame(minWidth: 320)
        }
        .onAppear { if selection == nil { selection = model.actions.first?.id } }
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

    private func add() {
        let a = Action(id: UUID().uuidString.lowercased(), name: "New Action", icon: "✨",
                       prompt: "Describe what this action should do with the text.", addToHistory: true, isPreset: false)
        model.actions.append(a)
        selection = a.id
    }

    private func remove() {
        guard let i = selectedIndex, model.actions.count > 1 else { return }
        model.actions.remove(at: i)
        selection = model.actions[min(i, model.actions.count - 1)].id
    }
}
