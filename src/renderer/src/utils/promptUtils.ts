import { LLMMessage } from '../services/llm'
import { LANGUAGE_OPTIONS } from '../types/language'

/**
 * Builds the array of messages to send to the LLM.
 * 
 * @param systemPrompt The instruction/personality for the AI.
 * @param userInput The main content provided by the user.
 * @param targetLanguageCode The language code (e.g. 'en', 'zh-CN') or label (if not found in options).
 * @returns An array of LLM messages.
 */
export function buildTranslationMessages(
    systemPrompt: string,
    userInput: string,
    targetLanguageCode: string
): LLMMessage[] {
    // Try to find a human-readable label for the language code
    const targetLanguageLabel =
        LANGUAGE_OPTIONS.find((l) => l.value === targetLanguageCode)?.label || targetLanguageCode

    return [
        { role: 'system', content: systemPrompt + '\nMUST USING ' + targetLanguageLabel },
        {
            role: 'user',
            content: `**Target Language:** ${targetLanguageLabel}\n\n**Content:**\n${userInput}`
        }
    ]
}
