import AVFoundation
import NaturalLanguage
import SwiftUI

/// Reads text aloud, with the voices built into macOS or with the user's own Google Cloud key.
@MainActor
@Observable
final class Speech: NSObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    static let shared = Speech()
    /// Which button's text is being read aloud (or is loading), if any.
    private(set) var playingId: String?
    /// Why the cloud voice failed last time. The macOS voice spoke instead.
    private(set) var lastError: String?
    /// The utterance or audio player that is playing now.
    @ObservationIgnored private var current: ObjectIdentifier?
    @ObservationIgnored private let synth = AVSpeechSynthesizer()
    @ObservationIgnored private var player: AVAudioPlayer?
    @ObservationIgnored private var loading: Task<Void, Never>?
    @ObservationIgnored private let cache = NSCache<NSString, NSData>()

    private override init() {
        super.init()
        synth.delegate = self
        cache.countLimit = 50
    }

    /// Reads the text aloud, or stops if this same button is already playing.
    func toggle(_ text: String, languageId: String?, id: String) {
        if playingId == id { stop() } else { speak(text, languageId: languageId, id: id) }
    }

    func stop() {
        playingId = nil
        current = nil
        loading?.cancel()
        loading = nil
        player?.stop()
        player = nil
        synth.stopSpeaking(at: .immediate)
    }

    func clearError() { lastError = nil }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        ended(ObjectIdentifier(utterance))
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        ended(ObjectIdentifier(utterance))
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        ended(ObjectIdentifier(player))
    }

    nonisolated func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        ended(ObjectIdentifier(player))
    }

    /// Ignores the end of something that a newer request has already replaced.
    private nonisolated func ended(_ what: ObjectIdentifier) {
        Task { @MainActor in
            guard self.current == what else { return }
            self.current = nil
            self.player = nil
            self.playingId = nil
        }
    }

    private func speak(_ text: String, languageId: String?, id: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        stop()
        playingId = id
        let language = languageId ?? LanguageDetect.detect(trimmed)
        guard AppModel.shared.config.speech.provider == .googleCloud else {
            speakWithSystemVoice(trimmed, languageId: language)
            return
        }
        loading = Task { @MainActor in
            do {
                let audio = try await googleAudio(trimmed, languageId: language)
                guard !Task.isCancelled else { return }
                let player = try AVAudioPlayer(data: audio)
                player.delegate = self
                self.player = player
                current = ObjectIdentifier(player)
                player.play()
                lastError = nil
            } catch {
                guard !Task.isCancelled else { return }
                lastError = error.localizedDescription
                speakWithSystemVoice(trimmed, languageId: language)
            }
        }
    }

    // MARK: Google Cloud

    private func googleAudio(_ text: String, languageId: String?) async throws -> Data {
        let cacheKey = "\(languageId ?? "")|\(text)" as NSString
        if let hit = cache.object(forKey: cacheKey) { return hit as Data }
        guard let key = Keychain.key(account: Keychain.googleSpeech) else { throw SpeechError.missingKey }
        let audio = try await GoogleSpeech.synthesize(text, languageId: languageId, key: key)
        cache.setObject(audio as NSData, forKey: cacheKey)
        return audio
    }

    // MARK: macOS voices

    private func speakWithSystemVoice(_ text: String, languageId: String?) {
        let utterance = AVSpeechUtterance(string: text)
        let chosen = languageId.flatMap { AppModel.shared.config.speech.systemVoices[$0] }
        let code = Language.find(languageId)?.speechCode
            ?? NLLanguageRecognizer.dominantLanguage(for: text)?.rawValue
        if let chosen, let voice = AVSpeechSynthesisVoice(identifier: chosen) {
            utterance.voice = voice
        } else if let code, let voice = Self.voices(for: code).first ?? AVSpeechSynthesisVoice(language: code) {
            utterance.voice = voice
        }
        current = ObjectIdentifier(utterance)
        synth.speak(utterance)
    }

    /// Installed voices for a language, best first: exact region, then quality.
    static func voices(for code: String) -> [AVSpeechSynthesisVoice] {
        let language = code.split(separator: "-").first.map(String.init) ?? code
        return AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language == code || $0.language.hasPrefix(language + "-") }
            .sorted { a, b in
                let ae = a.language == code, be = b.language == code
                if ae != be { return ae }
                if a.quality != b.quality { return a.quality.rawValue > b.quality.rawValue }
                return a.name < b.name
            }
    }
}

enum SpeechError: LocalizedError {
    case missingKey, noAudio
    var errorDescription: String? {
        switch self {
        case .missingKey: return "No Google Cloud key. Add one in Settings → API Keys → Read Aloud."
        case .noAudio: return "Google Cloud returned no audio."
        }
    }
}

