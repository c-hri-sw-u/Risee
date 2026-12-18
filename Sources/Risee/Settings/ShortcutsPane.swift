import AppKit
import Carbon.HIToolbox
import SwiftUI

// MARK: - Shortcuts

struct ShortcutsPane: View {
    private var model: AppModel { .shared }

    var body: some View {
        @Bindable var model = model
        Form {
            Section {
                LabeledContent("Open the quick panel") {
                    ShortcutRecorder(shortcut: $model.config.quickShortcut, defaultValue: .quickPanelDefault)
                }
            } header: {
                Text("Anywhere on your Mac")
            } footer: {
                if model.hotKeyFailed {
                    Label("macOS or another app already uses \(model.config.quickShortcut.display). Pick another shortcut.",
                          systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(.orange)
                } else {
                    Text("Click the shortcut and type a new one if it clashes with another app. It needs ⌃, ⌥ or ⌘.")
                        .foregroundStyle(.secondary)
                }
            }

            Section {
                KeyRow(keys: ["⌥", "←"], or: ["⌥", "→"], meaning: "Choose an action. Once an action is open, choose a language.")
                KeyRow(keys: ["⌥", "↑"], or: ["⌥", "↓"], meaning: "Show the previous or next page of the ring.")
                KeyRow(keys: ["↩"], meaning: "Open the chosen action. On a language, run it.")
                KeyRow(keys: ["⇧", "↩"], meaning: "Start a new line in the text.")
                KeyRow(keys: ["esc"], meaning: "Go back a step. On the first ring, close the panel.")
            } header: {
                Text("In the quick panel")
            } footer: {
                Text("Your hands can stay on the keyboard: ⌥ → to an action, ↩, ⌥ → to a language, ↩.")
                    .foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
    }
}

/// Keys drawn as keycaps, with what they do.
private struct KeyRow: View {
    let keys: [String]
    var or: [String] = []
    let meaning: String

    var body: some View {
        // A Form puts a row's label on the left and its content on the right; the text is kept
        // next to the keys instead.
        LabeledContent {
            Text(meaning).frame(maxWidth: .infinity, alignment: .leading)
        } label: {
            HStack(spacing: 4) {
                caps(keys)
                if !or.isEmpty {
                    Text("/").foregroundStyle(.secondary)
                    caps(or)
                }
            }
            .frame(width: 130, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }

    private func caps(_ keys: [String]) -> some View {
        HStack(spacing: 3) {
            ForEach(keys, id: \.self) { key in
                Text(key)
                    .font(.system(size: 12, weight: .medium))
                    .frame(minWidth: 22, minHeight: 20)
                    .padding(.horizontal, key.count > 1 ? 4 : 0)
                    .background(RoundedRectangle(cornerRadius: 5).fill(Color(nsColor: .controlBackgroundColor)))
                    .overlay(RoundedRectangle(cornerRadius: 5).strokeBorder(Color(nsColor: .separatorColor)))
            }
        }
    }
}

/// Shows a shortcut. Click it and type keys to change it; Esc cancels.
struct ShortcutRecorder: View {
    @Binding var shortcut: Shortcut
    let defaultValue: Shortcut
    @State private var recording = false
    @State private var monitor: Any?

    var body: some View {
        HStack(spacing: 6) {
            Button { recording ? stop() : start() } label: {
                Text(recording ? "Type a shortcut…" : shortcut.display)
                    .frame(minWidth: 110)
            }
            .help(recording ? "Press Esc to cancel" : "Click to change")
            if !recording, shortcut != defaultValue {
                Button { shortcut = defaultValue } label: { Image(systemName: "arrow.uturn.backward") }
                    .buttonStyle(.borderless)
                    .help("Use \(defaultValue.display) again")
                    .accessibilityLabel("Use \(defaultValue.display) again")
            }
        }
        .onDisappear { stop() }
    }

    private func start() {
        recording = true
        // Let go of the current shortcut, so that typing it again can be recorded.
        AppModel.shared.hotKeyPaused = true
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
            let plain = event.modifierFlags.intersection([.control, .option, .shift, .command]).isEmpty
            if plain, event.keyCode == UInt16(kVK_Escape) {
                stop()
            } else if let typed = Shortcut(event: event) {
                shortcut = typed
                stop()
            } else {
                NSSound.beep()
            }
            return nil
        }
    }

    private func stop() {
        if let monitor { NSEvent.removeMonitor(monitor) }
        monitor = nil
        recording = false
        AppModel.shared.hotKeyPaused = false
    }
}
