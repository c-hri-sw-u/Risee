import AppKit
import SwiftUI

/// The first thing a new user sees. The tour comes after its third page, and the last page after the tour.
@MainActor
final class WelcomeWindowController: NSWindowController, NSWindowDelegate {
    static let size = NSSize(width: 600, height: 480)
    private let state = WelcomeState()
    private let onClose: () -> Void

    init(startTour: @escaping () -> Void, openKeys: @escaping () -> Void, onClose: @escaping () -> Void) {
        self.onClose = onClose
        let window = NSWindow(contentRect: NSRect(origin: .zero, size: Self.size),
                              styleMask: [.titled, .closable, .fullSizeContentView], backing: .buffered, defer: true)
        window.title = "Welcome to Risee"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isMovableByWindowBackground = true
        window.isReleasedWhenClosed = false
        super.init(window: window)
        window.delegate = self
        state.startTour = { [weak window] in
            window?.orderOut(nil)
            startTour()
        }
        state.openKeys = openKeys
        state.finish = { [weak window] in window?.close() }
        let host = NSHostingView(rootView: WelcomeView(state: state))
        host.sizingOptions = []
        window.contentView = host
        window.setContentSize(Self.size)
    }

    required init?(coder: NSCoder) { fatalError() }

    func show(_ page: WelcomeState.Page) {
        if page == .purpose { state.reset() }
        state.page = page
        state.isShown = true
        if window?.isVisible != true { window?.center() }
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
    }

    func windowWillClose(_ notification: Notification) {
        state.isShown = false
        onClose()
    }
}

@MainActor
@Observable
final class WelcomeState {
    enum Page: Int, CaseIterable { case purpose, languages, privacy, setup }

    var page = Page.purpose
    var purposes: Set<Purpose> = []
    var native = ""
    var targets: [String] = []
    var isShown = false
    @ObservationIgnored var startTour: () -> Void = {}
    @ObservationIgnored var openKeys: () -> Void = {}
    @ObservationIgnored var finish: () -> Void = {}
    private var model: AppModel { .shared }

    init() { reset() }

    func reset() {
        purposes = []
        native = model.config.nativeLanguage
        targets = model.config.targetLanguages.filter { $0 != native }
    }

    var canContinue: Bool { page != .languages || !targets.isEmpty }

    func pickNative(_ id: String) {
        native = id
        targets.removeAll { $0 == id }
    }

    func toggleTarget(_ id: String) {
        if targets.contains(id) { targets.removeAll { $0 == id } } else { targets.append(id) }
    }

    func next() {
        guard canContinue else { return }
        switch page {
        case .purpose:
            // Someone who has been here before has their own order by now.
            if !model.config.welcomed { model.actions = Purpose.order(model.actions, for: purposes) }
            page = .languages
        case .languages:
            model.config.nativeLanguage = native
            model.config.targetLanguages = targets
            page = .privacy
        case .privacy: startTour()
        case .setup: finish()
        }
    }

    func back() { if let before = Page(rawValue: page.rawValue - 1) { page = before } }
}

struct WelcomeView: View {
    @Bindable var state: WelcomeState

