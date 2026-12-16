import SwiftUI
import CoreText

/// Layout constants ported 1:1 from the Electron QuickInput.
enum QI {
    static let windowWidth: CGFloat = 546
    static let frameWidth: CGFloat = 376
    static let paddingY: CGFloat = 84
    static var frameOrigin: CGPoint { CGPoint(x: (windowWidth - frameWidth) / 2, y: paddingY) }

    static let processInset: CGFloat = 23      // TEXT_OFFSET
    static let languageInset: CGFloat = 57     // LANGUAGE_TEXT_OFFSET
    static let boardInset: CGFloat = 6         // BOARD_OFFSET
    static let capsuleGap: CGFloat = 5
    static let pinGap: CGFloat = 10
    static let toolGap: CGFloat = 24
    static let instructionAfterToolsGap: CGFloat = 108
    static let startLead: CGFloat = 8
    static let capsuleHeight: CGFloat = 24
    static let capsulePaddingX: CGFloat = 12
    static let capsuleBoardHeight: CGFloat = 34
    static let chainWidth: CGFloat = 8
    static let fusionRadius: CGFloat = 10      // how softly capsules melt into the chain
    static let outputGap: CGFloat = 7          // between the input and output boxes
    static let minBoxHeight: CGFloat = 40
    static let maxBoxHeight: CGFloat = 120     // five whole lines
    static let iconCapsuleLength: CGFloat = 16 + 2 * 12
    static let pageArrowLength: CGFloat = 36
    static let symbolAdvance: CGFloat = 16     // a symbol and the gap before its label
    static let eps: CGFloat = 0.5

    static let capsuleFont = NSFont.systemFont(ofSize: 12, weight: .medium)
    static let instructionFont = NSFont.systemFont(ofSize: 10, weight: .regular)
}

enum CapsuleKind: Equatable {
    case process, pageControl, edit, pin, drag, close, instruction, language, languagePage, languageEdit

    var isTool: Bool { [.edit, .pin, .drag, .close].contains(self) }
    /// Drawn upright at the capsule centre instead of following the path.
    var isUpright: Bool { [.pin, .drag, .close, .edit, .languageEdit].contains(self) }
    enum Board { case actions, tools, languages }
    /// The strip the capsule sits on. The instruction text has none.
    var board: Board? {
        switch self {
        case .process, .pageControl, .edit: return .actions
        case .pin, .drag, .close: return .tools
        case .language, .languagePage, .languageEdit: return .languages
        case .instruction: return nil
        }
    }
    var isPage: Bool { [.pageControl, .languagePage].contains(self) }
}

struct CapsuleSpec: Identifiable, Equatable {
    let id: String
    let label: String
    let kind: CapsuleKind
    var symbol: String? = nil   // SF Symbol, drawn before the label (if any)
    var font: NSFont { kind == .instruction ? QI.instructionFont : QI.capsuleFont }
}

struct LaidCapsule: Identifiable, Equatable {
    let spec: CapsuleSpec
    let start: CGFloat        // arc length where the capsule's rounded end begins
    let length: CGFloat       // capsule length including both rounded ends
    var id: String { spec.id }
    var center: CGFloat { start + length / 2 }
    /// The dash (stroke) range: round caps of width capsuleHeight extend it to [start, start+length].
    var dashStart: CGFloat { start + QI.capsuleHeight / 2 }
    var dashLength: CGFloat { max(0, length - QI.capsuleHeight) }
}

enum TextMetrics {
    static func width(_ text: String, font: NSFont) -> CGFloat {
        guard !text.isEmpty else { return 0 }
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [.font: font]))
        return CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
    }

    static func capsuleLength(_ spec: CapsuleSpec) -> CGFloat {
        if spec.symbol != nil && spec.label.isEmpty {
            return spec.kind.isPage ? QI.pageArrowLength : QI.iconCapsuleLength
        }
        let symbol = spec.symbol == nil ? 0 : QI.symbolAdvance
        return max(symbol + width(spec.label, font: spec.font) + QI.capsulePaddingX * 2, QI.capsuleHeight)
    }
}

enum RingLayout {
    /// Port of the process-ring layout loop (useLayoutEffect in QuickInput.tsx).
    static func layoutProcesses(_ specs: [CapsuleSpec], ring: RingGeometry) -> [LaidCapsule] {
        let L = ring.length
        let straightV = max(0, ring.height - 2 * ring.r)
        let instructionGap = (QI.instructionAfterToolsGap + straightV).rounded()
        var cursor: CGFloat = 0
        var previousWasTool = false
        var result: [LaidCapsule] = []

        for spec in specs {
            let len = TextMetrics.capsuleLength(spec)
            let isTool = spec.kind.isTool
            var effective = cursor
            var gap = QI.capsuleGap
            if isTool {
                if !previousWasTool && cursor > 0 { gap = QI.pinGap } else if previousWasTool { gap = QI.toolGap }
                if cursor > 0 { effective = cursor - QI.capsuleGap }
            }
            if spec.kind == .instruction && previousWasTool && cursor > 0 {
                gap = instructionGap
                effective = cursor - QI.capsuleGap
            }
            let rawStart = QI.startLead + gap + effective
            if rawStart + len > L - QI.capsuleHeight - QI.eps { break }
            result.append(LaidCapsule(spec: spec, start: rawStart, length: len))
            cursor += len + QI.capsuleGap
            previousWasTool = isTool
        }
        return result
    }

    /// Port of the language-ring layout: the anchor language is centred next to the selected action.
    static func layoutLanguages(_ specs: [CapsuleSpec], ring: RingGeometry, alignTo point: CGPoint,
                                anchorId: String?) -> (capsules: [LaidCapsule], markerOffset: CGFloat) {
        let L = ring.length
        guard L > 0, !specs.isEmpty else { return ([], 0) }
        let align = ring.closestOffset(to: point)
        let lengths = specs.map(TextMetrics.capsuleLength)
        let anchorIndex = max(0, specs.firstIndex { $0.id == anchorId } ?? 0)
        let before = lengths.prefix(anchorIndex).reduce(0) { $0 + $1 + QI.capsuleGap }
        let anchorCenter = QI.startLead + QI.capsuleGap + before + lengths[anchorIndex] / 2
        let startOffset = ring.wrap(align - anchorCenter)
        let endLimit = startOffset + L - QI.capsuleHeight - QI.eps

        var cursor: CGFloat = 0
        var result: [LaidCapsule] = []
        for (spec, len) in zip(specs, lengths) {
            let rawStart = startOffset + QI.startLead + QI.capsuleGap + cursor
            if rawStart + len > endLimit { break }
            result.append(LaidCapsule(spec: spec, start: rawStart, length: len))
            cursor += len + QI.capsuleGap
        }
        return (result, startOffset)
    }

    /// Range covered by a group of capsules, as a dash range for the capsule "board" behind them.
    static func span(of capsules: [LaidCapsule]) -> (start: CGFloat, length: CGFloat)? {
        guard let first = capsules.first, let last = capsules.last else { return nil }
        let start = first.dashStart
        let end = last.dashStart + last.dashLength
        return (start, max(0, end - start))
    }
}
