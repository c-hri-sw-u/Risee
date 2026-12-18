import AppKit
import Carbon.HIToolbox
import Combine
import Observation

@main
enum RiseeMain {
    static func main() {
        let app = NSApplication.shared
        let delegate = MainActor.assumeIsolated { AppDelegate() }
        app.delegate = delegate
        app.setActivationPolicy(.accessory)   // menu bar app: no Dock icon
        app.run()
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let model = AppModel.shared
    private var statusItem: NSStatusItem!
    private var hotKey: HotKey?
    private let quickInput = QuickInputController()
    private lazy var settings: SettingsWindowController = {
        let c = SettingsWindowController()
        c.eyeToggle = { [weak self] on in on ? self?.eye.show() : self?.eye.hide() }
        c.showWelcome = { [weak self] in
            self?.settings.close()
            self?.welcome.show(.purpose)
        }
        return c
    }()
    private lazy var history = HistoryWindowController()
    private lazy var eye = EyeController(openHistory: { [weak self] in self?.history.show() },
                                         openSettings: { [weak self] in self?.settings.show(pane: nil) })

    private lazy var welcome: WelcomeWindowController = WelcomeWindowController(
        startTour: { [weak self] in self?.tour.start() },
        openKeys: { [weak self] in self?.settings.show(pane: "apiKeys") },
        onClose: { [weak self] in self?.welcomeClosed() })
    private lazy var tour: Tour = Tour(quick: quickInput, eye: eye, menuIcon: { [weak self] in self?.statusItem.button?.window?.frame },
                                 onEnd: { [weak self] in self?.welcome.show(.setup) })

    private var quickMenuItem: NSMenuItem!
    private var eyeMenuItem: NSMenuItem!
    private var setupMenuItem: NSMenuItem!
    private var updateMenuItem: NSMenuItem!
    /// Whether an update window would get in the way right now.
    private let inUse = CurrentValueSubject<Bool, Never>(false)

    func applicationDidFinishLaunching(_ notification: Notification) {
        quickInput.openSettings = { [weak self] pane in self?.settings.show(pane: pane) }
        quickInput.openHistory = { [weak self] target in self?.history.show(focus: target) }
        setupMainMenu()
        setupStatusItem()
        applyAppearance()
        observeAppearance()

        watchHotKey()

        observeUse()
        Updates.shared.start(busy: inUse.eraseToAnyPublisher())

        // The eye panel waits until the welcome window is done.
        if !model.config.welcomed || CommandLine.arguments.contains("--welcome") {
            welcome.show(.purpose)
        } else if model.config.eyeVisible {
            eye.show()
        }
    }

    // MARK: Quick panel shortcut

    private var appliedHotKey: (shortcut: Shortcut, paused: Bool)?

    /// Registers the shortcut again whenever it changes in Settings.
    private func watchHotKey() {
        let (shortcut, paused) = withObservationTracking {
            (model.config.quickShortcut, model.hotKeyPaused)
        } onChange: {
            DispatchQueue.main.async { [weak self] in self?.watchHotKey() }
        }
        guard appliedHotKey?.shortcut != shortcut || appliedHotKey?.paused != paused else { return }
        appliedHotKey = (shortcut, paused)

        hotKey?.invalidate()
        hotKey = nil
        quickMenuItem?.keyEquivalent = shortcut.keyEquivalent
        quickMenuItem?.keyEquivalentModifierMask = shortcut.flags
        guard !paused else { return }
        hotKey = HotKey(keyCode: shortcut.keyCode, modifiers: shortcut.carbonModifiers) { [weak self] in
            guard let self else { return }
            self.quickInput.toggleAtCursor(autoCopy: self.model.config.autoCopySelection)
        }
        let failed = hotKey == nil
        if model.hotKeyFailed != failed { model.hotKeyFailed = failed }
    }

    private func welcomeClosed() {
        model.config.welcomed = true
        if model.config.eyeVisible, !tour.isRunning { eye.show() }
    }

    // MARK: Main menu

    /// A menu bar app shows no main menu, but AppKit still routes ⌘V, ⌘C, ⌘Z… through it.
    /// Without one, those shortcuts do nothing in text fields (e.g. pasting an API key).
    private func setupMainMenu() {
        NSApp.mainMenu = Self.makeMainMenu(settingsTarget: self, settingsAction: #selector(openSettings))
    }

    static func makeMainMenu(settingsTarget: AnyObject?, settingsAction: Selector?) -> NSMenu {
        func submenu(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
            let menu = NSMenu(title: title)
            items.forEach(menu.addItem)
            let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            item.submenu = menu
            return item
        }

        let settings = NSMenuItem(title: "Settings…", action: settingsAction, keyEquivalent: ",")
        settings.target = settingsTarget
        let redo = NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]

        let main = NSMenu()
        main.addItem(submenu("Risee", [
            settings,
            .separator(),
            NSMenuItem(title: "Quit Risee", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        ]))
        main.addItem(submenu("Edit", [
            NSMenuItem(title: "Undo", action: Selector(("undo:")), keyEquivalent: "z"),
            redo,
            .separator(),
            NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"),
            NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"),
            NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"),
            NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        ]))
        main.addItem(submenu("Window", [
            NSMenuItem(title: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        ]))
        return main
    }

    // MARK: Menu bar

    private func setupStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let button = statusItem.button {
            let image = Bundle.main.image(forResource: "iconTemplate")
                ?? NSImage(systemSymbolName: "eye", accessibilityDescription: "Risee")
            image?.size = NSSize(width: 18, height: 18)
            image?.isTemplate = true
            button.image = image
            button.toolTip = "Risee"
        }

        let menu = NSMenu()
        menu.delegate = self

        let shortcut = model.config.quickShortcut
        quickMenuItem = NSMenuItem(title: "Open Quick Panel", action: #selector(openQuickPanel), keyEquivalent: shortcut.keyEquivalent)
        quickMenuItem.keyEquivalentModifierMask = shortcut.flags
        menu.addItem(quickMenuItem)

        eyeMenuItem = NSMenuItem(title: "Hide Eye Panel", action: #selector(toggleEye), keyEquivalent: "")
        menu.addItem(eyeMenuItem)

        setupMenuItem = NSMenuItem(title: "Finish Setting Up…", action: #selector(finishSetup), keyEquivalent: "")
        menu.addItem(setupMenuItem)

        menu.addItem(.separator())
        menu.addItem(NSMenuItem(title: "History…", action: #selector(openHistory), keyEquivalent: "y"))
        menu.addItem(NSMenuItem(title: "Settings…", action: #selector(openSettings), keyEquivalent: ","))
        menu.addItem(.separator())
        updateMenuItem = NSMenuItem(title: "Check for Updates…", action: #selector(checkForUpdates), keyEquivalent: "")
        menu.addItem(updateMenuItem)
        menu.addItem(.separator())
        menu.addItem(NSMenuItem(title: "Quit Risee", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))

        for item in menu.items where item.action != #selector(NSApplication.terminate(_:)) { item.target = self }
        // macOS 26 and later put an icon on Settings and Quit by themselves. Give every item one.
        let symbols: [Selector: String] = [
            #selector(openQuickPanel): "character.cursor.ibeam", #selector(openHistory): "clock", #selector(finishSetup): "checklist",
            #selector(openSettings): "gear", #selector(checkForUpdates): "arrow.triangle.2.circlepath",
            #selector(NSApplication.terminate(_:)): "power"]
        for item in menu.items where item.image == nil {
            if let action = item.action, let symbol = symbols[action] { item.image = Self.symbol(symbol) }
        }
        menu.items.forEach(Self.alwaysShowImage)
        statusItem.menu = menu
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        eyeMenuItem.title = eye.isVisible ? "Hide Eye Panel" : "Show Eye Panel"
        eyeMenuItem.image = Self.symbol(eye.isVisible ? "eye.slash" : "eye")
        // Only until there is a key: without one no action can run.
        setupMenuItem.isHidden = tour.isRunning || Keychain.apiKey(for: model.config.provider.kind) != nil
        let updates = Updates.shared
        updateMenuItem.title = updates.waiting.map { "Update to Risee \($0)…" } ?? "Check for Updates…"
        updateMenuItem.isHidden = !updates.available
    }

    /// macOS 27 hides most menu images unless the item asks for them (NSMenuItem.preferredImageVisibility,
    /// 1 = visible). Set by name so the app still builds with older SDKs.
    static func alwaysShowImage(_ item: NSMenuItem) {
        guard item.responds(to: Selector(("setPreferredImageVisibility:"))) else { return }
        item.setValue(1, forKey: "preferredImageVisibility")
    }

    private static func symbol(_ name: String) -> NSImage? {
        NSImage(systemSymbolName: name, accessibilityDescription: nil)
    }

    @objc private func openQuickPanel() { quickInput.showAtCursor(autoCopy: false) }
    @objc private func toggleEye() { eye.toggle() }
    @objc private func openHistory() { history.show() }
    @objc private func finishSetup() { welcome.show(.setup) }
    @objc private func openSettings() { settings.show(pane: nil) }

    @objc private func checkForUpdates() { Updates.shared.check() }

    private func observeUse() {
        let on = withObservationTracking {
            let open = quickInput.state.isOpen
            return Speech.shared.playingId != nil || open
        } onChange: { [weak self] in
            DispatchQueue.main.async { self?.observeUse() }
        }
        inUse.send(on)
    }

    // MARK: Appearance

    private func applyAppearance() {
        switch model.config.appearance {
        case .system: NSApp.appearance = nil
        case .light: NSApp.appearance = NSAppearance(named: .aqua)
        case .dark: NSApp.appearance = NSAppearance(named: .darkAqua)
        }
    }

    private func observeAppearance() {
        withObservationTracking {
            _ = model.config.appearance
        } onChange: { [weak self] in
            DispatchQueue.main.async {
                self?.applyAppearance()
                self?.observeAppearance()
            }
        }
    }
}
