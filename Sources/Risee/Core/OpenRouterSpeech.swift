import Foundation
import Observation

struct SpeechModel: Identifiable, Hashable {
    let id: String
    var name: String?
    /// Empty when the provider publishes no list.
    var voices: [String]
    var formats: [String]
}

/// OpenRouter's text-to-speech models. The list is public, so it needs no key.
@MainActor
@Observable
final class SpeechCatalog {
    static let shared = SpeechCatalog()
    private(set) var models: [SpeechModel]?
    private(set) var loading = false
    private(set) var error: String?

    func model(_ id: String) -> SpeechModel? { models?.first { $0.id == id } }

    func load(force: Bool = false) async {
        guard !loading, force || models == nil else { return }
        loading = true
        defer { loading = false }
        do {
            let url = URL(string: "https://openrouter.ai/api/v1/audio/speech/models")!
            models = OpenRouterSpeech.parseModels(try await LLMClient.send(URLRequest(url: url)))
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// Reads text aloud through OpenRouter, with the same key as the actions.
enum OpenRouterSpeech {
    /// Cheap and quick, and every voice speaks over 100 languages, so it fits any pair of languages.
    static let defaultModel = SpeechModel(id: "google/gemini-3.8-flash-lite-tts", name: "Google: Gemini 3.8 Flash Lite TTS",
                                          voices: ["Kore"], formats: ["wav", "pcm"])

    static func parseModels(_ json: [String: Any]) -> [SpeechModel] {
        let rows = json["data"] as? [[String: Any]] ?? []
        return rows.compactMap { row -> SpeechModel? in
            guard let id = row["id"] as? String else { return nil }
            let outputs = row["output_modalities"] as? [[String: Any]] ?? []
            let speech = outputs.first { $0["type"] as? String == "speech" }
            let parameters = speech?["supported_parameters"] as? [String: Any] ?? [:]
            func values(_ key: String) -> [String] { (parameters[key] as? [String: Any])?["values"] as? [String] ?? [] }
            return SpeechModel(id: id, name: row["name"] as? String, voices: values("voice"), formats: values("response_format"))
        }
        .sorted { $0.id < $1.id }
    }

    /// The voice to use when the user picked none. With many models the voice decides the language,
    /// and its ID says which: "en-US-Harper:MAI-Voice-2.1", "aura-2-agathe-fr", "zf_xiaoxiao".
    static func automaticVoice(_ model: SpeechModel, languageId: String?) -> String? {
        if model.id == defaultModel.id { return defaultModel.voices.first }
        let code = (Language.find(languageId)?.speechCode ?? "en-US").lowercased()
        let short = code.split(separator: "-").first.map(String.init) ?? code
        let name = (languageId ?? "english").hasPrefix("chinese") ? "chinese" : (languageId ?? "english").lowercased()
        let kokoro = ["en": "a", "es": "e", "fr": "f", "hi": "h", "it": "i", "ja": "j", "pt": "p", "zh": "z"][short]

        func score(_ voice: String) -> Int {
            let v = voice.lowercased()
            if model.id.contains("kokoro") { return kokoro != nil && v.prefix(1) == kokoro! ? 2 : 0 }
            if v.hasPrefix(code) { return 3 }
            let parts = v.split { !$0.isLetter && !$0.isNumber }.map(String.init)
            return [parts.first, parts.last].contains { (p: String?) in p == short || p == name } ? 2 : 0
        }
        var best: (voice: String, score: Int)?
        for voice in model.voices {
            let s = score(voice)
            if best == nil || s > best!.score { best = (voice, s) }
        }
        return best?.voice
    }

    static func voiceKey(model: String, languageId: String?) -> String { "\(model)|\(languageId ?? "")" }

    static func request(_ text: String, model: SpeechModel, voice: String?, key: String) throws -> URLRequest {
        var req = URLRequest(url: URL(string: "https://openrouter.ai/api/v1/audio/speech")!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        req.setValue("Risee", forHTTPHeaderField: "X-Title")
        // mp3 is small; Gemini has no mp3 but wav; HeyGen has only raw samples.
        let format = ["mp3", "wav", "pcm"].first(where: model.formats.contains) ?? "mp3"
        var body: [String: Any] = ["model": model.id, "input": text, "response_format": format]
        if let voice { body["voice"] = voice }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        return req
    }

    static func synthesize(_ text: String, model: SpeechModel, voice: String?, key: String) async throws -> Data {
        let (data, response) = try await LLMClient.sendData(request(text, model: model, voice: voice, key: key))
        guard !data.isEmpty else { throw SpeechError.noAudio }
        let type = (response.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased()
        guard type.contains("pcm") || type.contains("audio/l16") else { return data }
        let rate = type.components(separatedBy: "rate=").dropFirst().first.flatMap { Int($0.prefix { $0.isNumber }) }
        return wav(data, sampleRate: rate ?? (model.id.hasPrefix("heygen/") ? 44_100 : 24_000))
    }

    /// Puts a WAV header before raw 16-bit mono samples, so that the system can play them.
    static func wav(_ samples: Data, sampleRate: Int) -> Data {
        var out = Data()
        func number<T: FixedWidthInteger>(_ n: T) { withUnsafeBytes(of: n.littleEndian) { out.append(contentsOf: $0) } }
        out.append(contentsOf: Array("RIFF".utf8)); number(UInt32(36 + samples.count))
        out.append(contentsOf: Array("WAVEfmt ".utf8)); number(UInt32(16))
        number(UInt16(1)); number(UInt16(1))
        number(UInt32(sampleRate)); number(UInt32(sampleRate * 2)); number(UInt16(2)); number(UInt16(16))
        out.append(contentsOf: Array("data".utf8)); number(UInt32(samples.count))
        out.append(samples)
        return out
    }
}
