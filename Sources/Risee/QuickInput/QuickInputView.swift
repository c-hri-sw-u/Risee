import SwiftUI

struct PathShape: Shape {
    let path: Path
    func path(in rect: CGRect) -> Path { path }
}

struct QuickInputView: View {
    @Bindable var state: QuickInputState
    let dragger: WindowDragger
    @Environment(\.colorScheme) private var scheme

    @State private var pressedCapsule: String?
    @State private var draggingWindow = false

    private var palette: QIPalette { .forScheme(scheme) }

    var body: some View {
        let layout = state.layout
        let p = palette
        let pRing = layout.processRing
        let lRing = layout.languageRing
        let showLanguages = !layout.languages.isEmpty

        let processBoard = RingLayout.span(of: layout.processes.filter { $0.spec.kind.board == .actions })
        let toolBoard = RingLayout.span(of: layout.processes.filter { $0.spec.kind.board == .tools })
        let languageBoard = RingLayout.span(of: layout.languages)

        ZStack(alignment: .topLeading) {
            // Blur what is behind the window, only where a board is.
            BoardBlur(path: state.ring(inset: QI.boardInset).fullPath)
            if let b = languageBoard {
                RingBlur(ring: lRing, start: b.start, length: b.length).transition(.opacity)
            }
            if let b = processBoard { RingBlur(ring: pRing, start: b.start, length: b.length) }
            if let b = toolBoard { RingBlur(ring: pRing, start: b.start, length: b.length) }

            // Board behind the input/output boxes.
            state.ring(inset: QI.boardInset).fullPath
                .fill(p.boardBg)
                .shadow(color: p.boardShadow, radius: 3)
                .allowsHitTesting(false)

            RingMarker(ring: pRing, offset: 0,
                       color: state.showsActiveProcess ? p.markerActive : p.markerInactive,
                       shadow: p.markerShadow)

            if let marker = layout.languageMarker {
                RingMarker(ring: lRing, offset: marker,
                           color: state.showsActiveProcess && state.activeLanguage != nil ? p.markerActive : p.markerInactive,
                           shadow: p.markerShadow)
                    .transition(.opacity)
            }

            // Capsule boards
            if let b = languageBoard {
                RingStrokeView(ring: lRing, start: b.start, length: b.length, lineWidth: QI.capsuleBoardHeight,
                               color: p.boardBg, shadow: p.boardShadow)
                    .transition(.opacity)
            }
            if let b = processBoard {
                RingStrokeView(ring: pRing, start: b.start, length: b.length, lineWidth: QI.capsuleBoardHeight,
                               color: p.boardBg, shadow: p.boardShadow)
            }
            if let b = toolBoard {
                RingStrokeView(ring: pRing, start: b.start, length: b.length, lineWidth: QI.capsuleBoardHeight,
                               color: p.boardBg, shadow: p.boardShadow)
            }

            // Chain lines
            if let b = languageBoard {
                RingStrokeView(ring: lRing, start: b.start, length: b.length, lineWidth: QI.chainWidth, color: p.chain)
                    .transition(.opacity)
            }
            if let b = processBoard {
                RingStrokeView(ring: pRing, start: b.start, length: b.length, lineWidth: QI.chainWidth, color: p.chain)
            }
            if let b = toolBoard {
                RingStrokeView(ring: pRing, start: b.start, length: b.length, lineWidth: QI.chainWidth, color: p.chain)
            }

            if let demo = state.demo, state.result == nil { TourPulse(path: demoTarget(demo, layout)) }

            ForEach(layout.processes) { cap in
                let colors = processColors(cap, p)
                CapsuleView(ring: pRing, start: cap.start, length: cap.length, spec: cap.spec,
                            fill: colors.fill, textColor: colors.text, glow: colors.fill,
                            autoFlip: cap.spec.kind == .instruction || cap.spec.symbol == "arrow.counterclockwise",
                            chain: p.chain, joinsBefore: joined(cap, in: layout.processes, before: true),
                            joinsAfter: joined(cap, in: layout.processes, before: false))
            }

            ForEach(layout.languages) { cap in
                let colors = languageColors(cap, p)
                CapsuleView(ring: lRing, start: cap.start, length: cap.length, spec: cap.spec,
                            fill: colors.fill, textColor: colors.text, glow: colors.fill,
                            autoFlip: cap.spec.kind == .language || cap.spec.symbol == "arrow.counterclockwise",
                            chain: p.chain, joinsBefore: joined(cap, in: layout.languages, before: true),
                            joinsAfter: joined(cap, in: layout.languages, before: false))
                    .transition(.opacity)
            }

            interactionLayer(layout, boards: [(lRing, languageBoard), (pRing, processBoard), (pRing, toolBoard)])

            inputBox(p)
                .offset(x: QI.frameOrigin.x, y: QI.frameOrigin.y)

            if !state.output.isEmpty {
                outputBox(p)
                    .offset(x: QI.frameOrigin.x, y: outputTop)
            }

            if let selection = state.bubble.selection { selectionBubble(selection, p) }
        }
        .frame(width: QI.windowWidth, height: state.windowHeight, alignment: .topLeading)
        .animation(.easeOut(duration: 0.22), value: animationKey(layout))
        .animation(.easeInOut(duration: 0.3), value: showLanguages)
        .onChange(of: animationKey(layout)) { _, _ in state.ensureLanguageSelection() }
    }

