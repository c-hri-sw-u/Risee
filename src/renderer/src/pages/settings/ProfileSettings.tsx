import type { ReactElement } from 'react'

export const ProfileSettings = (): ReactElement => (
  <div className="space-y-3">
    <div className="sticky top-0 z-10 bg-[var(--st-header-bg)] backdrop-blur-md pt-1 pb-4 mb-2">
      <h2 className="text-2xl font-bold text-[var(--st-text-primary)]">Profile Settings</h2>
    </div>
    <div className="p-4 bg-[var(--st-card-bg)] border border-[var(--st-card-border)] rounded-lg">
      <p className="text-xs text-[var(--st-text-secondary)]">Profile configuration coming soon...</p>
    </div>
  </div>
)
