import { type ReactElement } from 'react'
import { useAuth } from '../../contexts/AuthContext'

export const ProfileSettings = (): ReactElement => {
  const { user, signOut } = useAuth()

  const handleSignIn = () => {
    window.electronAPI.openLoginWindow()
  }

  const handleSignOut = async () => {
    await signOut()
  }

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-10 bg-[var(--st-header-bg)] backdrop-blur-md pt-1 pb-4 mb-2">
        <h2 className="text-2xl font-bold text-[var(--st-text-primary)]">Profile Settings</h2>
      </div>
      <div className="p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg space-y-4">
        {user ? (
          <div className="space-y-4">
            <div className="flex items-center space-x-4">
              <div className="h-12 w-12 rounded-full bg-[var(--st-badge-bg)] flex items-center justify-center text-[var(--st-text-primary)] font-bold text-lg border border-[var(--st-input-border)]">
                {user.email?.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-medium text-sm text-[var(--st-text-primary)]">{user.email}</p>
                <p className="text-xs text-[var(--st-text-secondary)]">Signed in via Supabase</p>
              </div>
            </div>

            <button
              onClick={handleSignOut}
              className="w-full px-4 py-2 border border-[var(--st-input-border)] text-[var(--st-text-primary)] rounded-md hover:bg-[var(--st-btn-secondary-hover)] text-xs font-medium transition-colors bg-[var(--st-btn-secondary-bg)]"
            >
              Sign Out
            </button>
          </div>
        ) : (
          <div className="text-center space-y-4 py-4">
            <p className="text-xs text-[var(--st-text-secondary)]">Sign in to unlock features.</p>
            <button
              onClick={handleSignIn}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs border border-[var(--st-input-border)] bg-[var(--st-input-bg)] hover:bg-[var(--st-card-hover-bg)] shadow-sm text-[var(--st-text-primary)] transition-colors font-medium"
            >
              Sign In to Risee
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
