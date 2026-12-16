import AVFoundation

/// Chooses which of the voices installed on this Mac reads a language.
enum SystemVoices {
    /// Natural-sounding macOS voices per language, best first. From the voice lists of Readium Speech
    /// (github.com/readium/speech), which began as HadrienGardeur/web-speech-recommended-voices.
    /// Languages that are missing here have no macOS voice in those lists.
    private static let recommended: [String: [String]] = [
        "en-US": ["Ava", "Zoe", "Allison", "Nicky", "Samantha", "Joelle", "Evan", "Nathan", "Tom", "Alex", "Aaron"],
        "zh-CN": ["Lilian", "Tiantian", "Shasha", "Lili", "Lisheng", "Lanlan", "Shanshan", "Yue", "Tingting",
                  "Yu-shu", "Han", "Bobo", "Taotao", "Binbin", "Li-Mu"],
        "zh-TW": ["Meijia"],
        "es-ES": ["Marisol", "Mónica", "Jorge"],
        "fr-FR": ["Audrey", "Aurélie", "Marie", "Thomas"],
        "de-DE": ["Petra", "Anna", "Helena", "Markus", "Viktor", "Yannick", "Martin"],
        "ja-JP": ["Hattori", "O-Ren", "Kyoko", "Otoya"],
        "ko-KR": ["Yuna", "Jian", "Suhyun", "Sora", "Minsu"],
        "it-IT": ["Federica", "Emma", "Alice", "Paola", "Luca"],
        "pt-BR": ["Fernanda", "Luciana", "Felipe"],
        "ru-RU": ["Katya", "Milena", "Yuri"],
        "ar-SA": ["Mariam", "Laila", "Tarik", "Majed"],
        "hi-IN": ["Kiyara", "Lekha", "Neel"],
        "bn-IN": ["Piya"],
        "nl-NL": ["Claire", "Xander"],
        "sv-SE": ["Klara", "Alva", "Oskar"],
        "nb-NO": ["Nora", "Henrik"],
        "da-DK": ["Sara", "Magnus"],
        "pl-PL": ["Ewa", "Zosia", "Krzysztof"],
        "tr-TR": ["Yelda", "Cem"],
        "el-GR": ["Melina", "Nikos"],
        "he-IL": ["Carmit"],
        "th-TH": ["Narisa", "Kanya"],
        "vi-VN": ["Linh"],
        "id-ID": ["Damayanti"],
        "ms-MY": ["Amira"],
        "cs-CZ": ["Zuzana", "Iveta"],
        "hu-HU": ["Tünde"],
        "fi-FI": ["Satu", "Onni"],
        "uk-UA": ["Lesya"],
        "ro-RO": ["Ioana"],
        "bg-BG": ["Daria"],
        "sk-SK": ["Laura"],
        "kn-IN": ["Soumya"],
        "mr-IN": ["Ananya"],
        "ta-IN": ["Vani"]
    ]

    /// Joke voices (Albert, Bells, Zarvox…) and the robotic ones from the 1990s. Never offered.
    static func isNovelty(_ identifier: String) -> Bool { identifier.hasPrefix("com.apple.speech.synthesis.voice.") }

    /// Eloquence (Eddy, Flo, Grandma…): made for speed, not for sounding natural. Offered, but only
    /// used by default when a language has nothing else.
    static func isRobotic(_ identifier: String) -> Bool { identifier.hasPrefix("com.apple.eloquence.") }

    /// Installed voices for a language, best first: natural, exact region, quality, recommended order.
    static func list(for code: String) -> [AVSpeechSynthesisVoice] {
        let language = code.split(separator: "-").first.map(String.init) ?? code
        let names = recommended[code] ?? []
        func rank(_ v: AVSpeechSynthesisVoice) -> [Int] {
            let robotic = isRobotic(v.identifier) ? 1 : 0
            let region = v.language == code ? 0 : 1
            let place: Int = names.firstIndex { matches(v, $0) } ?? names.count
            let size = v.identifier.contains("super-compact") ? 1 : 0
            return [robotic, region, -v.quality.rawValue, place, size]
        }
        var seen = Set<String>()
        let installed: [AVSpeechSynthesisVoice] = AVSpeechSynthesisVoice.speechVoices().filter { v in
            guard v.language == code || v.language.hasPrefix(language + "-") else { return false }
            return !isNovelty(v.identifier) && !v.voiceTraits.contains(.isNoveltyVoice)
        }
        var ranked: [(voice: AVSpeechSynthesisVoice, rank: [Int])] = installed.map { ($0, rank($0)) }
        ranked.sort { a, b in
            a.rank == b.rank ? a.voice.name < b.voice.name : a.rank.lexicographicallyPrecedes(b.rank)
        }
        // The same voice is often installed in two sizes. Keep the better one.
        return ranked.map(\.voice).filter { v in
            seen.insert("\(v.name)|\(v.language)|\(v.quality.rawValue)").inserted
        }
    }

    /// macOS may translate a voice's name, but its identifier ends in the original one.
    private static func matches(_ voice: AVSpeechSynthesisVoice, _ name: String) -> Bool {
        func plain(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil) }
        let installed = plain(voice.name), wanted = plain(name)
        return installed == wanted || installed.hasPrefix(wanted + " ")
            || plain(voice.identifier).split(separator: ".").last.map(String.init) == wanted
    }
}
