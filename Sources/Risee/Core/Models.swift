import Foundation

// MARK: - Languages

struct Language: Identifiable, Hashable {
    let id: String          // stable value, matches the Electron app ("english", "chineseSimplified", ...)
    let label: String       // native name shown in UI
    let speechCode: String  // BCP-47 code for speech synthesis

    static let all: [Language] = [
        .init(id: "english", label: "English", speechCode: "en-US"),
        .init(id: "chineseSimplified", label: "简体中文", speechCode: "zh-CN"),
        .init(id: "chineseTraditional", label: "繁體中文", speechCode: "zh-TW"),
        .init(id: "spanish", label: "Español", speechCode: "es-ES"),
        .init(id: "french", label: "Français", speechCode: "fr-FR"),
        .init(id: "german", label: "Deutsch", speechCode: "de-DE"),
        .init(id: "japanese", label: "日本語", speechCode: "ja-JP"),
        .init(id: "korean", label: "한국어", speechCode: "ko-KR"),
        .init(id: "italian", label: "Italiano", speechCode: "it-IT"),
        .init(id: "portuguese", label: "Português", speechCode: "pt-BR"),
        .init(id: "russian", label: "Русский", speechCode: "ru-RU"),
        .init(id: "arabic", label: "العربية", speechCode: "ar-SA"),
        .init(id: "hindi", label: "हिन्दी", speechCode: "hi-IN"),
        .init(id: "bengali", label: "বাংলা", speechCode: "bn-IN"),
        .init(id: "dutch", label: "Nederlands", speechCode: "nl-NL"),
        .init(id: "swedish", label: "Svenska", speechCode: "sv-SE"),
        .init(id: "norwegian", label: "Norsk", speechCode: "nb-NO"),
        .init(id: "danish", label: "Dansk", speechCode: "da-DK"),
        .init(id: "polish", label: "Polski", speechCode: "pl-PL"),
        .init(id: "turkish", label: "Türkçe", speechCode: "tr-TR"),
        .init(id: "greek", label: "Ελληνικά", speechCode: "el-GR"),
        .init(id: "hebrew", label: "עברית", speechCode: "he-IL"),
        .init(id: "thai", label: "ไทย", speechCode: "th-TH"),
        .init(id: "vietnamese", label: "Tiếng Việt", speechCode: "vi-VN"),
        .init(id: "indonesian", label: "Bahasa Indonesia", speechCode: "id-ID"),
        .init(id: "malay", label: "Bahasa Melayu", speechCode: "ms-MY"),
        .init(id: "filipino", label: "Filipino", speechCode: "fil-PH"),
        .init(id: "czech", label: "Čeština", speechCode: "cs-CZ"),
        .init(id: "hungarian", label: "Magyar", speechCode: "hu-HU"),
        .init(id: "finnish", label: "Suomi", speechCode: "fi-FI"),
        .init(id: "ukrainian", label: "Українська", speechCode: "uk-UA"),
        .init(id: "romanian", label: "Română", speechCode: "ro-RO"),
        .init(id: "bulgarian", label: "Български", speechCode: "bg-BG"),
        .init(id: "slovak", label: "Slovenčina", speechCode: "sk-SK"),
        .init(id: "latvian", label: "Latviešu", speechCode: "lv-LV"),
        .init(id: "lithuanian", label: "Lietuvių", speechCode: "lt-LT"),
        .init(id: "gujarati", label: "ગુજરાતી", speechCode: "gu-IN"),
        .init(id: "kannada", label: "ಕನ್ನಡ", speechCode: "kn-IN"),
        .init(id: "malayalam", label: "മലയാളം", speechCode: "ml-IN"),
        .init(id: "marathi", label: "मराठी", speechCode: "mr-IN"),
        .init(id: "punjabi", label: "ਪੰਜਾਬੀ", speechCode: "pa-IN"),
        .init(id: "tamil", label: "தமிழ்", speechCode: "ta-IN"),
        .init(id: "urdu", label: "اردو", speechCode: "ur-PK")
    ]

    static func find(_ id: String?) -> Language? {
        guard let id else { return nil }
        return all.first { $0.id == id }
    }

    /// "chineseSimplified" → "Chinese Simplified"
    var englishName: String {
        id.prefix(1).uppercased() + id.dropFirst().map { $0.isUppercase ? " \($0)" : "\($0)" }.joined()
    }

    static func label(for id: String) -> String { find(id)?.label ?? id }
}

