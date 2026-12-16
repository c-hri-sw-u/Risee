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
