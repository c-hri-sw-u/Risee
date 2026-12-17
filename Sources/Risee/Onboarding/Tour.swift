import AppKit
import Observation
import SwiftUI

/// Walks a new user through the real quick panel with texts written in advance: pick an action, pick a
/// language, highlight what matches, keep it, and where to find it again.
@MainActor
@Observable
final class Tour {
    enum Step: Int, CaseIterable { case action, language, select, highlight, save, eye, history }

    private(set) var step: Step?
    var isRunning: Bool { step != nil }
    /// Where the callout's arrow is.
    fileprivate(set) var arrow = CoachPlacement(origin: .zero, edge: .trailing, offset: 0)

    @ObservationIgnored private let quick: QuickInputController
    @ObservationIgnored private let eye: EyeController
    @ObservationIgnored private let menuIcon: () -> NSRect?
    @ObservationIgnored private let onEnd: () -> Void
    @ObservationIgnored private var coach: FloatingPanel?
    @ObservationIgnored private var eyeWasWanted = true
    @ObservationIgnored private var moving: Task<Void, Never>?

    init(quick: QuickInputController, eye: EyeController, menuIcon: @escaping () -> NSRect?, onEnd: @escaping () -> Void) {
        self.quick = quick
        self.eye = eye
        self.menuIcon = menuIcon
        self.onEnd = onEnd
    }

    private var model: AppModel { .shared }
    private var state: QuickInputState { quick.state }

    func start() {
        guard !isRunning else { return }
        eyeWasWanted = model.config.eyeVisible
        quick.onDemoClosed = { [weak self] in self?.end() }
        quick.show(Demo(native: model.config.nativeLanguage, targets: model.config.targetLanguages, actions: model.actions))
        step = .action
        watch()
        showCoach()
    }

    func end() {
        guard isRunning else { return }
        step = nil
        moving?.cancel()
        moving = nil
        coach?.orderOut(nil)
        state.endDemo()
        quick.hide()
        model.history.removeAll(where: \.isDemo)
        eye.staysOpen = false
        if !eyeWasWanted { eye.hide() }
        onEnd()
    }

    /// The step the panel is at. After something is saved the tour leaves the panel and goes on by itself.
    static func step(in state: QuickInputState) -> Step {
        if state.result == nil { return state.activeProcessId == nil ? .action : .language }
        guard state.bubble.selection != nil else { return .select }
        if state.bubble.savedId != nil { return .eye }
        if case .found = state.bubble.match { return .save }
        return .highlight
    }

    private func watch() {
        guard isRunning else { return }
        withObservationTracking {
            _ = Self.step(in: state)
            _ = state.windowHeight
            _ = state.bubble.selection
        } onChange: { [weak self] in
            DispatchQueue.main.async {
                self?.panelChanged()
                self?.watch()
            }
        }
    }

