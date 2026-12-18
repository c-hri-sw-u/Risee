import SwiftUI
import Observation

enum SelectionLayer { case process, language }

/// All state and keyboard/mouse logic of the quick panel (port of QuickInput.tsx).
@MainActor
@Observable
final class QuickInputState {
    static let pinId = "__pin__", dragId = "__drag__", closeId = "__close__"
    static let editId = "__edit__", instructionId = "__instruction__"
    static let pagePrev = "__process_page_prev__", pageNext = "__process_page_next__", pageHome = "__process_page_home__"
    static let langPrev = "__page_prev__", langNext = "__page_next__", langHome = "__page_home__", langEdit = "__language_edit__"
    static let processPageSize = 3

    let model = AppModel.shared

    var value = "" { didSet { if value != oldValue { bubble.clear() } } }
    var output = "" { didSet { if output != oldValue { bubble.clear() } } }
    /// The action and language the output came from. Nothing while there is no result.
    private(set) var result: (processId: String, language: String)?
    let bubble = SelectionBubble()
    /// Set during the tour: the panel then works with texts written in advance.
    private(set) var demo: Demo?
    var placeholder = "Input text and press Return"
    var inputHeight: CGFloat = QI.minBoxHeight
    var outputHeight: CGFloat = 0

    var processPage = 0
    var languagePage = 0
    var selectedProcessId: String?
    var activeProcessId: String?
    var layer: SelectionLayer = .process
    var selectedLanguage: String? {
        didSet {
            if let v = selectedLanguage, ![Self.langPrev, Self.langNext, Self.langHome, Self.langEdit].contains(v) {
                lastValidLanguage = v
            }
        }
    }
    var activeLanguage: String?
    var lastValidLanguage: String?
    var isPinned = false
    /// Whether the panel is on screen.
    var isOpen = false
    var hoveredCapsuleId: String?
    var currentHistoryId: String?
    var inputCopied = false
    var outputCopied = false

    /// Incremented to ask the input field to take focus (and optionally select all).
    var focusToken = 0
    var selectAllOnFocus = false

    // Hooks wired by the panel controller.
    @ObservationIgnored var onHide: () -> Void = {}
    @ObservationIgnored var onPinChange: (Bool) -> Void = { _ in }
    @ObservationIgnored var onOpenSettings: (String) -> Void = { _ in }

    @ObservationIgnored private var task: Task<Void, Never>?

    init() { bubble.owner = self }

    // MARK: Derived data

    func text(of side: TextSide) -> String { side == .input ? value : output }

    /// The language of a part of a box. A few words say little, so the rest of the text decides too.
    func language(of part: String, on side: TextSide) -> String? {
        guard !part.isEmpty else { return nil }
        let whole = LanguageDetect.detect(text(of: side))
        return LanguageDetect.detect(part, hints: side == .input ? [whole] : [result?.language, whole])
    }

    var detectedInputLanguage: String? {
        value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : LanguageDetect.detect(value)
    }

    private var actions: [Action] { demo?.actions ?? model.actions }

    var pinnedLanguages: [String] {
        if let demo { return demo.languages }
        let native = model.config.nativeLanguage
        let targets = model.config.targetLanguages
        let list = detectedInputLanguage == native ? targets + [native] : [native] + targets
        var seen = Set<String>()
        return list.filter { seen.insert($0).inserted }
    }

    var languagePageSize: Int { model.config.targetLanguages.count + 1 }

    var remainingLanguages: [String] {
        let pinned = Set(pinnedLanguages)
        return Language.all.map(\.id).filter { !pinned.contains($0) }
    }

    var languagePageCount: Int {
        let rest = remainingLanguages.count
        guard languagePageSize > 0, rest > 0 else { return 1 }
        return 1 + Int(ceil(Double(rest) / Double(languagePageSize)))
    }

    var processPageCount: Int {
        let n = actions.count
        return n <= Self.processPageSize ? 1 : Int(ceil(Double(n) / Double(Self.processPageSize)))
    }

