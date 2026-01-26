import { useEffect, type ReactElement } from 'react'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import Home from './pages/Home'
import { SettingsLayout } from './layouts/SettingsLayout'
import { GeneralSettings } from './pages/settings/GeneralSettings'
import { LanguageSettings } from './pages/settings/LanguageSettings'
import { ProcessSettings } from './pages/settings/ProcessSettings'
import { ProfileSettings } from './pages/settings/ProfileSettings'
import QuickInput from './pages/QuickInput'
import ReviewPanel from './pages/ReviewPanel'
import HistoryPanel from './pages/HistoryPanel'
import { useConfigStore } from './store/useConfigStore'
import { useStoreSync } from './hooks/useStoreSync'

function App(): ReactElement {
  const theme = useConfigStore((s) => s.theme)

  // Apply dark mode class to document
  useEffect(() => {
    const applyTheme = (isDark: boolean): void => {
      if (isDark) {
        document.documentElement.classList.add('dark')
      } else {
        document.documentElement.classList.remove('dark')
      }
    }

    if (theme === 'dark') {
      applyTheme(true)
      return undefined
    } else if (theme === 'light') {
      applyTheme(false)
      return undefined
    } else {
      // System preference
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      applyTheme(mediaQuery.matches)

      const handler = (e: MediaQueryListEvent): void => applyTheme(e.matches)
      mediaQuery.addEventListener('change', handler)
      return () => mediaQuery.removeEventListener('change', handler)
    }
  }, [theme])

  // Sync stores across windows
  useStoreSync()

  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/quick-input" element={<QuickInput />} />
        <Route path="/review-panel" element={<ReviewPanel />} />
        <Route path="/history-panel" element={<HistoryPanel />} />

        <Route path="/settings" element={<SettingsLayout />}>
          <Route index element={<Navigate to="general" replace />} />
          <Route path="general" element={<GeneralSettings />} />
          <Route path="language" element={<LanguageSettings />} />
          <Route path="process" element={<ProcessSettings />} />
          <Route path="profile" element={<ProfileSettings />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}

export default App