    var body: some View {
        VStack(spacing: 0) {
            Group {
                switch state.page {
                case .purpose: PurposePage(state: state)
                case .languages: WelcomeLanguagesPage(state: state)
                case .privacy: PrivacyPage()
                case .setup: SetupPage(state: state)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .padding(.horizontal, 44)
            .padding(.top, 34)
            footer
        }
        .frame(width: WelcomeWindowController.size.width, height: WelcomeWindowController.size.height)
        .background(Color(nsColor: .windowBackgroundColor))
        .ignoresSafeArea()
    }

    private var footer: some View {
        ZStack {
            HStack(spacing: 7) {
                ForEach(WelcomeState.Page.allCases, id: \.self) { page in
                    Circle().fill(page == state.page ? Color.primary.opacity(0.7) : Color.primary.opacity(0.18)).frame(width: 7, height: 7)
                }
            }
            .accessibilityElement()
            .accessibilityLabel("Page \(state.page.rawValue + 1) of \(WelcomeState.Page.allCases.count)")
            HStack {
                if state.page == .languages || state.page == .privacy { Button("Back") { state.back() } }
                Spacer()
                if state.page == .privacy { Button("Skip the Tour") { state.page = .setup } }
                Button(nextTitle) { state.next() }
                    .keyboardShortcut(.defaultAction)
                    .disabled(!state.canContinue)
            }
            .controlSize(.large)
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 18)
    }

    private var nextTitle: String {
        switch state.page {
        case .purpose, .languages: return "Continue"
        case .privacy: return "Try It"
        case .setup: return "Done"
        }
    }
}

private struct PageTitle: View {
    let title: String
    let detail: String

    var body: some View {
        VStack(spacing: 6) {
            Text(title).font(.system(size: 24, weight: .bold))
            Text(detail).font(.system(size: 13)).foregroundStyle(.secondary)
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity)
    }
}

// MARK: - Pages

private struct PurposePage: View {
    let state: WelcomeState

    var body: some View {
        VStack(spacing: 18) {
            Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 64, height: 64)
                .accessibilityHidden(true)
            PageTitle(title: "What will you use Risee for?",
                      detail: "Select words anywhere on your Mac, press \(AppModel.shared.config.quickShortcut.display), and run an action on them.\nChoose all that apply.")
            LazyVGrid(columns: [GridItem(spacing: 12), GridItem()], spacing: 12) {
                ForEach(Purpose.allCases) { purpose in
                    let on = state.purposes.contains(purpose)
                    Button {
                        if on { state.purposes.remove(purpose) } else { state.purposes.insert(purpose) }
                    } label: { card(purpose, on) }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            Spacer(minLength: 0)
        }
    }

    private func card(_ purpose: Purpose, _ on: Bool) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: purpose.symbol).font(.system(size: 17)).foregroundStyle(on ? Color.accentColor : .secondary)
                .frame(width: 24)
            VStack(alignment: .leading, spacing: 3) {
                Text(purpose.title).font(.system(size: 13, weight: .semibold))
                Text(purpose.detail).font(.system(size: 11)).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .frame(maxWidth: .infinity, minHeight: 92, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 10).fill(on ? Color.accentColor.opacity(0.1) : Color(nsColor: .controlBackgroundColor)))
        .overlay(RoundedRectangle(cornerRadius: 10)
            .strokeBorder(on ? Color.accentColor : Color(nsColor: .separatorColor), lineWidth: on ? 2 : 1))
        .contentShape(RoundedRectangle(cornerRadius: 10))
    }
}

private struct WelcomeLanguagesPage: View {
    let state: WelcomeState
    @State private var query = ""
    /// Those chosen when the page opened come first, and don't jump around while clicking.
    @State private var first: [String] = []

    private var languages: [Language] {
        let typed = query.trimmingCharacters(in: .whitespaces)
        let all = first.compactMap { Language.find($0) } + Language.all.filter { !first.contains($0.id) }
        return all.filter {
            $0.id != state.native && (typed.isEmpty || $0.label.localizedCaseInsensitiveContains(typed)
                || $0.englishName.localizedCaseInsensitiveContains(typed))
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            PageTitle(title: "Which languages do you use?",
                      detail: "They come first in the quick panel. You can change them in Settings.")
            HStack {
                Text("My language").fontWeight(.medium)
                Spacer()
                SearchButton(title: Language.label(for: state.native), prompt: "Search languages",
                             items: Language.all.map { SearchItem(id: $0.id, title: $0.label, detail: $0.englishName) },
                             selected: state.native, allowsCustom: false) { state.pickNative($0) }
            }
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Languages I’m learning or need").fontWeight(.medium)
                    Spacer()
                    TextField("Search", text: $query, prompt: Text("Search")).textFieldStyle(.roundedBorder).frame(width: 150)
                }
                ScrollView {
                    LazyVGrid(columns: [GridItem(spacing: 8), GridItem()], alignment: .leading, spacing: 2) {
                        ForEach(languages) { language in row(language) }
                    }
                    .padding(8)
                }
                .fieldBox()
                Text(state.targets.isEmpty ? "Choose at least one." : "Chosen: " + state.targets.map(Language.label(for:)).joined(separator: ", "))
                    .font(.callout).foregroundStyle(.secondary).lineLimit(1)
            }
        }
        .onAppear { first = state.targets }
    }

    private func row(_ language: Language) -> some View {
        Toggle(isOn: Binding(get: { state.targets.contains(language.id) }, set: { _ in state.toggleTarget(language.id) })) {
            HStack(spacing: 5) {
                Text(language.label)
                if language.englishName != language.label { Text(language.englishName).foregroundStyle(.secondary) }
            }
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .toggleStyle(.checkbox)
        .padding(.horizontal, 4).padding(.vertical, 3)
    }
}