    var processSpecs: [CapsuleSpec] {
        let start = processPage * Self.processPageSize
        let page = actions.dropFirst(start).prefix(Self.processPageSize)
        var specs: [CapsuleSpec] = page.map { a in
            var name = a.name
            if name.count > 15 { name = String(name.prefix(15)) + "..." }
            let icon = a.icon ?? ""
            return CapsuleSpec(id: a.id, label: icon.isEmpty ? name : "\(icon) \(name)", kind: .process)
        }
        if processPageCount > 1 {
            specs += [
                CapsuleSpec(id: Self.pagePrev, label: "", kind: .pageControl, symbol: "chevron.left"),
                CapsuleSpec(id: Self.pageHome, label: "\(processPage + 1)/\(processPageCount)", kind: .pageControl, symbol: "arrow.counterclockwise"),
                CapsuleSpec(id: Self.pageNext, label: "", kind: .pageControl, symbol: "chevron.right")
            ]
        }
        specs += [
            CapsuleSpec(id: Self.editId, label: "", kind: .edit, symbol: "wand.and.stars"),
            CapsuleSpec(id: Self.pinId, label: "", kind: .pin, symbol: isPinned ? "pin.fill" : "pin"),
            CapsuleSpec(id: Self.dragId, label: "", kind: .drag, symbol: "hand.raised"),
            CapsuleSpec(id: Self.closeId, label: "", kind: .close, symbol: "xmark"),
            CapsuleSpec(id: Self.instructionId,
                        label: "Return ⏎: Run  |  ⌥ + Arrows: Navigate |  Esc: Close / Go Back",
                        kind: .instruction)
        ]
        return specs
    }

    var languageSpecs: [CapsuleSpec] {
        let page = ((languagePage % languagePageCount) + languagePageCount) % languagePageCount
        let ids: [String]
        if page == 0 {
            ids = pinnedLanguages
        } else {
            ids = Array(remainingLanguages.dropFirst((page - 1) * languagePageSize).prefix(languagePageSize))
        }
        var specs = ids.map { CapsuleSpec(id: $0, label: Language.label(for: $0), kind: .language) }
        if languagePageCount > 1 {
            specs += [
                CapsuleSpec(id: Self.langPrev, label: "", kind: .languagePage, symbol: "chevron.left"),
                CapsuleSpec(id: Self.langHome, label: "\(languagePage + 1)/\(languagePageCount)", kind: .languagePage, symbol: "arrow.counterclockwise"),
                CapsuleSpec(id: Self.langNext, label: "", kind: .languagePage, symbol: "chevron.right")
            ]
        }
        specs.append(CapsuleSpec(id: Self.langEdit, label: "", kind: .languageEdit, symbol: "globe"))
        return specs
    }

    var boardHeight: CGFloat {
        inputHeight + (output.isEmpty ? 0 : outputHeight + QI.outputGap)
    }

    var windowHeight: CGFloat {
        let content = inputHeight + (output.isEmpty ? 20 : outputHeight + QI.outputGap)
        return content + QI.paddingY * 2 + 2
    }

    func ring(inset: CGFloat) -> RingGeometry {
        RingGeometry(origin: QI.frameOrigin, width: QI.frameWidth, height: boardHeight, inset: inset)
    }

    struct Layout {
        var processRing: RingGeometry
        var languageRing: RingGeometry
        var processes: [LaidCapsule]
        var languages: [LaidCapsule]
        var languageMarker: CGFloat?
    }

    var layout: Layout {
        let pRing = ring(inset: QI.processInset)
        let lRing = ring(inset: QI.languageInset)
        let processes = RingLayout.layoutProcesses(processSpecs, ring: pRing)
        var languages: [LaidCapsule] = []
        var marker: CGFloat?
        if let sel = selectedProcessId, let cap = processes.first(where: { $0.id == sel }), cap.spec.kind == .process {
            let point = pRing.point(at: cap.center).point
            let isPageValue = [Self.langPrev, Self.langNext, Self.langHome, Self.langEdit].contains(selectedLanguage ?? "")
            let anchor = (selectedLanguage != nil && !isPageValue) ? selectedLanguage : lastValidLanguage
            let result = RingLayout.layoutLanguages(languageSpecs, ring: lRing, alignTo: point, anchorId: anchor)
            languages = result.capsules
            marker = result.markerOffset
        }
        return Layout(processRing: pRing, languageRing: lRing, processes: processes,
                      languages: languages, languageMarker: marker)
    }

    // MARK: Lifecycle

    func startDemo(_ demo: Demo) {
        self.demo = demo
        bubble.forget()
        bubble.lookUp = { [weak self] side, range in
            guard let self, let language = self.result?.language else { return [] }
            return demo.matches(side: side, range: range, outputLanguage: language)
        }
        present(text: demo.input.text)
    }

    func endDemo() {
        guard demo != nil else { return }
        task?.cancel()
        bubble.forget()
        bubble.lookUp = nil
        demo = nil
        present(text: "")
    }