    /// The capsule the tour asks for.
    private func demoTarget(_ demo: Demo, _ layout: QuickInputState.Layout) -> Path {
        if state.activeProcessId == nil {
            return layout.processes.first { $0.id == demo.actionId }.map { middle($0, layout.processRing) } ?? Path()
        }
        guard state.activeLanguage == nil else { return Path() }   // on its way
        return layout.languages.first { $0.id == demo.languages[0] }.map { middle($0, layout.languageRing) } ?? Path()
    }

    /// The line a capsule is drawn along, without its round ends.
    private func middle(_ cap: LaidCapsule, _ ring: RingGeometry) -> Path {
        let end = QI.capsuleHeight / 2
        return ring.subpath(from: cap.start + end, length: max(cap.length - 2 * end, 1))
    }

    private var outputTop: CGFloat { QI.frameOrigin.y + state.inputHeight + QI.outputGap }

    private func selectionBubble(_ selection: TextSelection, _ p: QIPalette) -> some View {
        let top = selection.side == .input ? QI.frameOrigin.y : outputTop
        let x = QI.frameOrigin.x + BoxMetrics.leadingPadding
        let first = selection.first.offsetBy(dx: x, dy: top), last = selection.last.offsetBy(dx: x, dy: top)
        let width = SelectionBubbleView.width(state.bubble)
        let place = SelectionBubbleView.place(first: first, last: last, width: width,
                                              keepBelow: selection.side == .output ? outputTop - QI.outputGap : nil,
                                              panelHeight: state.windowHeight)
        let reach = width / 2 - 16   // the pointer stays off the rounded ends
        let pointer = min(max((place.above ? first : last).midX - place.origin.x - width / 2, -reach), reach)
        return SelectionBubbleView(bubble: state.bubble, palette: p, pointsDown: place.above, pointerOffset: pointer)
            .offset(x: place.origin.x, y: place.origin.y)
    }

    /// Whether a capsule has a neighbour on the same board, on the given side.
    private func joined(_ cap: LaidCapsule, in all: [LaidCapsule], before: Bool) -> Bool {
        guard let board = cap.spec.kind.board else { return false }
        return all.contains { $0.spec.kind.board == board && (before ? $0.start < cap.start : $0.start > cap.start) }
    }

    private func animationKey(_ layout: QuickInputState.Layout) -> [CGFloat] {
        layout.processes.map(\.start) + layout.languages.map(\.start)
    }

    // MARK: Colours

    private func processColors(_ cap: LaidCapsule, _ p: QIPalette) -> (fill: Color, text: Color) {
        if cap.spec.kind == .instruction { return (p.instructionBg, p.instructionText) }
        let active = state.activeProcessId == cap.id || (cap.id == QuickInputState.pinId && state.isPinned)
        if active { return (p.capsuleActive, p.textActive) }
        if state.selectedProcessId == cap.id { return (p.capsuleSelected, p.textSelected) }
        if state.hoveredCapsuleId == cap.id { return (p.capsuleHover, p.textSelected) }
        return (p.capsuleDefault, p.textDefault)
    }

