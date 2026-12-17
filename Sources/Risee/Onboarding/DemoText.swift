import Foundation

/// The passage of the tour, the same one as on Risee's website, written in advance in several languages.
/// Parts with the same number say the same thing, so whatever is selected has a match on the other side,
/// without asking a model.
struct DemoText {
    let language: String
    let text: String
    private let parts: [(id: Int, range: NSRange)]

    /// "[2:a small door]" is a part, everything else is in between.
    private init(_ language: String, _ marked: String) {
        self.language = language
        var text = "", parts: [(Int, NSRange)] = []
        for piece in marked.components(separatedBy: "[") {
            guard let close = piece.firstIndex(of: "]"), let id = piece.first?.wholeNumberValue else { text += piece; continue }
            let words = piece[piece.index(piece.startIndex, offsetBy: 2)..<close]
            parts.append((id, NSRange(location: text.utf16.count, length: words.utf16.count)))
            text += words + piece[piece.index(after: close)...]
        }
        self.text = text
        self.parts = parts
    }

    static let all: [DemoText] = [
        .init("english", "[0:Every unfamiliar word] [1:is] [2:a small door] [3:left ajar]. [4:Some lead] [5:nowhere]. [6:Others open onto] [7:a whole room] [8:you did not know was there]."),
        .init("chineseSimplified", "[0:每一个陌生的单词]，[1:都是][2:一扇][3:虚掩的][2:小门]。[4:有些门后][5:什么也没有]，[6:有些却通向][7:一整个][8:你从不知道的][7:房间]。"),
        .init("chineseTraditional", "[0:每一個陌生的單字]，[1:都是][2:一扇][3:虛掩的][2:小門]。[4:有些門後][5:什麼也沒有]，[6:有些卻通向][7:一整個][8:你從不知道的][7:房間]。"),
        .init("japanese", "[0:知らない単語は]、どれも[3:少しだけ開いた][2:小さな扉][1:だ]。[5:どこにも通じない][4:扉もあれば]、[8:知らなかった][7:部屋へと][6:続く扉もある]。"),
        .init("korean", "[0:낯선 단어는 모두] [3:살짝 열린] [2:작은 문][1:이다]. [4:어떤 문은] [5:아무 데로도 이어지지 않고], [6:또 어떤 문은] [8:있는 줄도 몰랐던] [7:방으로] [6:통한다]."),
        .init("spanish", "[0:Cada palabra desconocida] [1:es] [2:una pequeña puerta] [3:entreabierta]. [4:Algunas no llevan] [5:a ninguna parte]. [6:Otras se abren a] [7:toda una habitación] [8:que no sabías que existía]."),
        .init("french", "[0:Chaque mot inconnu] [1:est] [2:une petite porte] [3:entrouverte]. [4:Certaines ne mènent] [5:nulle part]. [6:D’autres s’ouvrent sur] [7:toute une pièce] [8:dont vous ignoriez l’existence]."),
        .init("german", "[0:Jedes unbekannte Wort] [1:ist] [2:eine kleine Tür], [3:die einen Spalt offen steht]. [4:Manche führen] [5:nirgendwohin]. [6:Andere öffnen sich zu] [7:einem ganzen Raum], [8:von dem du nichts wusstest]."),
        .init("italian", "[0:Ogni parola sconosciuta] [1:è] [2:una piccola porta] [3:socchiusa]. [4:Alcune non portano] [5:da nessuna parte]. [6:Altre si aprono su] [7:un’intera stanza] [8:che non sapevi esistesse]."),
        .init("portuguese", "[0:Cada palavra desconhecida] [1:é] [2:uma pequena porta] [3:entreaberta]. [4:Algumas não levam] [5:a lugar nenhum]. [6:Outras se abrem para] [7:um quarto inteiro] [8:que você não sabia que existia]."),
        .init("russian", "[0:Каждое незнакомое слово] — [1:это] [2:маленькая дверь], [3:оставленная приоткрытой]. [4:Одни ведут] [5:в никуда]. [6:Другие открываются в] [7:целую комнату], [8:о которой вы не знали].")
    ]

    static func find(_ language: String) -> DemoText? { all.first { $0.language == language } }

    /// The words the tour suggests to select: the small door left ajar.
    var suggestion: NSRange { joined(parts.filter { [2, 3].contains($0.id) }.map(\.range))[0] }

    /// What matches a range of this text in another one.
    func matches(of range: NSRange, in other: DemoText) -> [NSRange] {
        var ids = Set(parts.filter { NSIntersectionRange($0.range, range).length > 0 }.map(\.id))
        if ids.isEmpty {   // only a comma, say: the part next to it
            let middle = range.location + range.length / 2
            if let near = parts.min(by: { abs($0.range.location + $0.range.length / 2 - middle) < abs($1.range.location + $1.range.length / 2 - middle) }) {
                ids = [near.id]
            }
        }
        return other.joined(other.parts.filter { ids.contains($0.id) }.map(\.range))
    }

    /// Parts with nothing but a space or a comma between them become one.
    private func joined(_ ranges: [NSRange]) -> [NSRange] {
        var all: [NSRange] = []
        for r in ranges {
            if let last = all.last {
                let gap = NSRange(location: NSMaxRange(last), length: r.location - NSMaxRange(last))
                if (text as NSString).substring(with: gap).trimmingCharacters(in: CharacterSet(charactersIn: " ,")).isEmpty {
                    all[all.count - 1] = NSUnionRange(last, r)
                    continue
                }
            }
            all.append(r)
        }
        return all
    }
}

/// What the quick panel shows during the tour. Nothing in it needs a key or the network.
struct Demo {
    let input: DemoText
    /// The languages on the ring. The first is the one the tour suggests.
    let languages: [String]
    let actions: [Action]
    let actionId: String

    init(native: String, targets: [String], actions: [Action]) {
        func usable(_ id: String) -> Bool { DemoText.find(id) != nil }
        // From a language the user is learning into their own
        let from = targets.first { usable($0) && $0 != native } ?? (native == "english" ? "spanish" : "english")
        var to = ([native] + targets).filter { usable($0) && $0 != from }
        if to.isEmpty { to = [from == "english" ? "spanish" : "english"] }
        var seen = Set<String>()
        languages = to.filter { seen.insert($0).inserted }
        input = DemoText.find(from)!
        let translate = actions.first { $0.original?.id == "translate" } ?? Action.defaults[0]
        actionId = translate.id
        self.actions = [translate] + actions.filter { $0.id != translate.id }
    }

    func output(in language: String) -> DemoText? { languages.contains(language) ? DemoText.find(language) : nil }

    func matches(side: TextSide, range: NSRange, outputLanguage: String) -> [NSRange] {
        guard let output = output(in: outputLanguage) else { return [] }
        return side == .input ? input.matches(of: range, in: output) : output.matches(of: range, in: input)
    }
}