    func present(text: String) {
        task?.cancel()
        value = text.trimmingCharacters(in: .whitespacesAndNewlines)
        output = ""
        result = nil
        bubble.clear()
        currentHistoryId = nil
        placeholder = "Input text and press Return"
        processPage = 0
        languagePage = 0
        selectedProcessId = processSpecs.first?.id
        activeProcessId = nil
        layer = .process
        selectedLanguage = nil
        activeLanguage = nil
        selectAllOnFocus = true
        focusToken += 1
    }

    /// False while looking at the actions of another page than the one the result came from.
    var showsActiveProcess: Bool { activeProcessId != nil && selectedProcessId == activeProcessId }

    // MARK: Paging

    func prevProcessPage() { guard processPageCount > 1 else { return }; processPage = (processPage - 1 + processPageCount) % processPageCount; processPageChanged() }
    func nextProcessPage() { guard processPageCount > 1 else { return }; processPage = (processPage + 1) % processPageCount; processPageChanged() }
    func homeProcessPage() { processPage = 0; processPageChanged() }

    private func processPageChanged() {
        // The languages are laid out around the selected action, so it always has to be one on this page.
        if let active = activeProcessId, processSpecs.contains(where: { $0.id == active }) {
            selectedProcessId = active
            layer = .language
            selectedLanguage = activeLanguage
        } else {
            selectedProcessId = processSpecs.first?.id
            layer = .process
            selectedLanguage = nil
        }
    }

    func prevLanguagePage() { guard languagePageCount > 1 else { return }; languagePage = (languagePage - 1 + languagePageCount) % languagePageCount; languagePageChanged() }
    func nextLanguagePage() { guard languagePageCount > 1 else { return }; languagePage = (languagePage + 1) % languagePageCount; languagePageChanged() }
    func homeLanguagePage() { languagePage = 0; languagePageChanged() }

    private func languagePageChanged() {
        if layer == .language { selectedLanguage = languageSpecs.first?.id }
    }

    // MARK: Clicks

    func clickCapsule(_ id: String) {
        // The tour has nothing to show for the others.
        if let demo, id != demo.actionId, !demo.languages.contains(id), id != Self.closeId { return }
        if layout.languages.contains(where: { $0.id == id }) {
            clickLanguage(id, processId: nil, activate: true)
        } else {
            clickProcess(id)
        }
        focusToken += 1
    }

    func clickProcess(_ id: String) {
        switch id {
        case Self.pagePrev: prevProcessPage()
        case Self.pageNext: nextProcessPage()
        case Self.pageHome: homeProcessPage()
        case Self.pinId: togglePin()
        case Self.closeId: onHide()
        case Self.editId: onOpenSettings("actions")
        case Self.instructionId, Self.dragId: break
        default:
            selectedProcessId = id
            activeProcessId = id
            layer = .language
            selectedLanguage = nil
            activeLanguage = nil
        }
    }

    func clickLanguage(_ value: String, processId: String?, activate: Bool) {
        switch value {
        case Self.langPrev: prevLanguagePage(); return
        case Self.langNext: nextLanguagePage(); return
        case Self.langHome: homeLanguagePage(); return
        case Self.langEdit: onOpenSettings("languages"); return
        default: break
        }
        guard let pid = processId ?? selectedProcessId ?? activeProcessId else { return }
        selectedLanguage = value
        lastValidLanguage = value
        activeLanguage = value
        if activate {
            selectedProcessId = pid
            activeProcessId = pid
        }
        layer = .language
        run(processId: pid, language: value)
    }

    func togglePin() {
        isPinned.toggle()
        onPinChange(isPinned)
    }

    // MARK: Keyboard

    enum Key { case enter, escape, optionLeft, optionRight, optionUp, optionDown }

    /// ⌥ + an arrow key, with no other modifier, moves through the rings. Returns true when used.
    func handleArrow(_ event: NSEvent) -> Bool {
        let flags = event.modifierFlags.intersection([.option, .shift, .command, .control])
        guard flags == .option else { return false }
        switch event.keyCode {
        case 123: handle(.optionLeft)
        case 124: handle(.optionRight)
        case 125: handle(.optionDown)
        case 126: handle(.optionUp)
        default: return false
        }
        return true
    }

