import SwiftUI

struct SearchItem: Identifiable, Hashable {
    let id: String
    let title: String
    var detail: String?
    var badge: String?
}

/// A search field over a list, shown in a popover. Return picks the first match.
struct SearchList: View {
    let prompt: String
    let items: [SearchItem]
    let selected: String?
    /// Offers to use the typed text itself, for something that is not in the list.
    var allowsCustom = false
    let onPick: (String) -> Void
    @State private var query = ""
    @FocusState private var focused: Bool

    private var typed: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var matches: [SearchItem] {
        typed.isEmpty ? items : items.filter {
            $0.title.localizedCaseInsensitiveContains(typed) || ($0.detail ?? "").localizedCaseInsensitiveContains(typed)
                || $0.id.localizedCaseInsensitiveContains(typed)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            TextField(prompt, text: $query)
                .textFieldStyle(.roundedBorder)
                .focused($focused)
                .onSubmit {
                    if let first = matches.first { onPick(first.id) } else if allowsCustom, !typed.isEmpty { onPick(typed) }
                }
                .padding(8)
            Divider()
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 0) {
                        ForEach(matches) { item in SearchRow(item: item, selected: item.id == selected) { onPick(item.id) } }
                        if allowsCustom, !typed.isEmpty, !items.contains(where: { $0.id == typed }) {
                            SearchRow(item: SearchItem(id: typed, title: "Use “\(typed)”"), selected: false) { onPick(typed) }
                        }
                        if matches.isEmpty, !allowsCustom {
                            Text("No matches").foregroundStyle(.secondary).padding(8)
                        }
                    }
                    .padding(4)
                }
                .onAppear { if let selected { proxy.scrollTo(selected, anchor: .center) } }
            }
        }
        .frame(width: 320, height: 280)
        .onAppear { focused = true }
    }
}

private struct SearchRow: View {
    let item: SearchItem
    let selected: Bool
    let action: () -> Void
    @State private var hover = false

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Image(systemName: "checkmark").font(.system(size: 10, weight: .semibold)).opacity(selected ? 1 : 0)
                VStack(alignment: .leading, spacing: 0) {
                    Text(item.title).lineLimit(1).truncationMode(.middle)
                    if let detail = item.detail, detail != item.title {
                        Text(detail).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
                Spacer(minLength: 4)
                if let badge = item.badge { Text(badge).font(.caption).foregroundStyle(.secondary) }
            }
            .padding(.horizontal, 6).padding(.vertical, 4)
            .background(RoundedRectangle(cornerRadius: 5).fill(hover ? Color.primary.opacity(0.1) : .clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { hover = $0 }
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