    private func languageColors(_ cap: LaidCapsule, _ p: QIPalette) -> (fill: Color, text: Color) {
        if state.showsActiveProcess, state.activeLanguage == cap.id { return (p.capsuleActive, p.textActive) }
        if state.selectedLanguage == cap.id { return (p.capsuleSelected, p.textSelected) }
        if state.hoveredCapsuleId == cap.id { return (p.capsuleHover, p.textSelected) }
        return (p.capsuleDefault, p.textDefault)
    }

    // MARK: Mouse

    private func hit(_ point: CGPoint, _ layout: QuickInputState.Layout) -> LaidCapsule? {
        if let l = layout.languages.first(where: { $0.hitPath(on: layout.languageRing).contains(point) }) { return l }
        return layout.processes.first { $0.spec.kind != .instruction && $0.hitPath(on: layout.processRing).contains(point) }
    }

    private func interactionLayer(_ layout: QuickInputState.Layout,
                                  boards: [(RingGeometry, (start: CGFloat, length: CGFloat)?)]) -> some View {
        var union = Path()
        for case let (ring, board?) in boards {
            union.addPath(ring.subpath(from: board.start, length: board.length)
                .strokedPath(StrokeStyle(lineWidth: QI.capsuleBoardHeight, lineCap: .round)))
        }
        for c in layout.processes where c.spec.kind != .instruction { union.addPath(c.hitPath(on: layout.processRing)) }
        for c in layout.languages { union.addPath(c.hitPath(on: layout.languageRing)) }

        var painted = union
        for c in layout.processes where c.spec.kind == .instruction { painted.addPath(c.hitPath(on: layout.processRing)) }

        // macOS sends clicks on transparent parts of the window to whatever is behind it, and it does
        // not count what a Canvas draws. This barely visible fill makes the capsules clickable;
        // without it a click on one lands in the app behind and the panel closes.
        return PathShape(path: painted)
            .fill(Color.gray.opacity(0.02))
            .frame(width: QI.windowWidth, height: state.windowHeight)
            .contentShape(PathShape(path: union))
            .onContinuousHover { phase in
                switch phase {
                case .active(let pt):
                    let id = hit(pt, layout)?.id
                    guard state.hoveredCapsuleId != id else { return }
                    state.hoveredCapsuleId = id
                    if let id {
                        (id == QuickInputState.dragId ? NSCursor.openHand : NSCursor.pointingHand).set()
                    } else {
                        NSCursor.arrow.set()
                    }
                case .ended:
                    if state.hoveredCapsuleId != nil { NSCursor.arrow.set() }
                    state.hoveredCapsuleId = nil
                }
            }
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        if pressedCapsule == nil {
                            pressedCapsule = hit(value.startLocation, layout)?.id ?? ""
                            if pressedCapsule == QuickInputState.dragId {
                                draggingWindow = true
                                NSCursor.closedHand.set()
                                dragger.begin()
                            }
                        }
                        if draggingWindow { dragger.move() }
                    }
                    .onEnded { value in
                        defer { pressedCapsule = nil; draggingWindow = false }
                        if draggingWindow { dragger.end(); return }
                        let moved = hypot(value.translation.width, value.translation.height)
                        if let id = pressedCapsule, !id.isEmpty, moved < 6 {
                            state.clickCapsule(id)
                        }
                    }
            )
    }

    // MARK: Boxes

    private func inputBox(_ p: QIPalette) -> some View {
        TextBox(text: $state.value, height: $state.inputHeight, palette: p,
                placeholder: state.value.isEmpty ? state.placeholder : nil,
                focusToken: state.focusToken, selectAllOnFocus: state.selectAllOnFocus,
                copied: state.inputCopied, speechId: "quick-input",
                onKey: handleKey,
                onSpeak: { state.speakInput() },
                onCopy: { state.copy(state.value, input: true) },
                onBlur: nil, side: .input, bubble: state.bubble, isEditable: state.demo == nil)
    }

    private func outputBox(_ p: QIPalette) -> some View {
        TextBox(text: $state.output, height: $state.outputHeight, palette: p,
                placeholder: nil, focusToken: 0, selectAllOnFocus: false,
                copied: state.outputCopied, speechId: "quick-output",
                onKey: { event in
                    guard event.keyCode == 53, state.bubble.selection != nil else { return false }
                    state.handle(.escape)
                    return true
                },
                onSpeak: { state.speakOutput() },
                onCopy: { state.copy(state.output, input: false) },
                onBlur: { state.commitOutputEdit() }, side: .output, bubble: state.bubble, isEditable: state.demo == nil)
    }

    private func handleKey(_ event: NSEvent) -> Bool {
        let flags = event.modifierFlags.intersection(.deviceIndependentFlagsMask)
        switch event.keyCode {
        case 36, 76: // Return, keypad Enter
            if flags.contains(.shift) { return false }
            state.handle(.enter); return true
        case 53: state.handle(.escape); return true
        case 123 where flags.contains(.option): state.handle(.optionLeft); return true
        case 124 where flags.contains(.option): state.handle(.optionRight); return true
        case 125 where flags.contains(.option): state.handle(.optionDown); return true
        case 126 where flags.contains(.option): state.handle(.optionUp); return true
        default: return false
        }
    }
}

