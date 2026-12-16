import AppKit
import ApplicationServices

/// Copies the current selection in the frontmost app by posting ⌘C, then reads the pasteboard.
enum SelectionGrabber {
    static var isTrusted: Bool { AXIsProcessTrusted() }

    static func requestTrust() {
        let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
        _ = AXIsProcessTrustedWithOptions([key: true] as CFDictionary)
    }

    static func openAccessibilitySettings() {
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
            NSWorkspace.shared.open(url)
        }
    }

    /// Returns newly selected text, or nil if nothing new was copied.
    static func copySelection() async -> String? {
        guard isTrusted else { return nil }
        let pb = NSPasteboard.general
        let before = pb.changeCount

        let source = CGEventSource(stateID: .combinedSessionState)
        let cKey: CGKeyCode = 8 // kVK_ANSI_C
        let down = CGEvent(keyboardEventSource: source, virtualKey: cKey, keyDown: true)
        let up = CGEvent(keyboardEventSource: source, virtualKey: cKey, keyDown: false)
        down?.flags = .maskCommand
        up?.flags = .maskCommand
        down?.post(tap: .cghidEventTap)
        up?.post(tap: .cghidEventTap)

        for _ in 0..<30 {
            try? await Task.sleep(nanoseconds: 20_000_000)
            if pb.changeCount != before {
                return pb.string(forType: .string)
            }
        }
        return nil
    }
}
