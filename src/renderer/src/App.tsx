import { useEffect, type ReactElement } from 'react'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import LoginPage from './pages/LoginPage'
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
import { useHistoryStore } from './store/useHistoryStore'
import { useStoreSync } from './hooks/useStoreSync'
import { useHistorySync } from './hooks/useHistorySync'
import { useProcessSync } from './hooks/useProcessSync'

function SyncProviders() {
  useHistorySync()
  useProcessSync()
  return null
}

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

  // Cleanup trash
  useEffect(() => {
    useHistoryStore.getState().cleanupTrash()
  }, [])

  useEffect(() => {
    // Handle deep links (e.g. from Google OAuth)
    const unsubscribe = window.electronAPI?.onDeepLink((url) => {
      console.log('[App] Received deep link:', url)
      // Check for access_token in the URL.
      // Supabase often sends it as #access_token=...
      if (url.includes('access_token')) {
        // We need to pass this to the auth context or explicitly handled by supabase.auth.
        // Since `supabase.auth.startAutoRefresh` might rely on local storage, 
        // we can try to extract and set session.

        // However, a simpler way for the "Implicit Grant" flow is:
        // The URL looks like: risee://login-callback#access_token=...&refresh_token=...
        // We can replace the current window hash with this, so the library can pick it up?
        // OR we parse it manually.

        // Let's first log it and try to use `getSessionFromUrl`.
        // But `getSessionFromUrl` is internal or we need to construct it.

        // The official supabase-js way for Electron usually involves `auth.setSession`
        // if you have the refresh_token.

        // For now, let's just log. The AuthProvider might need to be aware.
        // But actually, if we redirect to a specific route, that might be better?

        // Simplest approach:
        // Extract the hash part
        const hashIndex = url.indexOf('#')
        if (hashIndex !== -1) {
          const hash = url.substring(hashIndex)
          // We can't easily change the window.location.hash without triggering router?
          // Actually, if we just navigate to /login with that hash?

          // Let's store it in localStorage? No, supabase storage.

          // Let's try to notify the Auth flow.
          // We'll dispatch a custom event that AuthContext can listen to, or updated supabase client.

          // For now, let's try to construct a dummy URL for supabase to process?
          // `supabase.auth.getSession()` automatically checks URL? Not in Electron/Node environment usually.

          // Let's trigger a custom event that we can listen to in AuthContext or just here.
          const params = new URLSearchParams(hash.substring(1)) // remove #
          const accessToken = params.get('access_token')
          const refreshToken = params.get('refresh_token')

          if (accessToken && refreshToken) {
            import('./lib/supabase').then(({ supabase }) => {
              supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken
              }).then(({ data, error }) => {
                console.log('[App] setSession result:', data, error)
                if (!error) {
                  // Close login window if appropriate, or navigate home
                  // window.electronAPI.openSettingsWindow() // example
                }
              })
            })
          }
        }
      }
    })
    return () => unsubscribe && unsubscribe()
  }, [])

  return (
    <AuthProvider>
      <SyncProviders />
      <HashRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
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
    </AuthProvider>
  )
}

export default App
