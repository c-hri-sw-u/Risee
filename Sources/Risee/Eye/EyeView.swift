import SwiftUI

@MainActor
@Observable
final class EyeState {
    var isLeftSide = true
    var edge: EyeEdge?               // docked to this side of the screen
    var isExpanded = false           // docked, but opened by hovering
    var showsEyeOnly: Bool { edge != nil && !isExpanded }
    @ObservationIgnored var onOpenHistory: () -> Void = {}
    @ObservationIgnored var onOpenSettings: () -> Void = {}
    @ObservationIgnored var onClose: () -> Void = {}
    @ObservationIgnored var onExpand: () -> Void = {}
    @ObservationIgnored var onHeight: (CGFloat) -> Void = { _ in }
}

private struct EyePalette {
    let border, card, cardText, index, blurLayer, actionBg, actionBgSecondary, actionText, hover, pillBg, pillBorder, pillText: Color

    static let light = EyePalette(
        border: Color(r: 156, g: 163, b: 175, a: 0.3), card: Color(hex: 0x1A1A1A), cardText: Color(hex: 0xF0F0F0),
        index: Color(hex: 0x6B7280), blurLayer: Color.white.opacity(0.1), actionBg: Color(hex: 0x262626),
        actionBgSecondary: Color(hex: 0x969696), actionText: Color(hex: 0xE5E7EB), hover: Color(hex: 0x666666),
        pillBg: Color(hex: 0x1A1A1A, alpha: 0xEE / 255), pillBorder: Color(r: 30, g: 30, b: 30, a: 0.2), pillText: .white)

    static let dark = EyePalette(
        border: Color(r: 156, g: 163, b: 175, a: 0.5), card: .white, cardText: .black,
        index: Color(hex: 0x9CA3AF), blurLayer: Color.white.opacity(0.2), actionBg: .white,
        actionBgSecondary: Color(hex: 0xCBCBCB), actionText: Color(hex: 0x1F2937), hover: Color(hex: 0xD1D5DB),
        pillBg: Color(hex: 0xFFFFFF, alpha: 0xEE / 255), pillBorder: Color(r: 200, g: 200, b: 200, a: 0.2),
        pillText: Color(hex: 0x1A1A1A))
}

/// The floating "eye" review panel (port of ReviewPanel.tsx).
struct EyeView: View {
    let state: EyeState
    let dragger: WindowDragger
    @Environment(\.colorScheme) private var scheme
    private var model: AppModel { AppModel.shared }

    @State private var panelHovered = false
    @State private var interactiveHovers = Set<String>()
    @State private var dragging = false
    @State private var handleHover = false
    @State private var eyeHover = false

    private var p: EyePalette { scheme == .dark ? .dark : .light }

    // MARK: Data (same rules as the Electron panel)

    private var uniqueProcesses: [String] {
        Array(Set(model.history.filter { $0.deletedAt == nil }.map(\.processId).filter { !$0.isEmpty })).sorted()
    }

    private var currentProcessId: String? {
        let u = uniqueProcesses
        if let demo = model.history.first(where: \.isDemo) { return demo.processId }
        if let sel = model.config.eyeSelectedProcessId, u.contains(sel) { return sel }
        if u.contains("translate") { return "translate" }
        return u.first
    }

    private var threshold: Int { model.threshold(for: currentProcessId) }

    private var eligible: [HistoryEntry] {
        let t = threshold
        let pid = currentProcessId
        return model.history.filter { e in
            e.deletedAt == nil && !(e.input.isEmpty && e.output.isEmpty) && (e.isDemo || e.input.utf16.count <= t && e.output.utf16.count <= t)
                && (pid == nil || e.processId == pid)
        }
    }

    private var shown: [HistoryEntry] { Array(eligible.prefix(model.config.eyeEntryLimit)) }

    // MARK: View

    var body: some View {
        Group {
            if state.showsEyeOnly {
                EyeIcon(closed: model.config.eyeBlursNative)
                    .frame(width: 24, height: 24)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .trackingHover { if $0 { state.onExpand() } }
            } else {
                panel
            }
        }
        .onChange(of: state.showsEyeOnly) { _, _ in
            // The hovered views are gone, so their "mouse left" events never come.
            panelHovered = false
            interactiveHovers = []
            handleHover = false
            eyeHover = false
        }
    }