// MARK: - Actions ("processes" in the Electron app)

struct Action: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var icon: String?
    var prompt: String
    var addToHistory: Bool
    var isPreset: Bool?

    // "Content" and "Target Language" are the headings LLMClient.buildMessages puts before the text.
    static let defaults: [Action] = [
        .init(id: "translate", name: "Translate", icon: "🔤", prompt: """
            You are a professional translator. Translate the Content into the Target Language.
            - Keep the meaning, tone and level of formality. It should read as if a native speaker wrote it, not word for word.
            - Keep line breaks, lists, Markdown, code, URLs, names and numbers as they are.
            - Output only the translation, with no notes, quotes or explanations.
            """, addToHistory: true, isPreset: true),
        .init(id: "summarize", name: "Summarize", icon: "🚀", prompt: """
            Summarize the Content in the Target Language.
            - Start with a one-sentence takeaway.
            - Then add up to 5 short bullet points covering the key facts, numbers, decisions and action items.
            - If the Content is short, one sentence is enough.
            - Don't add anything that isn't in the Content. Output only the summary.
            """, addToHistory: true, isPreset: true),
        .init(id: "polish", name: "Polish", icon: "💅", prompt: """
            Edit the Content so it reads clearly and naturally in the Target Language.
            - Fix grammar, spelling, punctuation and awkward phrasing.
            - Keep the author's meaning, voice and level of formality. Don't make it longer or more flowery.
            - Keep formatting, names and technical terms.
            - Output only the revised text.
            """, addToHistory: true, isPreset: true),
        .init(id: "explain", name: "Explain", icon: "💡", prompt: """
            Explain the Content to a language learner. Write the explanation in the Target Language.
            - First give a natural translation.
            - Then, in short bullet points, explain idioms, slang, grammar points or cultural references a learner might miss.
            - Skip anything obvious. Keep it brief.
            """, addToHistory: true, isPreset: true),
        .init(id: "reply", name: "Reply", icon: "💬", prompt: """
            Write a short, natural reply to the Content in the Target Language, matching its tone and formality. Output only the reply.
            """, addToHistory: true, isPreset: true),
        .init(id: "email", name: "Email", icon: "✉️", prompt: """
            Turn the Content into a ready-to-send email in the Target Language.
            - The Content may be rough notes, bullet points or a draft in any language.
            - Write a clear subject line first, as "Subject: …", then a blank line, then the email.
            - Use a greeting and sign-off that fit the context; if no names are given, use a neutral greeting and leave the sign-off name as [Your name].
            - Keep it concise and polite, at the level of formality the Content suggests (default: professional but friendly).
            - Don't invent facts, dates or commitments that aren't in the Content. Output only the email.
            """, addToHistory: true, isPreset: true)
    ]

    /// The default this action started as. The Electron app's IDs for two of them were different.
    var original: Action? {
        let known = ["translation": "translate", "summarization": "summarize"][id] ?? id
        return Self.defaults.first { $0.id == known }
    }

    /// The prompts of earlier versions. One that was never edited moves on to the current default.
    private static let retiredPrompts: Set<String> = [
        "Translate the following text into the user's language. Output only the translated text.",
        "Summarize the following text efficiently.",
        "Polish the following text to make it more professional and fluent."
    ]

    var upToDate: Action {
        guard let original, Self.retiredPrompts.contains(prompt) else { return self }
        var new = self
        new.prompt = original.prompt
        return new
    }

    /// Defaults that came later, for people who already have a list. One that resembles an action they
    /// made themselves ("Explanation" for "Explain") is left out; Settings still offers it.
    static func addingNewDefaults(to actions: [Action]) -> [Action] {
        func stem(_ a: Action) -> String { String(a.name.lowercased().prefix(5)) }
        return actions + defaults.filter { d in
            ["explain", "reply", "email"].contains(d.id)
                && !actions.contains { $0.original?.id == d.id || stem($0) == stem(d) }
        }
    }
}

// MARK: - History

struct HistoryEntry: Codable, Identifiable, Hashable {
    var id: String
    var processId: String
    var input: String
    var output: String
    var inputLanguage: String?
    var outputLanguage: String?
    var createdAt: Double          // ms since epoch (same unit as the Electron app)
    var deletedAt: Double?
    var editedAt: Double?
    /// Saved by hand from a selection in the quick panel. Missing in older files.
    var savedFromSelection: Bool?
    // Languages the user picked by hand. Detection never changes these.
    var pickedInputLanguage: String?
    var pickedOutputLanguage: String?
    /// Made during the tour: shown until it ends, never written to disk.
    var isDemo = false

