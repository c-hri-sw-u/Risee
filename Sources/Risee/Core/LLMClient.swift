import Foundation

struct ChatMessage: Codable {
    let role: String
    let content: String
}

enum LLMError: LocalizedError {
    case missingKey(ProviderKind)
    case missingBaseURL
    case http(Int, String)
    case emptyResponse

    var errorDescription: String? {
        switch self {
        case .missingKey(let p): return "No API key for \(p.displayName). Add one in Settings → API Keys."
        case .missingBaseURL: return "Set a base URL for the custom provider in Settings → API Keys."
        case .http(let code, let body): return "Error \(code): \(body)"
        case .emptyResponse: return "The model returned an empty response."
        }
    }
}

/// Calls the user's chosen provider directly with the user's own key.
enum LLMClient {
    static func complete(messages: [ChatMessage], settings: ProviderSettings,
                         apiKey overrideKey: String? = nil) async throws -> String {
        guard let key = overrideKey ?? Keychain.apiKey(for: settings.kind) else {
            throw LLMError.missingKey(settings.kind)
        }
        let base = settings.baseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        guard !base.isEmpty else { throw LLMError.missingBaseURL }

        if settings.kind == .anthropic {
            return try await anthropic(messages: messages, model: settings.model, key: key, base: base)
        }
        return try await openAICompatible(messages: messages, settings: settings, key: key, base: base)
    }

    private static func openAICompatible(messages: [ChatMessage], settings: ProviderSettings,
                                         key: String, base: String) async throws -> String {
        guard let url = URL(string: base + "/chat/completions") else { throw LLMError.missingBaseURL }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        if settings.kind == .openRouter {
            req.setValue("Risee", forHTTPHeaderField: "X-Title")
        }
        var body: [String: Any] = [
            "model": settings.model,
            "messages": messages.map { ["role": $0.role, "content": $0.content] }
        ]
        if settings.model == settings.kind.defaultModel { body.merge(settings.kind.quickAnswerFields) { $1 } }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let json = try await send(req)
        let choices = json["choices"] as? [[String: Any]]
        let message = choices?.first?["message"] as? [String: Any]
        guard let text = message?["content"] as? String else { throw LLMError.emptyResponse }
        return text
    }

    private static func anthropic(messages: [ChatMessage], model: String,
                                  key: String, base: String) async throws -> String {
        guard let url = URL(string: base + "/messages") else { throw LLMError.missingBaseURL }
        let system = messages.filter { $0.role == "system" }.map(\.content).joined(separator: "\n")
        let rest = messages.filter { $0.role != "system" }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        var body: [String: Any] = [
            "model": model,
            "max_tokens": 16000,
            "messages": rest.map { ["role": $0.role, "content": $0.content] }
        ]
        if !system.isEmpty { body["system"] = system }
        if model == ProviderKind.anthropic.defaultModel { body.merge(ProviderKind.anthropic.quickAnswerFields) { $1 } }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let json = try await send(req)
        let blocks = json["content"] as? [[String: Any]] ?? []
        let text = blocks.compactMap { $0["type"] as? String == "text" ? $0["text"] as? String : nil }.joined()
        guard !text.isEmpty else { throw LLMError.emptyResponse }
        return text
    }

    static func send(_ req: URLRequest) async throws -> [String: Any] {
        let (data, _) = try await sendData(req)
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
    }

    /// For answers that are not JSON, such as audio. Errors still are.
    static func sendData(_ req: URLRequest) async throws -> (Data, HTTPURLResponse) {
        var req = req
        req.timeoutInterval = 60
        let (data, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw LLMError.emptyResponse }
        let status = http.statusCode
        guard (200..<300).contains(status) else {
            let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
            let err = json["error"] as? [String: Any]
            let message = (err?["message"] as? String)
                ?? (json["error"] as? String)
                ?? String(data: data, encoding: .utf8) ?? ""
            throw LLMError.http(status, message)
        }
        return (data, http)
    }

    /// Same prompt shape as the Electron app's buildTranslationMessages.
    static func buildMessages(prompt: String, input: String, targetLanguage: String) -> [ChatMessage] {
        let label = Language.label(for: targetLanguage)
        return [
            ChatMessage(role: "system", content: prompt + "\nMUST USING " + label),
            ChatMessage(role: "user", content: "**Target Language:** \(label)\n\n**Content:**\n\(input)")
        ]
    }
}
