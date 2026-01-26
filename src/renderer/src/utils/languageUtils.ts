/**
 * Language Detection Utilities
 */

import { LanguageValue } from '../types/language'

/**
 * Estimate text width in pixels for layout calculations
 */
export const estimateTextWidth = (text: string): number => {
    let w = 0
    for (const ch of text) {
        const code = ch.codePointAt(0) ?? 0
        if (code >= 0x1f000) w += 14 // Emoji
        else if (code <= 0x00ff) w += 7 // Latin
        else w += 12 // CJK and others
    }
    return w
}

/**
 * Detect language by Unicode script for TTS
 */
export const detectLanguageByScript = (text: string): LanguageValue | null => {
    const counts = {
        cjk: 0,
        japanese: 0,
        korean: 0,
        cyrillic: 0,
        arabic: 0,
        thai: 0,
        hebrew: 0,
        devanagari: 0,
        latin: 0
    }

    for (const char of text) {
        const code = char.codePointAt(0) ?? 0
        // CJK Unified Ideographs
        if (code >= 0x4e00 && code <= 0x9fff) counts.cjk++
        // Hiragana and Katakana (Japanese)
        else if ((code >= 0x3040 && code <= 0x30ff) || (code >= 0x31f0 && code <= 0x31ff)) counts.japanese++
        // Korean Hangul
        else if (code >= 0xac00 && code <= 0xd7af) counts.korean++
        // Cyrillic
        else if (code >= 0x0400 && code <= 0x04ff) counts.cyrillic++
        // Arabic
        else if (code >= 0x0600 && code <= 0x06ff) counts.arabic++
        // Thai
        else if (code >= 0x0e00 && code <= 0x0e7f) counts.thai++
        // Hebrew
        else if (code >= 0x0590 && code <= 0x05ff) counts.hebrew++
        // Devanagari (Hindi)
        else if (code >= 0x0900 && code <= 0x097f) counts.devanagari++
        // Basic Latin letters
        else if ((code >= 0x0041 && code <= 0x005a) || (code >= 0x0061 && code <= 0x007a)) counts.latin++
    }

    const maxCount = Math.max(...Object.values(counts))
    if (maxCount === 0) return null

    // For Japanese, we want to prioritize it if there are any Kana, 
    // because Kanji is shared with Chinese
    if (counts.japanese > 0) return 'japanese'

    // For others, we can stick to a simple dominance check or priority
    if (counts.korean > 0) return 'korean'
    if (counts.cjk > 0) return 'chineseSimplified'
    if (counts.cyrillic > 0) return 'russian'
    if (counts.arabic > 0) return 'arabic'
    if (counts.thai > 0) return 'thai'
    if (counts.hebrew > 0) return 'hebrew'
    if (counts.devanagari > 0) return 'hindi'
    if (counts.latin > 0) return 'english'

    return null
}
