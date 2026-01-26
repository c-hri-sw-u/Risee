/**
 * TTS Audio Utility Functions
 * Low-level audio processing utilities for TTS playback
 */

/**
 * Normalize base64 string to standard format
 */
export const normalizeBase64 = (value: string): string => {
    const trimmed = value.trim().replace(/\s+/g, '')
    const replaced = trimmed.replace(/-/g, '+').replace(/_/g, '/')
    const cleaned = replaced.replace(/[^A-Za-z0-9+/=]/g, '')
    const padLength = cleaned.length % 4
    if (padLength === 0) return cleaned
    return cleaned.padEnd(cleaned.length + (4 - padLength), '=')
}

/**
 * Convert base64 string to Uint8Array
 */
export const base64ToBytes = (audioBase64: string): Uint8Array => {
    const binary = atob(normalizeBase64(audioBase64))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i)
    }
    return bytes
}

/**
 * Convert Uint8Array to ArrayBuffer
 */
export const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
    const buffer = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(buffer).set(bytes)
    return buffer
}

/**
 * Create WAV blob from PCM16 data
 */
export const createWavBlob = (pcmBytes: Uint8Array, sampleRate: number): Blob => {
    const header = new ArrayBuffer(44)
    const view = new DataView(header)
    const channels = 1
    const bitsPerSample = 16
    const byteRate = sampleRate * channels * (bitsPerSample / 8)
    const blockAlign = channels * (bitsPerSample / 8)

    view.setUint32(0, 0x52494646, false) // "RIFF"
    view.setUint32(4, 36 + pcmBytes.length, true)
    view.setUint32(8, 0x57415645, false) // "WAVE"
    view.setUint32(12, 0x666d7420, false) // "fmt "
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, channels, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, byteRate, true)
    view.setUint16(32, blockAlign, true)
    view.setUint16(34, bitsPerSample, true)
    view.setUint32(36, 0x64617461, false) // "data"
    view.setUint32(40, pcmBytes.length, true)

    const pcmBuffer = toArrayBuffer(pcmBytes)
    return new Blob([header, pcmBuffer], { type: 'audio/wav' })
}

/**
 * Create a playable audio URL from base64 audio data
 */
export const createAudioUrl = (
    audioBase64: string,
    audioFormat: string,
    audioSampleRate?: number
): string => {
    if (audioFormat === 'pcm16') {
        const bytes = base64ToBytes(audioBase64)
        const sampleRate = audioSampleRate ?? 24000
        const blob = createWavBlob(bytes, sampleRate)
        return URL.createObjectURL(blob)
    }
    if (audioFormat === 'mp3') {
        const bytes = base64ToBytes(audioBase64)
        const audioBuffer = toArrayBuffer(bytes)
        const blob = new Blob([audioBuffer], { type: 'audio/mpeg' })
        return URL.createObjectURL(blob)
    }
    const bytes = base64ToBytes(audioBase64)
    const audioBuffer = toArrayBuffer(bytes)
    const mimeType = `audio/${audioFormat}`
    const blob = new Blob([audioBuffer], { type: mimeType })
    return URL.createObjectURL(blob)
}
