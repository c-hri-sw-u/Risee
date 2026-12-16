import AppKit
import Carbon.HIToolbox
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
        return c
    }()
    private lazy var history = HistoryWindowController()
    private lazy var eye = EyeController(openHistory: { [weak self] in self?.history.show() },
                                         openSettings: { [weak self] in self?.settings.show(pane: nil) })

    private var eyeMenuItem: NSMenuItem!

    func applicationDidFinishLaunching(_ notification: Notification) {
        quickInput.openSettings = { [weak self] pane in self?.settings.show(pane: pane) }
        setupStatusItem()
        applyAppearance()
        observeAppearance()

        hotKey = HotKey(keyCode: kVK_Space, modifiers: shiftKey | optionKey) { [weak self] in
            guard let self else { return }
            self.quickInput.toggleAtCursor(autoCopy: self.model.config.autoCopySelection)
        }

        if model.config.eyeVisible { eye.show() }

        // First run: no key yet → open the API Keys pane so the app is usable right away.
        if Keychain.apiKey(for: model.config.provider.kind) == nil {
            settings.show(pane: "apiKeys")
        }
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

        let quick = NSMenuItem(title: "Open Quick Panel", action: #selector(openQuickPanel), keyEquivalent: " ")
        quick.keyEquivalentModifierMask = [.shift, .option]
        menu.addItem(quick)

        eyeMenuItem = NSMenuItem(title: "Hide Eye Panel", action: #selector(toggleEye), keyEquivalent: "")
        menu.addItem(eyeMenuItem)

        menu.addItem(.separator())
        menu.addItem(NSMenuItem(title: "History…", action: #selector(openHistory), keyEquivalent: "y"))
        menu.addItem(NSMenuItem(title: "Settings…", action: #selector(openSettings), keyEquivalent: ","))
        menu.addItem(.separator())
        menu.addItem(NSMenuItem(title: "Quit Risee", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))

        for item in menu.items where item.action != #selector(NSApplication.terminate(_:)) { item.target = self }
        statusItem.menu = menu
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        eyeMenuItem.title = eye.isVisible ? "Hide Eye Panel" : "Show Eye Panel"
    }

    @objc private func openQuickPanel() { quickInput.showAtCursor(autoCopy: false) }
    @objc private func toggleEye() { eye.toggle() }
    @objc private func openHistory() { history.show() }
    @objc private func openSettings() { settings.show(pane: nil) }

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
