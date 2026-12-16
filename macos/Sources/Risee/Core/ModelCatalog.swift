import Foundation
import Observation

struct ModelInfo: Identifiable, Hashable {
    let id: String
    var name: String?
}

/// The models each provider offers, fetched with the user's key and kept until the app quits.
@MainActor
@Observable
final class ModelCatalog {
    static let shared = ModelCatalog()
    private(set) var models: [String: [ModelInfo]] = [:]   // by cache key
    private(set) var loading: Set<String> = []
    private(set) var errors: [String: String] = [:]

    private static func cacheKey(_ settings: ProviderSettings) -> String { settings.kind.rawValue + "|" + settings.baseURL }

    func list(_ settings: ProviderSettings) -> [ModelInfo]? { models[Self.cacheKey(settings)] }
    func isLoading(_ settings: ProviderSettings) -> Bool { loading.contains(Self.cacheKey(settings)) }
    func error(_ settings: ProviderSettings) -> String? { errors[Self.cacheKey(settings)] }

    func load(_ settings: ProviderSettings, apiKey: String, force: Bool = false) async {
        let cacheKey = Self.cacheKey(settings)
        guard !apiKey.isEmpty, !loading.contains(cacheKey), force || models[cacheKey] == nil else { return }
        loading.insert(cacheKey)
        defer { loading.remove(cacheKey) }
        do {
            models[cacheKey] = try await LLMClient.models(settings: settings, apiKey: apiKey)
            errors[cacheKey] = nil
        } catch {
            errors[cacheKey] = error.localizedDescription
        }
    }
}

extension LLMClient {
    static func models(settings: ProviderSettings, apiKey: String) async throws -> [ModelInfo] {
        let base = settings.baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        let anthropic = settings.kind == .anthropic
        guard !base.isEmpty, let url = URL(string: base + "/models" + (anthropic ? "?limit=1000" : "")) else {
            throw LLMError.missingBaseURL
        }
        var req = URLRequest(url: url)
        if anthropic {
            req.setValue(apiKey, forHTTPHeaderField: "x-api-key")
            req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        } else {
            req.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
        }
        return parseModels(try await send(req), kind: settings.kind)
    }

    static func parseModels(_ json: [String: Any], kind: ProviderKind) -> [ModelInfo] {
        let rows = json["data"] as? [[String: Any]] ?? []
        // Providers list everything they host. Only models that answer in text are useful here.
        let notText = ["embedding", "tts", "image", "audio", "realtime", "transcribe", "whisper", "dall-e",
                       "moderation", "sora", "veo", "imagen", "lyria", "banana", "-live", "aqa", "robotics"]
        var seen = Set<String>()
        return rows.compactMap { row -> ModelInfo? in
            guard var id = row["id"] as? String else { return nil }
            if kind == .gemini, id.hasPrefix("models/") { id.removeFirst("models/".count) }
            if kind == .openRouter {
                let output = (row["architecture"] as? [String: Any])?["output_modalities"] as? [String]
                if let output, output != ["text"] { return nil }
                if id.hasSuffix(":batch") || id.hasPrefix("~") { return nil }
            } else if kind == .openAI || kind == .gemini, notText.contains(where: id.contains) {
                return nil
            }
            guard seen.insert(id).inserted else { return nil }
            return ModelInfo(id: id, name: (row["display_name"] ?? row["name"]) as? String)
        }
        .sorted { $0.id < $1.id }
    }
}
