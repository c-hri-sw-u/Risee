import { useState, useEffect, type ReactElement } from 'react'
import { Check, X, ExternalLink, RefreshCw } from 'lucide-react'
import { useConfigStore, type ThemeColor } from '../../store/useConfigStore'

const THEME_COLOR_OPTIONS: { value: ThemeColor; label: string }[] = [
  { value: 'monochrome', label: 'Black and White' }
]

export const GeneralSettings = (): ReactElement => {
  const { themeColor, setThemeColor, autoCopySelection, setAutoCopySelection } = useConfigStore()
  const [launchAtLogin, setLaunchAtLogin] = useState<boolean>(false)
  const [accessibilityGranted, setAccessibilityGranted] = useState<boolean>(false)
  const [checking, setChecking] = useState<boolean>(false)

  const checkAccessibility = async (): Promise<void> => {
    setChecking(true)
    try {
      // Don't prompt immediately, just check status
      const granted = await window.electronAPI.checkAccessibility(false)
      setAccessibilityGranted(granted)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    // Initial check
    window.electronAPI.getLaunchAtLogin().then(setLaunchAtLogin)
    checkAccessibility()

    // Check when window gains focus (e.g. user coming back from system settings)
    const onFocus = (): void => {
      checkAccessibility()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  const toggleLaunchAtLogin = async (): Promise<void> => {
    const newState = await window.electronAPI.setLaunchAtLogin(!launchAtLogin)
    setLaunchAtLogin(newState)
  }

  const openAccessibilitySettings = async (): Promise<void> => {
    await window.electronAPI.openAccessibilitySettings()
    // Optionally prompt user after opening settings? No, let the focus listener handle re-check
  }

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-10 bg-[var(--st-header-bg)] backdrop-blur-md pt-1 pb-4 mb-2">
        <h2 className="text-2xl font-bold text-[var(--st-text-primary)]">General Settings</h2>
      </div>

      {/* Launch at Login */}
      <div className="flex items-center justify-between p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium text-[var(--st-text-primary)]">Launch at Login</h3>
          <p className="text-xs text-[var(--st-text-secondary)]">
            Automatically start Risee when you log in
          </p>
        </div>
        <button
          onClick={toggleLaunchAtLogin}
          className={`w-9 h-5 rounded-full p-1 transition-colors duration-200 ease-in-out cursor-pointer ${launchAtLogin ? 'bg-[var(--st-toggle-bg-on)]' : 'bg-[var(--st-toggle-bg-off)]'
            }`}
        >
          <div
            className={`w-3 h-3 bg-[var(--st-toggle-handle)] rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${launchAtLogin ? 'translate-x-4' : 'translate-x-0'
              }`}
          />
        </button>
      </div>


      {/* Auto-Populate Input */}
      <div className="flex items-center justify-between p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium text-[var(--st-text-primary)]">Auto-Populate Input</h3>
          <p className="text-xs text-[var(--st-text-secondary)]">
            Automatically fill input from selection or clipboard
          </p>
        </div>
        <button
          onClick={() => setAutoCopySelection(!autoCopySelection)}
          className={`w-9 h-5 rounded-full p-1 transition-colors duration-200 ease-in-out cursor-pointer ${autoCopySelection ? 'bg-[var(--st-toggle-bg-on)]' : 'bg-[var(--st-toggle-bg-off)]'
            }`}
        >
          <div
            className={`w-3 h-3 bg-[var(--st-toggle-handle)] rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${autoCopySelection ? 'translate-x-4' : 'translate-x-0'
              }`}
          />
        </button>
      </div>

      {/* Theme Color */}
      <div className="p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg space-y-2">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium text-[var(--st-text-primary)]">Theme Color</h3>
          <p className="text-xs text-[var(--st-text-secondary)]">
            Choose the color scheme for Quick Input
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {THEME_COLOR_OPTIONS.map((option) => (
            <button
              key={option.value}
              onClick={() => setThemeColor(option.value)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${themeColor === option.value
                ? 'bg-[var(--st-btn-primary-bg)] text-[var(--st-btn-primary-text)]'
                : 'bg-[var(--st-input-bg)] text-[var(--st-text-primary)] border border-[var(--st-input-border)] hover:bg-[var(--st-btn-secondary-hover)]'
                }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Permissions */}
      <div className="p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium text-[var(--st-text-primary)]">Permissions</h3>
            <p className="text-xs text-[var(--st-text-secondary)]">
              Manage system permissions required for Risee features
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {/* Accessibility Row */}
          <div className="flex items-center justify-between p-3 bg-[var(--st-input-bg)] rounded-md border border-[var(--st-input-border)]">
            <div className="flex flex-col">
              <span className="font-medium text-sm text-[var(--st-text-primary)]">Accessibility Access</span>
              <span className="text-xs text-[var(--st-text-secondary)]">
                Required to read selected text from other apps
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${accessibilityGranted
                ? 'bg-[var(--st-badge-bg)] text-[var(--st-text-primary)]'
                : 'bg-[var(--st-badge-bg)] text-[var(--st-text-muted)]'
                }`}>
                {accessibilityGranted ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Granted</span>
                  </>
                ) : (
                  <>
                    <X className="w-3 h-3" />
                    <span>Not Granted</span>
                  </>
                )}
              </div>

              {!accessibilityGranted && (
                <button
                  onClick={openAccessibilitySettings}
                  className="flex items-center gap-1 px-2 py-1 bg-[var(--st-btn-primary-bg)] hover:bg-[var(--st-btn-primary-hover)] text-[var(--st-btn-primary-text)] text-xs rounded-md transition-colors shadow-sm"
                >
                  <span>Enable</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}

              <button
                onClick={checkAccessibility}
                disabled={checking}
                className="p-1 text-[var(--st-text-muted)] hover:text-[var(--st-text-primary)] transition-colors"
                title="Check again"
              >
                <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
