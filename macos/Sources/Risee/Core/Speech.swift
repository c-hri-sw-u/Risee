import AVFoundation
import NaturalLanguage

/// Text-to-speech using the voices built into macOS (free, offline, no key needed).
@MainActor
final class Speech {
    static let shared = Speech()
    private let synth = AVSpeechSynthesizer()

    func speak(_ text: String, languageId: String?) {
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