    private enum CodingKeys: String, CodingKey {
        case id, processId, input, output, inputLanguage, outputLanguage, createdAt, deletedAt, editedAt
        case savedFromSelection, pickedInputLanguage, pickedOutputLanguage
    }

    /// The input can be anything, so look at the text. The output's language was asked for, so trust that.
    /// A word or two says little, though, so there the language of the text it came from counts.
    var inputLanguageId: String? {
        guard !input.isEmpty else { return nil }
        return pickedInputLanguage ?? (input.count < 20 ? LanguageDetect.detect(input, hints: [inputLanguage]) : LanguageDetect.detect(input)) ?? inputLanguage
    }
    var outputLanguageId: String? {
        guard !output.isEmpty else { return nil }
        return pickedOutputLanguage ?? outputLanguage ?? LanguageDetect.detect(output)
    }
}

// MARK: - Model provider (bring your own key)

enum ProviderKind: String, Codable, CaseIterable, Identifiable {
    case openRouter, openAI, anthropic, gemini, deepSeek, custom
    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .openRouter: return "OpenRouter"
        case .openAI: return "OpenAI"
        case .anthropic: return "Anthropic"
        case .gemini: return "Google Gemini"
        case .deepSeek: return "DeepSeek"
        case .custom: return "Custom (OpenAI-compatible)"
        }
    }

    var defaultBaseURL: String {
        switch self {
        case .openRouter: return "https://openrouter.ai/api/v1"
        case .openAI: return "https://api.openai.com/v1"
        case .anthropic: return "https://api.anthropic.com/v1"
        case .gemini: return "https://generativelanguage.googleapis.com/v1beta/openai"
        case .deepSeek: return "https://api.deepseek.com"
        case .custom: return ""
        }
    }

    var defaultModel: String {
        switch self {
        case .openRouter: return "openai/gpt-6-luna"
        case .openAI: return "gpt-6-luna"
        case .anthropic: return "claude-haiku-5-5"
        case .gemini: return "gemini-3.5-flash-lite"
        case .deepSeek: return "deepseek-flash"
        case .custom: return ""
        }
    }

    /// Defaults of earlier versions. Settings that still hold one move to the current default.
    var retiredDefault: String? {
        switch self {
        case .openRouter: return "openai/gpt-4o-mini"
        case .openAI: return "gpt-4o-mini"
        case .gemini: return "gemini-2.5-flash"
        case .deepSeek: return "deepseek-chat"
        case .anthropic, .custom: return nil
        }
    }

    /// Request fields that keep the default model from thinking first. Short rewrites don't need it.
    var quickAnswerFields: [String: Any] {
        switch self {
        case .openRouter: return ["reasoning": ["effort": "none"]]
        case .openAI: return ["reasoning_effort": "none"]
        case .deepSeek: return ["thinking": ["type": "disabled"]]
        case .anthropic: return ["output_config": ["effort": "low"]]
        case .gemini, .custom: return [:]
        }
    }

    var keyPageURL: URL? {
        switch self {
        case .openRouter: return URL(string: "https://openrouter.ai/keys")
        case .openAI: return URL(string: "https://platform.openai.com/api-keys")
        case .anthropic: return URL(string: "https://console.anthropic.com/settings/keys")
        case .gemini: return URL(string: "https://aistudio.google.com/apikey")
        case .deepSeek: return URL(string: "https://platform.deepseek.com/api_keys")
        case .custom: return nil
        }
    }
}

struct ProviderSettings: Codable, Hashable {
    var kind: ProviderKind = .openRouter
    var model: String = ProviderKind.openRouter.defaultModel
    var customBaseURL: String = ""

    var baseURL: String { kind == .custom ? customBaseURL : kind.defaultBaseURL }
}

// MARK: - Reading aloud

enum SpeechProvider: String, Codable, CaseIterable, Identifiable {
    case system, openRouter, googleCloud
    var id: String { rawValue }
    var displayName: String {
        switch self {
        case .system: return "macOS Voices"
        case .openRouter: return "OpenRouter"
        case .googleCloud: return "Google Cloud"
        }
    }
}

