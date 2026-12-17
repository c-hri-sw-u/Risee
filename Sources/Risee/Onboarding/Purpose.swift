import Foundation

/// What people use Risee for. It decides which actions come first for someone new.
enum Purpose: String, CaseIterable, Identifiable {
    case learn, read, write, work
    var id: String { rawValue }

    var title: String {
        switch self {
        case .learn: return "Learn a language"
        case .read: return "Read in other languages"
        case .write: return "Write in another language"
        case .work: return "Get through work faster"
        }
    }
    var symbol: String {
        switch self {
        case .learn: return "character.book.closed"
        case .read: return "doc.plaintext"
        case .write: return "square.and.pencil"
        case .work: return "briefcase"
        }
    }
    var detail: String {
        switch self {
        case .learn: return "See which words match, and keep new ones beside you, blurred until you recall them."
        case .read: return "Translate, summarize or explain any text in place, without leaving the page."
        case .write: return "Polish a draft until it sounds natural, or turn rough notes into an email."
        case .work: return "Sum up long threads, draft replies, and add actions of your own."
        }
    }
    private var actions: [String] {
        switch self {
        case .learn: return ["explain"]
        case .read: return ["summarize", "explain"]
        case .write: return ["polish", "email"]
        case .work: return ["summarize", "reply"]
        }
    }

    /// Puts the useful actions first. Only for a list that is still the one Risee came with.
    static func order(_ actions: [Action], for purposes: Set<Purpose>) -> [Action] {
        guard !purposes.isEmpty, Set(actions) == Set(Action.defaults) else { return actions }
        let first = ["translate"] + allCases.filter(purposes.contains).flatMap(\.actions)
        var seen = Set<String>()
        return (first + Action.defaults.map(\.id)).filter { seen.insert($0).inserted }
            .compactMap { id in actions.first { $0.id == id } }
    }
}

extension Language {
    /// The app's language for one in the system's list, such as "zh-Hant-HK".
    static func id(forSystem identifier: String) -> String? {
        let language = Locale.Language(identifier: identifier)
        guard let code = language.languageCode?.identifier(.alpha2) ?? language.languageCode?.identifier else { return nil }
        if code == "zh" {
            let hant = language.script?.identifier == "Hant" || ["TW", "HK", "MO"].contains(language.region?.identifier ?? "")
            return hant && language.script?.identifier != "Hans" ? "chineseTraditional" : "chineseSimplified"
        }
        let known = ["no": "nb", "nn": "nb", "iw": "he"][code] ?? code
        return all.first { $0.speechCode.hasPrefix(known + "-") }?.id
    }

    /// A first guess from the languages the user has in System Settings.
    static func guess(from preferred: [String]) -> (native: String, targets: [String]) {
        var seen = Set<String>()
        let ids = preferred.compactMap(id(forSystem:)).filter { seen.insert($0).inserted }
        let native = ids.first ?? "english"
        let others = Array(ids.dropFirst())
        return (native, others.isEmpty && native != "english" ? ["english"] : others)
    }
}
