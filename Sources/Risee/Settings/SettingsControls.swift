import AppKit
import SwiftUI

extension View {
    /// The box macOS draws around lists and text areas in settings.
    func fieldBox() -> some View {
        background(Color(nsColor: .textBackgroundColor))
            .clipShape(RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Color(nsColor: .separatorColor)))
    }
}

/// The + / − bar attached to the bottom of a list. "+" is a button, or a menu if menu content is given.
struct ListButtonBar<MenuContent: View>: View {
    let canRemove: Bool
    let addHelp: String
    let removeHelp: String
    var add: (() -> Void)?
    let remove: () -> Void
    let menu: MenuContent

    init(canRemove: Bool, addHelp: String, removeHelp: String, remove: @escaping () -> Void,
         @ViewBuilder menu: () -> MenuContent) {
        self.canRemove = canRemove
        self.addHelp = addHelp
        self.removeHelp = removeHelp
        self.remove = remove
        self.menu = menu()
    }

    var body: some View {
        HStack(spacing: 0) {
            Group {
                if let add {
                    Button(action: add) { icon("plus") }
                } else {
                    Menu { menu } label: { Image(systemName: "plus") }
                        .menuStyle(.borderlessButton).menuIndicator(.hidden).frame(width: 28, height: 24)
                }
            }
            .help(addHelp).accessibilityLabel(addHelp)
            Divider().frame(height: 14)
            Button(action: remove) { icon("minus") }
                .disabled(!canRemove)
                .help(removeHelp).accessibilityLabel(removeHelp)
            Spacer()
        }
        .buttonStyle(.borderless)
        .padding(.horizontal, 4)
    }

    private func icon(_ name: String) -> some View {
        Image(systemName: name).frame(width: 28, height: 24).contentShape(Rectangle())
    }
}

extension ListButtonBar where MenuContent == EmptyView {
    init(canRemove: Bool, addHelp: String, removeHelp: String, add: @escaping () -> Void, remove: @escaping () -> Void) {
        self.init(canRemove: canRemove, addHelp: addHelp, removeHelp: removeHelp, remove: remove) { EmptyView() }
        self.add = add
    }
}

/// Holds one emoji. Clicking it opens the system emoji picker, which types into the focused field.
struct EmojiField: NSViewRepresentable {
    @Binding var text: String

    final class Field: NSTextField {
        override func mouseDown(with event: NSEvent) {
            window?.makeFirstResponder(self)
            currentEditor()?.selectAll(nil)
            NSApp.orderFrontCharacterPalette(self)
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeNSView(context: Context) -> Field {
        let f = Field(string: text)
        f.alignment = .center
        f.font = .systemFont(ofSize: 16)
        f.bezelStyle = .roundedBezel
        f.delegate = context.coordinator
        f.setAccessibilityLabel("Icon")
        return f
    }

    func updateNSView(_ f: Field, context: Context) {
        context.coordinator.parent = self
        if f.stringValue != text { f.stringValue = text }
    }

    final class Coordinator: NSObject, NSTextFieldDelegate {
        var parent: EmojiField
        init(_ parent: EmojiField) { self.parent = parent }

        func controlTextDidChange(_ note: Notification) {
            guard let f = note.object as? NSTextField else { return }
            if (f.currentEditor() as? NSTextView)?.hasMarkedText() == true { return }
            let last = f.stringValue.last.map(String.init) ?? ""   // keep only the newest character
            if f.stringValue != last { f.stringValue = last }
            parent.text = last
        }
    }
}