struct SpeechSettings: Codable, Hashable {
    var provider: SpeechProvider = .system
    var systemVoices: [String: String] = [:]   // language id → voice identifier; none = pick the best
    var openRouterModel: String = OpenRouterSpeech.defaultModel.id
    var openRouterVoices: [String: String] = [:]   // "model|language id" → voice; none = pick one

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = SpeechSettings()
        provider = (try? c.decode(SpeechProvider.self, forKey: .provider)) ?? d.provider
        systemVoices = (try? c.decode([String: String].self, forKey: .systemVoices)) ?? d.systemVoices
        openRouterModel = (try? c.decode(String.self, forKey: .openRouterModel)) ?? d.openRouterModel
        openRouterVoices = (try? c.decode([String: String].self, forKey: .openRouterVoices)) ?? d.openRouterVoices
    }
}

// MARK: - App configuration

enum Appearance: String, Codable, CaseIterable, Identifiable {
    case system, light, dark
    var id: String { rawValue }
    var title: String {
        switch self {
        case .system: return "System"
        case .light: return "Light"
        case .dark: return "Dark"
        }
    }
}

enum EyeEdge: String, Codable { case left, right }

struct AppConfig: Codable {
    var appearance: Appearance = .system
    var nativeLanguage: String = "chineseSimplified"
    var targetLanguages: [String] = ["english"]
    var autoCopySelection: Bool = true
    var quickShortcut: Shortcut = .quickPanelDefault

    var eyeVisible: Bool = true
    var eyeEntryLimit: Int = 5
    var eyeToolbarCollapsed: Bool = false
    var eyeBlursNative: Bool = true  // blur text in the user's own language until hovered
    var eyeSelectedProcessId: String?
    var eyeTopLeft: CGPoint?         // screen coordinates; the top edge stays put when the height changes
    var eyeEdge: EyeEdge?            // collapsed against this side of the screen
    var processThresholds: [String: Int] = [:]

    var provider: ProviderSettings = .init()
    var speech: SpeechSettings = .init()
    /// Which set of default actions the list has been offered, so that deleted ones stay deleted.
    var defaultActionsVersion = 0
    /// Whether the welcome window has been gone through, or closed.
    var welcomed = false

    init() {}

    // Tolerant decoding so that adding fields never wipes a user's settings.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = AppConfig()
        appearance = (try? c.decode(Appearance.self, forKey: .appearance)) ?? d.appearance
        nativeLanguage = (try? c.decode(String.self, forKey: .nativeLanguage)) ?? d.nativeLanguage
        targetLanguages = (try? c.decode([String].self, forKey: .targetLanguages)) ?? d.targetLanguages
        autoCopySelection = (try? c.decode(Bool.self, forKey: .autoCopySelection)) ?? d.autoCopySelection
        quickShortcut = (try? c.decode(Shortcut.self, forKey: .quickShortcut)) ?? d.quickShortcut
        eyeVisible = (try? c.decode(Bool.self, forKey: .eyeVisible)) ?? d.eyeVisible
        eyeEntryLimit = (try? c.decode(Int.self, forKey: .eyeEntryLimit)) ?? d.eyeEntryLimit
        eyeToolbarCollapsed = (try? c.decode(Bool.self, forKey: .eyeToolbarCollapsed)) ?? d.eyeToolbarCollapsed
        eyeBlursNative = (try? c.decode(Bool.self, forKey: .eyeBlursNative)) ?? d.eyeBlursNative
        eyeSelectedProcessId = try? c.decode(String.self, forKey: .eyeSelectedProcessId)
        eyeTopLeft = try? c.decode(CGPoint.self, forKey: .eyeTopLeft)
        eyeEdge = try? c.decode(EyeEdge.self, forKey: .eyeEdge)
        processThresholds = (try? c.decode([String: Int].self, forKey: .processThresholds)) ?? d.processThresholds
        provider = (try? c.decode(ProviderSettings.self, forKey: .provider)) ?? d.provider
        if provider.model.isEmpty || provider.model == provider.kind.retiredDefault { provider.model = provider.kind.defaultModel }
        welcomed = (try? c.decode(Bool.self, forKey: .welcomed)) ?? true   // from before there was one
        defaultActionsVersion = (try? c.decode(Int.self, forKey: .defaultActionsVersion)) ?? 0
        speech = (try? c.decode(SpeechSettings.self, forKey: .speech)) ?? d.speech
        speech.systemVoices = speech.systemVoices.filter { !SystemVoices.isNovelty($0.value) }
    }
}
