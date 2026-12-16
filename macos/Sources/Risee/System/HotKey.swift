import Carbon.HIToolbox
import AppKit

/// Global hotkey via Carbon's RegisterEventHotKey (no Accessibility permission needed).
final class HotKey {
    private var ref: EventHotKeyRef?
    private var handler: EventHandlerRef?
    private let action: () -> Void
    private static var registry: [UInt32: HotKey] = [:]
    private static var nextId: UInt32 = 1
    private let id: UInt32

    /// keyCode: virtual key code (e.g. kVK_Space). modifiers: Carbon flags (shiftKey | optionKey ...).
    init?(keyCode: Int, modifiers: Int, action: @escaping () -> Void) {
        self.action = action
        self.id = HotKey.nextId
        HotKey.nextId += 1

        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let status = InstallEventHandler(GetApplicationEventTarget(), { _, event, _ -> OSStatus in
            var hkID = EventHotKeyID()
            GetEventParameter(event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID),
                              nil, MemoryLayout<EventHotKeyID>.size, nil, &hkID)
            if let hk = HotKey.registry[hkID.id] {
                DispatchQueue.main.async { hk.action() }
            }
            return noErr
        }, 1, &spec, nil, &handler)
        guard status == noErr else { return nil }

        let hkID = EventHotKeyID(signature: OSType(0x5253_4545), id: id) // 'RSEE'
        let reg = RegisterEventHotKey(UInt32(keyCode), UInt32(modifiers), hkID,
                                      GetApplicationEventTarget(), 0, &ref)
        guard reg == noErr else { return nil }
        HotKey.registry[id] = self
    }

    deinit {
        if let ref { UnregisterEventHotKey(ref) }
        if let handler { RemoveEventHandler(handler) }
        HotKey.registry[id] = nil
    }
}
