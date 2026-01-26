import type { ReactElement } from 'react'

function Home(): ReactElement {
  const openSettings = (): void => {
    window.electronAPI.openSettingsWindow()
  }

  const quitApp = (): void => {
    window.electronAPI.quitApp()
  }

  const openHistory = (): void => {
    window.electronAPI.openHistoryWindow()
  }

  return (
    <div className="flex flex-col w-full h-full bg-transparent">
      {/* 
        Native macOS style container:
        - Transparent background (relies on window vibrancy)
        - Buttons have no border by default, only on hover (handled by native behavior usually, but here we simulate flat menu items)
      */}
      <div className="flex flex-col gap-0.5 px-1 py-1">
        <button
          onClick={openHistory}
          className="text-left px-3 py-1 text-[13px] rounded-[4px] hover:bg-[#007AFF] hover:text-white text-black dark:text-white transition-colors duration-0 font-medium leading-tight"
        >
          History
        </button>

        <button
          onClick={openSettings}
          className="text-left px-3 py-1 text-[13px] rounded-[4px] hover:bg-[#007AFF] hover:text-white text-black dark:text-white transition-colors duration-0 font-medium leading-tight"
        >
          Settings
        </button>

        <div className="h-[1px] bg-black/10 dark:bg-white/10 my-1 mx-3" />

        <button
          onClick={quitApp}
          className="text-left px-3 py-1 text-[13px] rounded-[4px] hover:bg-[#007AFF] hover:text-white text-black dark:text-white transition-colors duration-0 font-medium leading-tight"
        >
          Quit Risee
        </button>
      </div>
    </div>
  )
}

export default Home