    private func panelChanged() {
        guard let step, step.rawValue < Step.eye.rawValue, moving == nil else { return }
        let now = Self.step(in: state)
        if now == .eye {
            // Long enough to see the bookmark fill.
            moving = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 900_000_000)
                guard let self, !Task.isCancelled else { return }
                self.moving = nil
                self.showEye()
            }
            return
        }
        if now != step { self.step = now }
        DispatchQueue.main.async { [weak self] in self?.placeCoach() }   // the panel grows first
    }

    private func showEye() {
        quick.hide()
        eye.show()
        eye.staysOpen = true
        step = .eye
        // Once the panel has laid out the new entry
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in self?.placeCoach() }
        placeCoach()
    }

    /// Does the step for the user and goes on.
    func next() {
        guard let step, moving == nil, let demo = state.demo else { return }
        switch step {
        case .action: state.clickCapsule(demo.actionId)
        case .language:
            if state.activeLanguage == nil { state.clickCapsule(demo.languages[0]) }
        case .select:
            if let range = suggestion?.range { quick.selectInOutput(range) }
        case .highlight: state.bubble.toggleMatch()
        case .save: Task { await state.bubble.toggleSaved() }
        case .eye:
            self.step = .history
            placeCoach()
        case .history: end()
        }
    }

    private var suggestion: (range: NSRange, text: String)? {
        guard let demo = state.demo, let text = demo.output(in: state.result?.language ?? demo.languages[0]) else { return nil }
        return (text.suggestion, (text.text as NSString).substring(with: text.suggestion))
    }

    // MARK: What the callout says

    var title: String {
        switch step {
        case .action: return "Pick an action"
        case .language: return "Then a language"
        case .select: return "Select any words"
        case .highlight: return "See what matches"
        case .save: return "Keep the pair"
        case .eye: return "It stays beside you"
        case .history: return "Find everything in History"
        case nil: return ""
        }
    }

    var message: String {
        switch step {
        case .action:
            let name = state.demo.flatMap { d in d.actions.first { $0.id == d.actionId }?.name } ?? "Translate"
            return "This panel opens at your cursor with the text you selected. Click \(name)."
        case .language:
            return "Click \(Language.label(for: state.demo?.languages.first ?? "")). Picking a language runs the action."
        case .select:
            return "Drag over “\(suggestion?.text ?? "")” in the result, or over any other words."
        case .highlight:
            return "Click the magnifying glass. The words that match light up in the other text."
        case .save:
            return "Click the bookmark to save both parts to History. The speaker reads your selection aloud."
        case .eye:
            return model.config.eyeBlursNative
                ? "The eye panel shows your latest short results. Your own language is blurred, so you recall it first. Point at it to check."
                : "The eye panel shows your latest short results, with both languages side by side."
        case .history:
            return "Click the Risee icon in the menu bar, then History. The clock in the eye panel opens it too. The sample goes away when the tour ends."
        case nil: return ""
        }
    }

    var nextTitle: String {
        switch step {
        case .eye: return "Next"
        case .history: return "Done"
        default: return "Show Me"
        }
    }

    // MARK: The callout's window

    private func showCoach() {
        let panel = coach ?? {
            let panel = FloatingPanel(size: CoachView.size)
            panel.allowsKey = false   // the quick panel keeps the keyboard
            panel.level = NSWindow.Level(rawValue: NSWindow.Level.floating.rawValue + 1)
            let host = FirstMouseHostingView(rootView: CoachView(tour: self))
            host.sizingOptions = []
            panel.contentView = host
            coach = panel
            return panel
        }()
        placeCoach()
        panel.orderFrontRegardless()
    }

    private func placeCoach() {
        guard let coach, let step else { return }
        let target: NSRect
        var besides = true
        switch step {
        case .eye:
            guard let frame = eye.frame else { return }
            target = NSRect(x: frame.minX, y: frame.maxY - 120, width: frame.width, height: 1)
        case .history:
            if let icon = menuIcon(), icon.width > 0, NSScreen.screens.contains(where: { $0.frame.intersects(icon) }) {
                target = icon
                besides = false
            } else if let frame = eye.frame {
                target = NSRect(x: frame.minX, y: frame.maxY - 80, width: frame.width, height: 1)
            } else { return }
        default:
            guard let frame = quick.frame else { return }
            target = NSRect(x: frame.minX + 8, y: frame.maxY - pointY(step), width: frame.width - 40, height: 1)
        }
        let screen = NSScreen.screens.first { $0.frame.intersects(target) } ?? NSScreen.main
        guard let area = screen?.visibleFrame else { return }
        let place = CoachPlacement.find(target: target, size: CoachView.size, besides: besides, in: area)
        arrow = place
        coach.setFrame(NSRect(origin: place.origin, size: CoachView.size), display: true)
    }

    /// How far down the quick panel the callout points.
    private func pointY(_ step: Step) -> CGFloat {
        let layout = state.layout
        let outputTop = QI.frameOrigin.y + state.inputHeight + QI.outputGap
        switch step {
        case .action:
            let cap = layout.processes.first { $0.id == state.demo?.actionId }
            return cap.map { $0.hitPath(on: layout.processRing).boundingRect.midY } ?? QI.frameOrigin.y
        case .language:
            let cap = layout.languages.first { $0.id == state.demo?.languages.first }
            return cap.map { $0.hitPath(on: layout.languageRing).boundingRect.midY } ?? QI.frameOrigin.y
        default:
            return outputTop + state.outputHeight / 2
        }
    }
}

/// Where the callout goes and where on its edge the arrow is.
struct CoachPlacement: Equatable {
    var origin: NSPoint
    /// The side of the callout the arrow is on.
    var edge: Edge
    /// From the middle of that side: right, or down.
    var offset: CGFloat

