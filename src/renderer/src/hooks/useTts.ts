/**
 * TTS Playback Hook
 * Encapsulates TTS playback logic with caching and audio context management
 */

import { useRef, useState, useEffect } from 'react'
import { useServiceStore } from '../store/useServiceStore'
import { useConfigStore } from '../store/useConfigStore'
import { LanguageValue, TTS_VOICE_MAP } from '../types/language'

import type { LLMService } from '../types/service'
import {
    normalizeBase64,
    base64ToBytes,
    toArrayBuffer,
    createAudioUrl
} from '../utils/ttsUtils'
import { detectLanguageByScript } from '../utils/languageUtils'

interface TtsResult {
    url: string | null
    audioBase64?: string
    audioFormat?: string
    debug: Record<string, unknown>
}

export interface UseTtsReturn {
    isTtsLoading: boolean
    isTtsInputLoading: boolean
    handlePlayTts: (text: string, languageValue: LanguageValue) => Promise<string | null>
    handlePlayInputTts: (text: string) => Promise<string | null>
}

export function useTts(): UseTtsReturn {
    const { services, hasHydrated: hasHydratedServices } = useServiceStore()
    const { nativeLanguage } = useConfigStore()

    const [isTtsLoading, setIsTtsLoading] = useState(false)
    const [isTtsInputLoading, setIsTtsInputLoading] = useState(false)

    const audioRef = useRef<HTMLAudioElement | null>(null)
    const audioContextRef = useRef<AudioContext | null>(null)
    const audioSourceRef = useRef<AudioBufferSourceNode | null>(null)
    const ttsCacheRef = useRef<Map<string, TtsResult>>(new Map())
    const ttsPendingRef = useRef<Map<string, Promise<TtsResult>>>(new Map())

    // Cleanup blob URLs on unmount
    useEffect(() => {
        return () => {
            for (const result of ttsCacheRef.current.values()) {
                if (result.url && result.url.startsWith('blob:')) {
                    URL.revokeObjectURL(result.url)
                }
            }
        }
    }, [])

    const getTtsService = (): LLMService | null => {
        if (!hasHydratedServices && services.length === 0) return null
        const openRouterService = services.find((s) => s.provider === 'openrouter')
        if (openRouterService) return openRouterService
        return null
    }

    const playWithAudioContext = async (buffer: ArrayBuffer): Promise<void> => {
        const context = audioContextRef.current ?? new AudioContext()
        audioContextRef.current = context
        if (context.state === 'suspended') {
            await context.resume()
        }
        if (audioSourceRef.current) {
            audioSourceRef.current.stop()
            audioSourceRef.current.disconnect()
            audioSourceRef.current = null
        }
        const decoded = await context.decodeAudioData(buffer.slice(0))
        const source = context.createBufferSource()
        source.buffer = decoded
        source.connect(context.destination)
        audioSourceRef.current = source
        await new Promise<void>((resolve) => {
            source.onended = () => resolve()
            source.start(0)
        })
    }

    const playAudioUrl = async (
        url: string,
        audioBase64?: string,
        audioFormat?: string
    ): Promise<void> => {
        // If we have base64 data, prefer using data URL directly (more reliable in Electron)
        if (audioBase64 && audioFormat) {
            const mimeType = audioFormat === 'mp3' ? 'audio/mpeg' : `audio/${audioFormat}`
            const normalizedBase64 = normalizeBase64(audioBase64)
            const dataUrl = `data:${mimeType};base64,${normalizedBase64}`

            const audio = new Audio()
            audioRef.current = audio
            audio.src = dataUrl

            try {
                // First try direct play
                await audio.play()
                // Wait for audio to finish
                await new Promise<void>((resolve) => {
                    audio.onended = () => resolve()
                })
                return
            } catch (playError: any) {
                // If direct play fails, try loading first
                try {
                    await new Promise<void>((resolve, reject) => {
                        audio.oncanplaythrough = () => resolve()
                        audio.onerror = () => reject(new Error('Audio load failed'))
                        audio.load()
                    })
                    await audio.play()
                    await new Promise<void>((resolve) => {
                        audio.onended = () => resolve()
                    })
                    return
                } catch {
                    // Fall through to AudioContext approach
                }

                // Try AudioContext as last resort
                try {
                    const bytes = base64ToBytes(normalizedBase64)
                    const buffer = toArrayBuffer(bytes)
                    await playWithAudioContext(buffer)
                    return
                } catch (ctxError: any) {
                    throw new Error(
                        `Audio playback failed: ${playError?.message || 'unknown error'}, AudioContext: ${ctxError?.message || 'unknown'}`
                    )
                }
            }
        }

        // Fallback for URLs without base64 data
        const audio = audioRef.current ?? new Audio()
        audioRef.current = audio
        audio.pause()
        audio.currentTime = 0
        audio.src = url

        try {
            await audio.play()
        } catch {
            // For regular URLs, fetch and play via AudioContext
            if (!url.startsWith('blob:') && !url.startsWith('data:')) {
                const response = await fetch(url)
                const buffer = await response.arrayBuffer()
                await playWithAudioContext(buffer)
            } else {
                throw new Error('Audio playback failed')
            }
        }
    }

    const fetchTtsUrl = async (
        text: string,
        languageValue?: LanguageValue | null
    ): Promise<TtsResult> => {
        const service = getTtsService()
        if (!service) {
            throw new Error('OpenRouter service is required for TTS. Please add one in Settings → Services.')
        }

        const ttsConfig = languageValue ? TTS_VOICE_MAP[languageValue] : undefined

        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
        const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
        const url = `${supabaseUrl}/functions/v1/tts`

        if (!supabaseUrl || !anonKey) {
            return { url: null, debug: { error: 'Missing Supabase Configuration' } }
        }

        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${anonKey}`,
                    'apikey': anonKey
                },
                body: JSON.stringify({
                    text,
                    languageCode: ttsConfig?.languageCode,
                    voiceName: ttsConfig?.voiceName
                })
            })

            if (!res.ok) {
                const text = await res.text()
                return { url: null, debug: { error: `TTS Request Failed: ${res.status} ${text}` } }
            }

            const response = await res.json()

            const rawBase64 = response?.audioBase64 || response?.audioContent
            const debug = (response && typeof response === 'object'
                ? response
                : { response }) as Record<string, unknown>

            if (debug.audioBase64 && typeof debug.audioBase64 === 'string') {
                debug.audioBase64Length = debug.audioBase64.length
                debug.audioBase64 = '[omitted]'
            }
            if (debug.audioContent && typeof debug.audioContent === 'string') {
                debug.audioContentLength = debug.audioContent.length
                debug.audioContent = '[omitted]'
            }

            if (response?.error) {
                return { url: null, debug }
            }
            if (response?.audioUrl) return { url: response.audioUrl, debug }
            if (!rawBase64) return { url: null, debug }
            const format = response.audioFormat || 'mp3'
            const audioUrl = createAudioUrl(rawBase64, format, response.audioSampleRate)
            return {
                url: audioUrl,
                audioBase64: rawBase64,
                audioFormat: format,
                debug
            }
        } catch (e: any) {
            return { url: null, debug: { error: e.message || 'Network Error' } }
        }
    }

    const getTtsCacheKey = (text: string, languageValue?: LanguageValue | null): string => {
        return `${languageValue ?? 'auto'}::${text}`
    }

    const handlePlayTts = async (text: string, languageValue: LanguageValue): Promise<string | null> => {
        if (!text.trim() || isTtsLoading) return null
        setIsTtsLoading(true)
        try {
            const cacheKey = getTtsCacheKey(text, languageValue)
            const cached = ttsCacheRef.current.get(cacheKey)
            if (cached) {
                if (cached.url) {
                    await playAudioUrl(cached.url, cached.audioBase64, cached.audioFormat)
                }
                return null
            }

            let pending = ttsPendingRef.current.get(cacheKey)
            if (!pending) {
                pending = fetchTtsUrl(text, languageValue)
                ttsPendingRef.current.set(cacheKey, pending)
            }
            if (!pending) return null
            const result = await pending
            ttsPendingRef.current.delete(cacheKey)

            if (result.debug?.error) {
                const err = result.debug.error as any
                return err.message || JSON.stringify(err)
            }

            if (!result.url) {
                return 'No audio URL returned'
            }

            if (!ttsCacheRef.current.has(cacheKey)) {
                ttsCacheRef.current.set(cacheKey, result)
            }

            await playAudioUrl(result.url, result.audioBase64, result.audioFormat)
            return null
        } catch (err: any) {
            console.error('TTS Error:', err)
            return err.message || 'Unknown TTS Error'
        } finally {
            setIsTtsLoading(false)
        }
    }

    const handlePlayInputTts = async (text: string): Promise<string | null> => {
        if (!text.trim() || isTtsInputLoading) return null
        setIsTtsInputLoading(true)
        try {
            // Detect language from the input text, fallback to native language
            const detectedLanguage = detectLanguageByScript(text)
            const languageValue = detectedLanguage ?? nativeLanguage
            const cacheKey = getTtsCacheKey(text, languageValue)
            const cached = ttsCacheRef.current.get(cacheKey)
            if (cached) {
                if (cached.url) {
                    await playAudioUrl(cached.url, cached.audioBase64, cached.audioFormat)
                }
                return null
            }

            let pending = ttsPendingRef.current.get(cacheKey)
            if (!pending) {
                pending = fetchTtsUrl(text, languageValue)
                ttsPendingRef.current.set(cacheKey, pending)
            }
            if (!pending) return null
            const result = await pending
            ttsPendingRef.current.delete(cacheKey)

            if (result.debug?.error) {
                const err = result.debug.error as any
                return err.message || JSON.stringify(err)
            }

            if (!result.url) {
                return 'No audio URL returned'
            }

            if (!ttsCacheRef.current.has(cacheKey)) {
                ttsCacheRef.current.set(cacheKey, result)
            }

            await playAudioUrl(result.url, result.audioBase64, result.audioFormat)
            return null
        } catch (err: any) {
            console.error('TTS Input Error:', err)
            return err.message || 'Unknown TTS Input Error'
        } finally {
            setIsTtsInputLoading(false)
        }
    }

    return {
        isTtsLoading,
        isTtsInputLoading,
        handlePlayTts,
        handlePlayInputTts
    }
}