/// Google Cloud Text-to-Speech, with the same voices the Electron app used.
enum GoogleSpeech {
    static func voice(for languageId: String?) -> [String: String] {
        switch languageId {
        case "english", nil: return ["languageCode": "en-US", "name": "en-US-Wavenet-F"]
        case "chineseSimplified": return ["languageCode": "cmn-CN", "name": "cmn-CN-Wavenet-A"]
        case "chineseTraditional": return ["languageCode": "cmn-TW"]
        case "arabic": return ["languageCode": "ar-XA"]
        default: return ["languageCode": Language.find(languageId)?.speechCode ?? "en-US"]
        }
    }

    static func synthesize(_ text: String, languageId: String?, key: String) async throws -> Data {
        var req = URLRequest(url: URL(string: "https://texttospeech.googleapis.com/v1/text:synthesize")!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(key, forHTTPHeaderField: "X-Goog-Api-Key")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "input": ["text": text],
            "voice": voice(for: languageId),
            "audioConfig": ["audioEncoding": "MP3"]
        ])
        let json = try await LLMClient.send(req)
        guard let base64 = json["audioContent"] as? String, let audio = Data(base64Encoded: base64), !audio.isEmpty
        else { throw SpeechError.noAudio }
        return audio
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

/// Which of our languages a text is in. The script settles Japanese, Korean, Thai and so on;
/// Apple's recognizer tells apart languages that share one, such as English and French.
enum LanguageDetect {
    private static let cache: NSCache<NSString, NSString> = {
        let c = NSCache<NSString, NSString>()
        c.countLimit = 2000
        return c
    }()

    static func detect(_ text: String) -> String? {
        if let hit = cache.object(forKey: text as NSString) { return hit.length == 0 ? nil : hit as String }
        let result = find(text)
        cache.setObject((result ?? "") as NSString, forKey: text as NSString)
        return result
    }

    private static func find(_ text: String) -> String? {
        guard let script = byScript(text) else { return nil }
        if script == "chineseSimplified" {
            // Traditional characters are the ones that change when converted to simplified.
            let simplified = text.applyingTransform(StringTransform("Hant-Hans"), reverse: false)
            return simplified == nil || simplified == text ? script : "chineseTraditional"
        }
        guard ["english", "russian", "arabic", "hindi"].contains(script) else { return script }
        let recognizer = NLLanguageRecognizer()
        recognizer.processString(text)
        guard let (language, confidence) = recognizer.languageHypotheses(withMaximum: 1).first,
              let id = ours(language) else { return script }
        // A word or two is too little to tell languages with the same letters apart.
        return confidence >= 0.6 && text.count >= 10 ? id : script
    }

    private static func ours(_ language: NLLanguage) -> String? {
        Language.all.first { $0.speechCode.split(separator: "-").first.map(String.init) == language.rawValue }?.id
    }

    /// Port of detectLanguageByScript from the Electron app, plus the scripts only one language here uses.
    private static func byScript(_ text: String) -> String? {
        var counts: [String: Int] = [:]
        for scalar in text.unicodeScalars {
            let id: String
            switch scalar.value {
            case 0x4E00...0x9FFF: id = "chineseSimplified"
            case 0x3040...0x30FF, 0x31F0...0x31FF: id = "japanese"
            case 0xAC00...0xD7AF: id = "korean"
            case 0x0400...0x04FF: id = "russian"
            case 0x0600...0x06FF: id = "arabic"
            case 0x0E00...0x0E7F: id = "thai"
            case 0x0590...0x05FF: id = "hebrew"
            case 0x0900...0x097F: id = "hindi"
            case 0x0370...0x03FF: id = "greek"
            case 0x0980...0x09FF: id = "bengali"
            case 0x0A00...0x0A7F: id = "punjabi"
            case 0x0A80...0x0AFF: id = "gujarati"
            case 0x0B80...0x0BFF: id = "tamil"
            case 0x0C80...0x0CFF: id = "kannada"
            case 0x0D00...0x0D7F: id = "malayalam"
            case 0x41...0x5A, 0x61...0x7A, 0xC0...0x24F, 0x1E00...0x1EFF: id = "english"
            default: continue
            }
            counts[id, default: 0] += 1
        }
        let order = ["japanese", "korean", "chineseSimplified", "russian", "arabic", "thai", "hebrew", "hindi",
                     "greek", "bengali", "punjabi", "gujarati", "tamil", "kannada", "malayalam", "english"]
        return order.first { counts[$0] != nil }
    }
}
