import AVFoundation
import NaturalLanguage
import SwiftUI

/// Text-to-speech using the voices built into macOS (free, offline, no key needed).
@MainActor
@Observable
final class Speech: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = Speech()
    /// Which button's text is being read aloud, if any.
    private(set) var playingId: String?
    @ObservationIgnored private var currentUtterance: ObjectIdentifier?
    @ObservationIgnored private let synth = AVSpeechSynthesizer()

    private override init() {
        super.init()
        synth.delegate = self
    }

    /// Reads the text aloud, or stops if this same button is already playing.
    func toggle(_ text: String, languageId: String?, id: String) {
        if playingId == id { stop() } else { speak(text, languageId: languageId, id: id) }
    }

    func stop() {
        playingId = nil
        currentUtterance = nil
        synth.stopSpeaking(at: .immediate)
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        ended(ObjectIdentifier(utterance))
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        ended(ObjectIdentifier(utterance))
    }

    /// Ignores the end of an utterance that a newer one has already replaced.
    private nonisolated func ended(_ utterance: ObjectIdentifier) {
        Task { @MainActor in
            guard self.currentUtterance == utterance else { return }
            self.currentUtterance = nil
            self.playingId = nil
        }
    }

    private func speak(_ text: String, languageId: String?, id: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        if synth.isSpeaking { synth.stopSpeaking(at: .immediate) }
        let utterance = AVSpeechUtterance(string: trimmed)
        let langId = languageId ?? LanguageDetect.detect(trimmed)
        let code = Language.find(langId)?.speechCode
            ?? NLLanguageRecognizer.dominantLanguage(for: trimmed)?.rawValue
        if let code, let voice = Self.bestVoice(for: code) {
            utterance.voice = voice
        }
        currentUtterance = ObjectIdentifier(utterance)
        playingId = id
        synth.speak(utterance)
    }

    private static func bestVoice(for code: String) -> AVSpeechSynthesisVoice? {
        let prefix = String(code.prefix(2))
        let voices = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.language == code || $0.language.hasPrefix(prefix)
        }
        // Prefer exact locale, then premium/enhanced quality.
        return voices.sorted { a, b in
            let ae = a.language == code, be = b.language == code
            if ae != be { return ae }
            return a.quality.rawValue > b.quality.rawValue
        }.first ?? AVSpeechSynthesisVoice(language: code)
    }
}

/// The icon of a read-aloud button: a speaker, with moving waves while it plays, and a stop sign when
/// the pointer comes back to it. Right after the click the waves stay, so the start is visible.
struct SpeakSymbol: View {
    let id: String
    let hovering: Bool
    @State private var showsStop = false

    var body: some View {
        let playing = Speech.shared.playingId == id
        Image(systemName: playing && showsStop ? "stop.fill" : "speaker.wave.2")
            .symbolEffect(.variableColor.iterative, isActive: playing && !showsStop)
            .accessibilityLabel(playing ? "Stop reading" : "Read aloud")
            .onChange(of: hovering) { _, inside in showsStop = inside && playing }
            .onChange(of: playing) { _, now in if !now { showsStop = false } }
    }
}

/// Port of detectLanguageByScript from the Electron app.
enum LanguageDetect {
    static func detect(_ text: String) -> String? {
        var cjk = 0, ja = 0, ko = 0, cyr = 0, ar = 0, th = 0, he = 0, dev = 0, latin = 0
        for scalar in text.unicodeScalars {
            let c = scalar.value
            switch c {
            case 0x4E00...0x9FFF: cjk += 1
            case 0x3040...0x30FF, 0x31F0...0x31FF: ja += 1
            case 0xAC00...0xD7AF: ko += 1
            case 0x0400...0x04FF: cyr += 1
            case 0x0600...0x06FF: ar += 1
            case 0x0E00...0x0E7F: th += 1
            case 0x0590...0x05FF: he += 1
            case 0x0900...0x097F: dev += 1
            case 0x41...0x5A, 0x61...0x7A: latin += 1
            default: break
            }
        }
        if ja > 0 { return "japanese" }
        if ko > 0 { return "korean" }
        if cjk > 0 { return "chineseSimplified" }
        if cyr > 0 { return "russian" }
        if ar > 0 { return "arabic" }
        if th > 0 { return "thai" }
        if he > 0 { return "hebrew" }
        if dev > 0 { return "hindi" }
        if latin > 0 { return "english" }
        return nil
    }
}
