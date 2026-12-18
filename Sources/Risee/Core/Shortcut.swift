import AppKit
import Carbon.HIToolbox

/// A key plus modifiers, such as ⇧⌥Space, that opens the quick panel from any app.
struct Shortcut: Codable, Equatable {
    /// Virtual key code (kVK_…).
    var keyCode: Int
    /// NSEvent.ModifierFlags raw value, only ⌃ ⌥ ⇧ ⌘.
    var modifiers: UInt
    /// The key's name as shown, such as "Space" or "K".
    var key: String

    static let quickPanelDefault = Shortcut(keyCode: kVK_Space, modifiers: NSEvent.ModifierFlags([.shift, .option]).rawValue, key: "Space")

    private static let allowed: NSEvent.ModifierFlags = [.control, .option, .shift, .command]

    var flags: NSEvent.ModifierFlags { NSEvent.ModifierFlags(rawValue: modifiers).intersection(Self.allowed) }

    /// For RegisterEventHotKey.
    var carbonModifiers: Int {
        var m = 0
        if flags.contains(.control) { m |= controlKey }
        if flags.contains(.option) { m |= optionKey }
        if flags.contains(.shift) { m |= shiftKey }
        if flags.contains(.command) { m |= cmdKey }
        return m
    }

    /// ⌃⌥⇧⌘ in the order macOS shows them, then the key: "⇧⌥Space".
    var display: String {
        var s = ""
        if flags.contains(.control) { s += "⌃" }
        if flags.contains(.option) { s += "⌥" }
        if flags.contains(.shift) { s += "⇧" }
        if flags.contains(.command) { s += "⌘" }
        return s + key
    }

    /// What a menu item needs to show the same shortcut.
    var keyEquivalent: String {
        if let special = Self.special[keyCode] { return special.equivalent }
        return key.lowercased()
    }

    /// The shortcut typed in this key press. Nil without ⌃, ⌥ or ⌘: a plain key or ⇧ + key would
    /// take the key away from typing everywhere.
    init?(event: NSEvent) {
        let flags = event.modifierFlags.intersection(Self.allowed)
        guard !flags.isDisjoint(with: [.control, .option, .command]) else { return nil }
        let code = Int(event.keyCode)
        let name = Self.special[code]?.name
            ?? (event.charactersIgnoringModifiers ?? "").uppercased().trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty, !Self.modifierKeys.contains(code) else { return nil }
        self.init(keyCode: code, modifiers: flags.rawValue, key: name)
    }

    init(keyCode: Int, modifiers: UInt, key: String) {
        self.keyCode = keyCode
        self.modifiers = modifiers
        self.key = key
    }

    private static let modifierKeys: Set<Int> = [kVK_Shift, kVK_RightShift, kVK_Option, kVK_RightOption,
                                                 kVK_Control, kVK_RightControl, kVK_Command, kVK_RightCommand,
                                                 kVK_CapsLock, kVK_Function]

    private static func function(_ n: Int) -> String { String(UnicodeScalar(NSF1FunctionKey + n - 1)!) }

    /// Keys that type no visible character.
    private static let special: [Int: (name: String, equivalent: String)] = {
        var map: [Int: (name: String, equivalent: String)] = [
            kVK_Space: ("Space", " "),
            kVK_Return: ("↩", "\r"),
            kVK_Tab: ("⇥", "\t"),
            kVK_Delete: ("⌫", "\u{8}"),
            kVK_ForwardDelete: ("⌦", "\u{7f}"),
            kVK_Escape: ("Esc", "\u{1b}"),
            kVK_LeftArrow: ("←", String(UnicodeScalar(NSLeftArrowFunctionKey)!)),
            kVK_RightArrow: ("→", String(UnicodeScalar(NSRightArrowFunctionKey)!)),
            kVK_UpArrow: ("↑", String(UnicodeScalar(NSUpArrowFunctionKey)!)),
            kVK_DownArrow: ("↓", String(UnicodeScalar(NSDownArrowFunctionKey)!)),
        ]
        let fKeys = [kVK_F1, kVK_F2, kVK_F3, kVK_F4, kVK_F5, kVK_F6, kVK_F7, kVK_F8, kVK_F9, kVK_F10, kVK_F11, kVK_F12]
        for (i, code) in fKeys.enumerated() { map[code] = ("F\(i + 1)", function(i + 1)) }
        return map
    }()
}