    private var panel: some View {
        let collapsed = model.config.eyeToolbarCollapsed
        return VStack(alignment: .leading, spacing: 4) {
            toolbar(collapsed: collapsed)
            if shown.isEmpty {
                Text("No recent short history")
                    .font(.system(size: 12))
                    .foregroundStyle(.gray)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
            } else {
                ForEach(Array(shown.enumerated()), id: \.element.id) { index, item in
                    entry(item, index: index)
                }
            }
        }
        .padding(6)
        .background(
            RoundedRectangle(cornerRadius: 12)
                .strokeBorder(p.border, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
        )
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .frame(width: 200)
        .fixedSize(horizontal: false, vertical: true)
        .background(GeometryReader { geo in
            Color.clear.onAppear { state.onHeight(geo.size.height) }
                .onChange(of: geo.size.height) { _, h in state.onHeight(h) }
        })
        .opacity(state.edge == nil && panelHovered && interactiveHovers.isEmpty && !dragging ? 0 : 1)
        .animation(.easeInOut(duration: 0.6), value: panelHovered && interactiveHovers.isEmpty)
        .trackingHover { panelHovered = $0 }
    }

    private func interactive(_ id: String) -> some ViewModifier {
        InteractiveZone(id: id, hovers: $interactiveHovers)
    }

    // MARK: Toolbar

    @ViewBuilder
    private func toolbar(collapsed: Bool) -> some View {
        HStack(spacing: 4) {
            eyeButton
            if !collapsed {
                pill {
                    PillButton(symbol: "chevron.left", help: "Previous action", hover: p.hover) { cycleProcess(-1) }
                    HStack(spacing: 3) {
                        Text(model.action(id: currentProcessId)?.icon ?? "").fixedSize()
                        Text(processName).lineLimit(1).truncationMode(.tail)
                    }
                    .frame(maxWidth: 100)
                    .help(processName)
                    PillButton(symbol: "chevron.right", help: "Next action", hover: p.hover) { cycleProcess(1) }
                }
            }
            Spacer(minLength: 0)
            if collapsed {
                closeButton
                moveHandle
                collapseButton(collapsed: true)
            }
        }
        .modifier(interactive("row1"))

        if !collapsed {
            HStack(spacing: 4) {
                pill {
                    PillButton(symbol: "minus", help: "Show fewer", hover: p.hover, disabled: model.config.eyeEntryLimit <= 1) {
                        let effective = min(model.config.eyeEntryLimit, eligible.count)
                        model.config.eyeEntryLimit = max(1, effective - 1)
                    }
                    PillLabel(symbol: "eye", text: "\(shown.count)").help("Number of entries shown")
                    PillButton(symbol: "plus", help: "Show more", hover: p.hover, disabled: model.config.eyeEntryLimit >= eligible.count) {
                        if model.config.eyeEntryLimit < eligible.count { model.config.eyeEntryLimit += 1 }
                    }
                }
                pill {
                    PillButton(symbol: "minus", help: "Shorter texts only", hover: p.hover, disabled: threshold <= 10) {
                        if let pid = currentProcessId { model.config.processThresholds[pid] = max(10, threshold - 10) }
                    }
                    PillLabel(symbol: "ruler", text: "≤\(threshold)").help("Show entries up to \(threshold) characters long")
                    PillButton(symbol: "plus", help: "Allow longer texts", hover: p.hover) {
                        if let pid = currentProcessId { model.config.processThresholds[pid] = threshold + 10 }
                    }
                }
                Spacer(minLength: 0)
            }
            .modifier(interactive("row2"))

            HStack(spacing: 4) {
                pill { PillButton(symbol: "clock", help: "History", large: true, hover: p.hover) { state.onOpenHistory() } }
                pill { PillButton(symbol: "gear", help: "Settings", large: true, hover: p.hover) { state.onOpenSettings() } }
                Spacer(minLength: 0)
                closeButton
                moveHandle
                collapseButton(collapsed: false)
            }
            .modifier(interactive("row3"))
        }
    }

    private var processName: String {
        guard let pid = currentProcessId else { return "None" }
        return model.action(id: pid)?.name ?? pid
    }

    private func cycleProcess(_ delta: Int) {
        let u = uniqueProcesses
        guard !u.isEmpty else { return }
        let idx = currentProcessId.flatMap { u.firstIndex(of: $0) } ?? 0
        model.config.eyeSelectedProcessId = u[(idx + delta + u.count) % u.count]
    }

    private func pill<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        HStack(spacing: 2) { content() }
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(p.pillText)
            .background(Capsule().fill(p.pillBg))
            .overlay(Capsule().strokeBorder(p.pillBorder, lineWidth: 1))
            .shadow(color: .black.opacity(0.05), radius: 1, y: 1)
    }

    private var closeButton: some View {
        pill {
            PillButton(symbol: "xmark", help: "Hide the eye panel (reopen it from the menu bar)", large: true,
                       hover: p.hover) { state.onClose() }
        }
    }

