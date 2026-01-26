import type { ReactElement } from 'react'
import { useConfigStore } from '../../store/useConfigStore'
import { LANGUAGE_OPTIONS, LanguageValue } from '../../types/language'
import { SortableLanguageList } from '../../components/SortableLanguageList'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

export const LanguageSettings = (): ReactElement => {
  const { nativeLanguage, targetLanguages, setNativeLanguage, setTargetLanguages } =
    useConfigStore()

  const availableTargetLanguages = LANGUAGE_OPTIONS.filter(
    (opt) => !targetLanguages.includes(opt.value)
  )

  const handleAddLanguage = (value: string): void => {
    if (targetLanguages.length >= 8) return
    const langValue = value as LanguageValue
    if (!targetLanguages.includes(langValue)) {
      setTargetLanguages([...targetLanguages, langValue])
    }
  }

  return (
    <div className="space-y-3 max-w-2xl">
      <div className="sticky top-0 z-10 bg-[var(--st-header-bg)] backdrop-blur-md pt-1 pb-4 mb-2">
        <h2 className="text-2xl font-bold text-[var(--st-text-primary)]">Language Settings</h2>
      </div>

      <div className="p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg space-y-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium text-[var(--st-text-primary)]">Native Language</h3>
            <p className="text-xs text-[var(--st-text-secondary)]">
              Any language will be translated as Native Language by default.
            </p>
          </div>
          <Select
            value={nativeLanguage}
            onValueChange={(value) => setNativeLanguage(value as typeof nativeLanguage)}
          >
            <SelectTrigger className="w-40 h-8 text-xs shrink-0 border-[var(--st-input-border)] bg-[var(--st-input-bg)] text-[var(--st-input-text)]">
              <SelectValue placeholder="Select language" />
            </SelectTrigger>
            <SelectContent className="bg-[var(--st-card-bg)] border-[var(--st-card-border)]">
              {LANGUAGE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value} className="text-xs text-[var(--st-text-primary)] focus:bg-[var(--st-card-hover-bg)] focus:text-[var(--st-text-primary)]">
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg space-y-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium text-[var(--st-text-primary)]">Target Languages</h3>
            <p className="text-xs text-[var(--st-text-secondary)]">
              The Native Language will be translated into these Target Languages.
            </p>
          </div>
          <Select
            value=""
            onValueChange={handleAddLanguage}
            disabled={targetLanguages.length >= 8}
          >
            <SelectTrigger className="w-40 h-8 text-xs shrink-0 border-[var(--st-input-border)] bg-[var(--st-input-bg)] text-[var(--st-input-text)]">
              <SelectValue placeholder={targetLanguages.length >= 8 ? "Max 8 languages" : "Add language..."} />
            </SelectTrigger>
            <SelectContent className="bg-[var(--st-card-bg)] border-[var(--st-card-border)]">
              {availableTargetLanguages.length > 0 ? (
                availableTargetLanguages.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="text-xs text-[var(--st-text-primary)] focus:bg-[var(--st-card-hover-bg)] focus:text-[var(--st-text-primary)]">
                    {option.label}
                  </SelectItem>
                ))
              ) : (
                <div className="p-2 text-xs text-[var(--st-text-muted)] text-center">No more languages</div>
              )}
            </SelectContent>
          </Select>
        </div>

        {targetLanguages.length > 0 && (
          <div className="pt-2 flex flex-col gap-1">
            <p className="text-xs text-[var(--st-text-secondary)] mb-1">
              Drag to reorder priority:
            </p>
            <SortableLanguageList languages={targetLanguages} onChange={setTargetLanguages} />
          </div>
        )}
      </div>
    </div>
  )
}