    /// Beside the target, on the left if there is room, or else below it.
    static func find(target: NSRect, size: NSSize, besides: Bool, in area: NSRect) -> CoachPlacement {
        func clamp(_ v: CGFloat, _ low: CGFloat, _ high: CGFloat) -> CGFloat { min(max(v, low), max(low, high)) }
        if besides {
            let y = clamp(target.midY - size.height / 2, area.minY, area.maxY - size.height)
            let reach = size.height / 2 - 34
            let offset = clamp(y + size.height / 2 - target.midY, -reach, reach)
            if target.minX - size.width >= area.minX {
                return .init(origin: NSPoint(x: target.minX - size.width, y: y), edge: .trailing, offset: offset)
            }
            if target.maxX + size.width <= area.maxX {
                return .init(origin: NSPoint(x: target.maxX, y: y), edge: .leading, offset: offset)
            }
        }
        let x = clamp(target.midX - size.width / 2, area.minX, area.maxX - size.width)
        let reach = size.width / 2 - 34
        return .init(origin: NSPoint(x: x, y: clamp(target.minY - size.height, area.minY, area.maxY - size.height)),
                     edge: .top, offset: clamp(target.midX - x - size.width / 2, -reach, reach))
    }
}

/// A callout in the look of the selection bubble.
struct CoachView: View {
    let tour: Tour
    @Environment(\.colorScheme) private var scheme

    static let size = NSSize(width: 296, height: 176)
    private static let margin: CGFloat = 14   // for the arrow and the shadow

    var body: some View {
        let p = QIPalette.forScheme(scheme)
        let count = Tour.Step.allCases.count
        VStack(alignment: .leading, spacing: 6) {
            Text(tour.title).font(.system(size: 14, weight: .semibold))
            Text(tour.message).font(.system(size: 12)).opacity(0.85)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            HStack(spacing: 8) {
                Text("\((tour.step?.rawValue ?? 0) + 1) of \(count)").font(.system(size: 11)).monospacedDigit().opacity(0.6)
                Spacer()
                if tour.step != .history {
                    Button { tour.end() } label: {
                        Text("Skip Tour").opacity(0.75).padding(.horizontal, 6).padding(.vertical, 5).contentShape(Rectangle())
                    }
                }
                Button { tour.next() } label: {
                    Text(tour.nextTitle).fontWeight(.medium).padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Capsule().fill(p.textActive.opacity(0.18))).contentShape(Capsule())
                }
            }
            .font(.system(size: 12))
            .buttonStyle(.plain)
        }
        .foregroundStyle(p.textActive)
        .padding(14)
        .frame(width: Self.size.width - Self.margin * 2, height: Self.size.height - Self.margin * 2, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(p.capsuleActive))
        .overlay(alignment: Alignment(horizontal: tour.arrow.edge == .leading ? .leading : tour.arrow.edge == .trailing ? .trailing : .center,
                                      vertical: tour.arrow.edge == .top ? .top : .center)) { arrow(p) }
        .shadow(color: .black.opacity(0.25), radius: 6, y: 2)
        .frame(width: Self.size.width, height: Self.size.height)
        .accessibilityElement(children: .contain)
    }

    private func arrow(_ p: QIPalette) -> some View {
        let edge = tour.arrow.edge, offset = tour.arrow.offset
        let angle: Double = edge == .top ? 180 : edge == .leading ? 90 : -90
        return BubblePointer().fill(p.capsuleActive)
            .frame(width: 16, height: 9)
            .rotationEffect(.degrees(angle))
            .frame(width: edge == .top ? 16 : 9, height: edge == .top ? 9 : 16)
            .offset(x: edge == .top ? offset : edge == .leading ? -8 : 8, y: edge == .top ? -8 : offset)
    }
}

/// A slow glow around the capsule to click. It lies behind the capsule.
struct TourPulse: View {
    let path: Path
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: still || path.isEmpty)) { time in
            let wave = still ? 1 : (sin(time.date.timeIntervalSinceReferenceDate * 4) + 1) / 2
            path.stroke(Color.accentColor.opacity(0.4 + 0.6 * wave), style: StrokeStyle(lineWidth: QI.capsuleHeight + 5, lineCap: .round))
                .shadow(color: .accentColor.opacity(0.7 * wave), radius: 4)
        }
        .allowsHitTesting(false)
    }
}