    private func collapseButton(collapsed: Bool) -> some View {
        pill {
            PillButton(symbol: collapsed ? "chevron.down" : "chevron.up",
                       help: collapsed ? "Show the toolbar" : "Hide the toolbar", large: true, hover: p.hover) {
                withAnimation(.easeOut(duration: 0.3)) { model.config.eyeToolbarCollapsed = !collapsed }
            }
        }
    }

    /// Closed eyes: text in the user's own language is blurred. Open eyes: everything is readable.
    /// A click switches between the two; dragging moves the panel, like the handle.
    private var eyeButton: some View {
        let blurs = model.config.eyeBlursNative
        let label = blurs ? "Show text in my language" : "Blur text in my language"
        return EyeIcon(closed: blurs)
            .frame(width: 20, height: 20)
            .padding(.trailing, 4)
            .contentShape(Rectangle())
            .help("\(label). Drag to move.")
            .accessibilityElement()
            .accessibilityLabel(label)
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { model.config.eyeBlursNative.toggle() }
            .onHover { inside in
                eyeHover = inside
                if !dragging { (inside ? NSCursor.pointingHand : NSCursor.arrow).set() }
            }
            .gesture(
                DragGesture(minimumDistance: 0, coordinateSpace: .global)
                    .onChanged { _ in
                        if !dragger.isDragging { dragger.begin() }
                        dragger.move()
                        if dragger.hasMoved && !dragging { dragging = true; NSCursor.closedHand.set() }
                    }
                    .onEnded { _ in
                        let moved = dragger.hasMoved
                        dragger.end()
                        dragging = false
                        (eyeHover ? NSCursor.pointingHand : NSCursor.arrow).set()
                        if !moved { model.config.eyeBlursNative.toggle() }
                    }
            )
    }

    /// The obvious place to drag the panel from.
    private var moveHandle: some View {
        pill {
            Image(systemName: "hand.raised")
                .font(.system(size: 11, weight: .medium))
                .frame(width: 24, height: 19)
                .background(Capsule().fill(handleHover || dragging ? p.hover : .clear))
        }
        .contentShape(Capsule())
        .help("Drag to move")
        .accessibilityLabel("Move the panel")
        .onHover { inside in
            handleHover = inside
            if !dragging { (inside ? NSCursor.openHand : NSCursor.arrow).set() }
        }
        .gesture(
            DragGesture(minimumDistance: 0, coordinateSpace: .global)
                .onChanged { _ in
                    if !dragging { dragging = true; dragger.begin(); NSCursor.closedHand.set() }
                    dragger.move()
                }
                .onEnded { _ in
                    dragger.end()
                    dragging = false
                    (handleHover ? NSCursor.openHand : NSCursor.arrow).set()
                }
        )
    }

    // MARK: Entries

    private func entry(_ item: HistoryEntry, index: Int) -> some View {
        let inLang = item.inputLanguageId
        let outLang = item.outputLanguageId
        let left = state.isLeftSide
        return VStack(alignment: left ? .leading : .trailing, spacing: 0) {
            // An entry can have only one half.
            if !item.input.isEmpty {
                half(item.input, language: inLang, zone: "in-\(item.id)", of: item, index: index, hasTrash: true)
            }
            if !item.output.isEmpty {
                half(item.output, language: outLang, zone: "out-\(item.id)", of: item, index: index, hasTrash: item.input.isEmpty)
            }
        }
        .frame(maxWidth: .infinity, alignment: left ? .leading : .trailing)
    }

    private func half(_ text: String, language: String?, zone: String, of item: HistoryEntry, index: Int, hasTrash: Bool) -> some View {
        row(left: state.isLeftSide) {
            EntryCard(text: text, index: index + 1, isSaved: hasTrash && item.savedFromSelection == true,
                      blurred: model.config.eyeBlursNative && language == model.config.nativeLanguage, palette: p,
                      hovers: $interactiveHovers, zone: zone)
            ActionIcon(symbol: "speaker.wave.2", speechId: zone, bg: p.actionBg, fg: p.actionText, hover: p.hover) {
                Speech.shared.toggle(text, languageId: language, id: zone)
            }
            .modifier(interactive("speak-\(zone)"))
            if hasTrash {
                ActionIcon(symbol: "trash", bg: p.actionBgSecondary, fg: p.actionText, hover: p.hover) {
                    if ["in-\(item.id)", "out-\(item.id)"].contains(Speech.shared.playingId) { Speech.shared.stop() }
                    model.trashHistory(id: item.id)
                }
                .modifier(interactive("trash-\(item.id)"))
            }
        }
    }