    func handle(_ key: Key) {
        if demo != nil {
            switch key {
            case .escape: if bubble.selection != nil { bubble.clear() } else { onHide() }; return
            case .optionLeft, .optionRight, .optionUp, .optionDown: return
            case .enter: break
            }
        }
        switch key {
        case .escape:
            if bubble.selection != nil { bubble.clear(); return }
            if layer == .language {
                if activeLanguage != nil { activeLanguage = nil; return }
                activeProcessId = nil
                layer = .process
                selectedLanguage = nil
                return
            }
            onHide()

        case .optionUp, .optionDown:
            let up = key == .optionUp
            if layer == .process { up ? prevProcessPage() : nextProcessPage() }
            else { up ? prevLanguagePage() : nextLanguagePage() }

        case .optionLeft, .optionRight:
            let delta = key == .optionLeft ? -1 : 1
            let lay = layout
            if layer == .process {
                let items = lay.processes.filter { $0.spec.kind != .instruction }
                guard !items.isEmpty else { return }
                let current = max(0, items.firstIndex { $0.id == selectedProcessId } ?? 0)
                selectedProcessId = items[(current + delta + items.count) % items.count].id
                selectedLanguage = nil
                activeLanguage = nil
            } else {
                let items = lay.languages
                guard !items.isEmpty else { return }
                let current = max(0, items.firstIndex { $0.id == selectedLanguage } ?? 0)
                selectedLanguage = items[(current + delta + items.count) % items.count].id
            }

        case .enter:
            if layer == .process {
                guard let sel = selectedProcessId else { return }
                switch sel {
                case Self.pagePrev, Self.pageNext, Self.pageHome, Self.pinId, Self.closeId, Self.editId:
                    clickProcess(sel); return
                case Self.dragId, Self.instructionId: return
                default:
                    activeProcessId = sel
                    activeLanguage = nil
                    layer = .language
                    selectedLanguage = layout.languages.first?.id
                }
                return
            }
            guard let pid = selectedProcessId ?? activeProcessId,
                  let lang = selectedLanguage ?? layout.languages.first?.id else { return }
            clickLanguage(lang, processId: pid, activate: true)
        }
    }

    /// Keeps a language selected while the language layer is showing (mirrors the React effect).
    func ensureLanguageSelection() {
        guard layer == .language else { return }
        let langs = layout.languages
        if langs.isEmpty { if selectedLanguage != nil { selectedLanguage = nil }; return }
        if let s = selectedLanguage, langs.contains(where: { $0.id == s }) { return }
        selectedLanguage = langs.first?.id
    }

    // MARK: Running an action

    func run(processId: String, language: String) {
        task?.cancel()
        let input = value.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !input.isEmpty else { return }
        if let demo {
            guard let text = demo.output(in: language)?.text else { return }
            result = nil
            output = "Processing..."
            task = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 700_000_000)
                guard let self, !Task.isCancelled else { return }
                self.output = text
                self.result = (processId, language)
            }
            return
        }
        guard let action = model.action(id: processId) else { return }
        currentHistoryId = nil
        result = nil
        output = "Processing..."
        let settings = model.config.provider
        let inputLang = detectedInputLanguage
        task = Task { [weak self] in
            do {
                let messages = LLMClient.buildMessages(prompt: action.prompt, input: input, targetLanguage: language)
                let text = try await LLMClient.complete(messages: messages, settings: settings)
                guard let self, !Task.isCancelled else { return }
                let result = text.trimmingCharacters(in: .whitespacesAndNewlines)
                self.output = result
                if !result.isEmpty { self.result = (processId, language) }
                if action.addToHistory && !result.isEmpty {
                    self.currentHistoryId = self.model.addHistory(processId: action.id, input: input, output: result,
                                                                  inputLanguage: inputLang, outputLanguage: language)
                }
            } catch {
                guard let self, !Task.isCancelled else { return }
                if (error as? URLError)?.code == .cancelled { return }
                self.output = "Error: \(error.localizedDescription)"
            }
        }
    }

    func commitOutputEdit() {
        let trimmed = output.trimmingCharacters(in: .whitespacesAndNewlines)
        if let id = currentHistoryId, !trimmed.isEmpty { model.updateHistoryOutput(id: id, output: trimmed) }
    }

    // MARK: Buttons

    func copy(_ text: String, input: Bool) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
        if input { inputCopied = true } else { outputCopied = true }
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 1_000_000_000)
            if input { self?.inputCopied = false } else { self?.outputCopied = false }
        }
    }

    func speakInput() { Speech.shared.toggle(value, languageId: detectedInputLanguage, id: "quick-input") }

    func speakOutput() {
        let text = output.isEmpty ? value : output
        Speech.shared.toggle(text, languageId: activeLanguage ?? model.config.nativeLanguage, id: "quick-output")
    }
}