private struct InfoRow<Trailing: View>: View {
    let symbol: String
    let title: String
    let detail: String
    @ViewBuilder let trailing: Trailing

    var body: some View {
        HStack(alignment: .center, spacing: 14) {
            Image(systemName: symbol).font(.system(size: 22)).foregroundStyle(Color.accentColor).frame(width: 32)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.system(size: 13, weight: .semibold))
                Text(detail).font(.system(size: 12)).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 8)
            trailing
        }
    }
}

private struct PrivacyPage: View {
    var body: some View {
        VStack(spacing: 30) {
            PageTitle(title: "Your data stays on your Mac", detail: "Risee has no account and no server.")
            VStack(alignment: .leading, spacing: 22) {
                InfoRow(symbol: "internaldrive", title: "History and settings are files on this Mac",
                        detail: "You can search them, change them and delete them at any time.") {}
                InfoRow(symbol: "key", title: "Your API key is kept in the Keychain",
                        detail: "macOS encrypts it there, like your other passwords.") {}
                InfoRow(symbol: "paperplane", title: "Text goes straight to the AI service you choose",
                        detail: "Only when you run something that needs it, and with your own key.") {}
            }
            Spacer(minLength: 0)
            Text("Next: a one-minute tour with sample text. Nothing is sent anywhere.")
                .font(.callout).foregroundStyle(.secondary)
        }
        .padding(.top, 14)
    }
}

private struct SetupPage: View {
    let state: WelcomeState
    @State private var trusted = SelectionGrabber.isTrusted
    @State private var hasKey = false
    private var model: AppModel { .shared }

    var body: some View {
        VStack(spacing: 28) {
            PageTitle(title: trusted && hasKey ? "You’re all set" : "Two things to set up",
                      detail: trusted && hasKey ? "Select text anywhere and press \(AppModel.shared.config.quickShortcut.display)." : "Then select text anywhere and press \(AppModel.shared.config.quickShortcut.display).")
            VStack(spacing: 14) {
                box {
                    InfoRow(symbol: "accessibility", title: "Allow Accessibility",
                            detail: "Lets Risee copy the text you selected in other apps when you press the shortcut.") {
                        if trusted { done("Allowed") } else {
                            Button("Allow…") {
                                SelectionGrabber.requestTrust()
                                SelectionGrabber.openAccessibilitySettings()
                            }
                        }
                    }
                }
                box {
                    InfoRow(symbol: "sparkles", title: "Add an AI service",
                            detail: "Risee uses your own API key. OpenRouter is the easiest start: one key for many models.") {
                        if hasKey { done("Added") } else {
                            VStack(alignment: .trailing, spacing: 6) {
                                Button("Add Key…") { state.openKeys() }
                                if let page = ProviderKind.openRouter.keyPageURL { Link("Get a key", destination: page).font(.callout) }
                            }
                        }
                    }
                }
            }
            Spacer(minLength: 0)
            Text("You can also do this later, in Settings.").font(.callout).foregroundStyle(.secondary)
        }
        .padding(.top, 14)
        // macOS doesn't tell apps when the permission changes.
        .task(id: state.isShown) {
            while state.isShown, !Task.isCancelled {
                trusted = SelectionGrabber.isTrusted
                hasKey = Keychain.apiKey(for: model.config.provider.kind) != nil
                try? await Task.sleep(nanoseconds: 1_000_000_000)
            }
        }
    }

    private func done(_ text: String) -> some View {
        Label(text, systemImage: "checkmark.circle.fill").foregroundStyle(.green)
    }

    private func box<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        content().padding(16).frame(maxWidth: .infinity, alignment: .leading).fieldBox()
    }
}