    @ViewBuilder
    private func row<Content: View>(left: Bool, @ViewBuilder _ content: () -> Content) -> some View {
        HStack(alignment: .top, spacing: 0) {
            if left {
                content()
                Spacer(minLength: 0)
            } else {
                Spacer(minLength: 0)
                content().environment(\.layoutDirection, .rightToLeft)
            }
        }
    }
}

private struct InteractiveZone: ViewModifier {
    let id: String
    @Binding var hovers: Set<String>
    func body(content: Content) -> some View {
        content.trackingHover { inside in
            if inside { hovers.insert(id) } else { hovers.remove(id) }
        }
    }
}

private struct EyeIcon: View {
    let closed: Bool
    var body: some View {
        if let img = NSImage(named: closed ? "eyes_closed" : "eyes_opened")
            ?? Bundle.main.image(forResource: closed ? "eyes_closed" : "eyes_opened") {
            Image(nsImage: img).resizable().interpolation(.high).scaledToFit()
        } else {
            Image(systemName: closed ? "eye.slash" : "eye").resizable().scaledToFit()
        }
    }
}

private struct PillLabel: View {
    let symbol: String
    let text: String
    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: symbol).font(.system(size: 11, weight: .medium))
            Text(text)
        }
        .fixedSize()
    }
}

private struct PillButton: View {
    let symbol: String
    var title: String? = nil
    var help: String = ""
    var large = false            // an icon that is a button by itself, not part of a stepper
    let hover: Color
    var disabled = false
    let action: () -> Void
    @State private var isHover = false

    var body: some View {
        Button(action: action) {
            Group {
                if let title {
                    PillLabel(symbol: symbol, text: title)
                } else if large {
                    Image(systemName: symbol).font(.system(size: 11, weight: .medium)).frame(width: 14, height: 15)
                } else {
                    Image(systemName: symbol).font(.system(size: 9, weight: .bold)).frame(width: 8, height: 15)
                }
            }
                .padding(.horizontal, title == nil ? 5 : 8).padding(.vertical, 2)
                .background(Capsule().fill(isHover && !disabled ? hover : .clear))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .opacity(disabled ? 0.45 : 1)
        .help(help)
        .accessibilityLabel(title ?? help)
        .onHover { isHover = $0 }
    }
}

private struct ActionIcon: View {
    let symbol: String
    var speechId: String? = nil
    let bg: Color
    let fg: Color
    let hover: Color
    let action: () -> Void
    @State private var isHover = false

    var body: some View {
        Button(action: action) {
            Group {
                if let speechId { SpeakSymbol(id: speechId, hovering: isHover) } else { Image(systemName: symbol) }
            }
                .font(.system(size: 10, weight: .medium))
                .foregroundStyle(fg)
                .frame(width: 24, height: 24)
                .background(RoundedRectangle(cornerRadius: 4).fill(isHover ? hover : bg))
                .shadow(color: .black.opacity(0.05), radius: 1, y: 1)
        }
        .buttonStyle(.plain)
        .onHover { isHover = $0 }
    }
}

private struct EntryCard: View {
    let text: String
    let index: Int
    let isSaved: Bool
    let blurred: Bool
    fileprivate let palette: EyePalette
    @Binding var hovers: Set<String>
    let zone: String
    @State private var hovering = false

    var body: some View {
        HStack(alignment: .top, spacing: 4) {
            Text("\(index)")
                .font(.system(size: 8, weight: .medium))
                .foregroundStyle(palette.index)
                .padding(.top, 3)
            if isSaved {
                Image(systemName: "bookmark.fill").font(.system(size: 7))
                    .foregroundStyle(palette.index)
                    .padding(.top, 4)
                    .accessibilityLabel("Saved from selection")
            }
            Text(text)
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(palette.cardText)
                .fixedSize(horizontal: false, vertical: true)
                .blur(radius: blurred && !hovering ? 3 : 0)
                .environment(\.layoutDirection, .leftToRight)
        }
        .environment(\.layoutDirection, .leftToRight)
        .padding(.horizontal, 6).padding(.vertical, 4)
        .background(RoundedRectangle(cornerRadius: 4).fill(palette.card))
        .overlay(RoundedRectangle(cornerRadius: 4).fill(blurred && !hovering ? palette.blurLayer : .clear))
        .clipShape(RoundedRectangle(cornerRadius: 4))
        .shadow(color: .black.opacity(0.05), radius: 1, y: 1)
        .help(text)
        .animation(.easeInOut(duration: 0.2), value: hovering)
        .trackingHover { inside in
            hovering = inside
            guard blurred else { return }
            if inside { hovers.insert(zone) } else { hovers.remove(zone) }
        }
    }
}
