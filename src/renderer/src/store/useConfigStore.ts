import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { LanguageValue } from '../types/language'
import { createElectronStorage } from '../utils/storage'

const createConfigStorage = () => {
  const electronStorage = createElectronStorage()
  return {
    getItem: async (name: string): Promise<string | null> => {
      const fromElectron = await electronStorage.getItem(name)
      if (fromElectron != null) return fromElectron

      if (typeof window === 'undefined') return null
      try {
        const fromLocal = window.localStorage.getItem(name)
        if (fromLocal != null) {
          await electronStorage.setItem(name, fromLocal)
          window.localStorage.removeItem(name)
          return fromLocal
        }
      } catch { }

      return null
    },
    setItem: async (name: string, value: string): Promise<void> => {
      await electronStorage.setItem(name, value)
    },
    removeItem: async (name: string): Promise<void> => {
      await electronStorage.removeItem(name)
    }
  }
}

export type ThemeColor = 'default' | 'monochrome'

interface ConfigState {
  theme: 'light' | 'dark' | 'system'
  language: 'en' | 'zh-CN'
  nativeLanguage: LanguageValue
  targetLanguages: LanguageValue[]
  themeColor: ThemeColor
  autoCopySelection: boolean
  reviewPanelEntryLimit: number
  reviewPanelToolbarCollapsed: boolean
  reviewPanelSelectedProcessId: string | null
  setTheme: (theme: 'light' | 'dark' | 'system') => void
  setLanguage: (language: 'en' | 'zh-CN') => void
  setNativeLanguage: (language: LanguageValue) => void
  setTargetLanguages: (languages: LanguageValue[]) => void
  setThemeColor: (themeColor: ThemeColor) => void
  setAutoCopySelection: (enabled: boolean) => void
  setReviewPanelEntryLimit: (limit: number) => void
  setReviewPanelToolbarCollapsed: (collapsed: boolean) => void
  setReviewPanelSelectedProcessId: (processId: string | null) => void
}

export const useConfigStore = create<ConfigState>()(
  persist(
    (set) => ({
      theme: 'system',
      language: 'en',
      nativeLanguage: 'chineseSimplified',
      targetLanguages: ['english'],
      themeColor: 'monochrome',
      autoCopySelection: true,
      reviewPanelEntryLimit: 5,
      reviewPanelToolbarCollapsed: false,
      reviewPanelSelectedProcessId: null,
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setNativeLanguage: (nativeLanguage) => set({ nativeLanguage }),
      setTargetLanguages: (targetLanguages) => set({ targetLanguages }),
      setThemeColor: (themeColor) => set({ themeColor }),
      setAutoCopySelection: (autoCopySelection) => set({ autoCopySelection }),
      setReviewPanelEntryLimit: (reviewPanelEntryLimit) => set({ reviewPanelEntryLimit }),
      setReviewPanelToolbarCollapsed: (reviewPanelToolbarCollapsed) => set({ reviewPanelToolbarCollapsed }),
      setReviewPanelSelectedProcessId: (reviewPanelSelectedProcessId) => set({ reviewPanelSelectedProcessId })
    }),
    {
      name: 'risee-config-storage',
      storage: createJSONStorage(() => createConfigStorage()),
      version: 2,
      migrate: (persisted, _version) => {
        const raw = persisted as Record<string, unknown> | undefined
        const hasWrapper = typeof raw?.state === 'object' && raw?.state !== null
        const state = (hasWrapper ? (raw?.state as Record<string, unknown>) : raw) ?? {}

        const next: Record<string, unknown> = { ...state }

        if (!Array.isArray(next.targetLanguages)) {
          if (typeof next.targetLanguages === 'string') {
            next.targetLanguages = [next.targetLanguages]
          } else if (typeof next.targetLanguage === 'string') {
            next.targetLanguages = [next.targetLanguage]
          } else {
            next.targetLanguages = ['english']
          }
        }

        delete next.targetLanguage

        if (typeof next.reviewPanelEntryLimit !== 'number') {
          next.reviewPanelEntryLimit = 5
        }

        if (hasWrapper) return { ...(raw as Record<string, unknown>), state: next }
        return next
      }
    }
  )
)
