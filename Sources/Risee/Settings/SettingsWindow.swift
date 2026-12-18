import AppKit
import SwiftUI

/// Classic macOS preferences window: toolbar tabs, one SwiftUI Form per pane.
@MainActor
final class SettingsWindowController: NSWindowController, NSWindowDelegate {
    enum Pane: String, CaseIterable {
        case general, shortcuts, actions, languages, apiKeys

        var title: String {
            switch self {
            case .general: return "General"
            case .shortcuts: return "Shortcuts"
            case .actions: return "Actions"
            case .languages: return "Languages"
            case .apiKeys: return "API Keys"
            }
        }

        var symbol: String {
            switch self {
            case .general: return "gear"   // the one macOS puts on "Settings…" in menus
            case .shortcuts: return "keyboard"
            case .actions: return "wand.and.stars"
            case .languages: return "globe"
            case .apiKeys: return "key"
            }
        }
    }

    private let tabs = NSTabViewController()
    var eyeToggle: (Bool) -> Void = { _ in }
    var showWelcome: () -> Void = {}

    init() {
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 560, height: 440),
                              styleMask: [.titled, .closable, .miniaturizable],
                              backing: .buffered, defer: true)
        window.title = "Risee Settings"
        window.toolbarStyle = .preference
        window.isReleasedWhenClosed = false
        super.init(window: window)
        window.delegate = self

        tabs.tabStyle = .toolbar
        for pane in Pane.allCases {
            let item = NSTabViewItem(viewController: hosting(for: pane))
            item.label = pane.title
            item.image = NSImage(systemSymbolName: pane.symbol, accessibilityDescription: pane.title)
            item.identifier = pane.rawValue
            tabs.addTabViewItem(item)
        }
        window.contentViewController = tabs
        window.setContentSize(NSSize(width: 560, height: 440))
    }

    required init?(coder: NSCoder) { fatalError() }

    private func hosting(for pane: Pane) -> NSViewController {
        let vc: NSViewController
        switch pane {
        case .general: vc = NSHostingController(rootView: GeneralPane(eyeToggle: { [weak self] in self?.eyeToggle($0) },
                                                                         showWelcome: { [weak self] in self?.showWelcome() }))
        case .shortcuts: vc = NSHostingController(rootView: ShortcutsPane())
        case .actions: vc = NSHostingController(rootView: ActionsPane())
        case .languages: vc = NSHostingController(rootView: LanguagesPane())
        case .apiKeys: vc = NSHostingController(rootView: APIKeysPane())
        }
        vc.preferredContentSize = NSSize(width: 560, height: 440)
        vc.title = pane.title
        return vc
    }

    func show(pane: String?) {
        if let pane, let index = Pane.allCases.firstIndex(where: { $0.rawValue == pane }) {
            tabs.selectedTabViewItemIndex = index
        }
        NSApp.activate(ignoringOtherApps: true)
        window?.center()
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
    }
}