/// The rounded input / output field with speak + copy buttons.
private struct TextBox: View {
    @Binding var text: String
    @Binding var height: CGFloat
    let palette: QIPalette
    let placeholder: String?
    let focusToken: Int
    let selectAllOnFocus: Bool
    let copied: Bool
    let speechId: String
    let onKey: ((NSEvent) -> Bool)?
    let onSpeak: () -> Void
    let onCopy: () -> Void
    let onBlur: (() -> Void)?
    let side: TextSide
    let bubble: SelectionBubble
    let isEditable: Bool
    @State private var hidden = HiddenText()

    var body: some View {
        let tall = BoxMetrics.isTall(height)
        let radius = min(24, height / 2)
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: radius, style: .continuous)
                .fill(palette.inputBg)
                .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(palette.inputBorder, lineWidth: 1))
                .shadow(color: palette.inputShadow, radius: 5)

            GrowingTextView(text: $text, height: $height, hidden: $hidden, textColor: NSColor(palette.inputText),
                            focusToken: focusToken, selectAllOnFocus: selectAllOnFocus,
                            placeholder: placeholder ?? "", placeholderColor: NSColor(palette.placeholder),
                            onKey: onKey, onBlur: onBlur,
                            isEditable: isEditable, side: side, highlights: bubble.highlights(in: side),
                            known: bubble.owner?.known(in: side).map(\.range) ?? [], dropsSelection: bubble.isStale(side),
                            onSelect: { bubble.select($0) },
                            onScrollSelection: { if bubble.selection != nil { bubble.select($0) } })
                .mask(ScrollFade(hidden: hidden))
                .padding(.leading, BoxMetrics.leadingPadding)
                .padding(.trailing, BoxMetrics.trailingPadding(tall: tall))
                .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))

            let layout = tall ? AnyLayout(VStackLayout(spacing: 0)) : AnyLayout(HStackLayout(spacing: 0))
            layout {
                BoxButton(symbol: "speaker.wave.2", speechId: speechId, palette: palette,
                          disabled: text.isEmpty && Speech.shared.playingId != speechId, action: onSpeak)
                BoxButton(symbol: copied ? "checkmark" : "doc.on.doc", palette: palette, disabled: text.isEmpty, action: onCopy)
            }
            .padding(.top, (QI.minBoxHeight - 24) / 2)   // centred on the first line
            .padding(.trailing, 10)
            .frame(maxWidth: .infinity, alignment: .topTrailing)
        }
        .frame(width: QI.frameWidth, height: height)
    }
}

private struct BoxButton: View {
    let symbol: String
    var speechId: String? = nil
    let palette: QIPalette
    let disabled: Bool
    let action: () -> Void
    @State private var hover = false

    var body: some View {
        Button(action: action) {
            Group {
                if let speechId { SpeakSymbol(id: speechId, hovering: hover) } else { Image(systemName: symbol) }
            }
                .font(.system(size: 13, weight: .medium))
                .frame(width: 24, height: 24)
                .foregroundStyle(hover ? palette.buttonTextHover : palette.buttonText)
                .background(RoundedRectangle(cornerRadius: 6).fill(hover ? palette.buttonBgHover : .clear))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .opacity(disabled ? 0.4 : 1)
        .onHover { hover = $0 }
    }
}
