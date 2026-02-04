import { useEffect, type CSSProperties, type ReactElement } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Settings2, Globe, ToolCase, PersonStanding } from 'lucide-react'
import { clsx } from 'clsx'
import icon from '../assets/icon.png'

export const SettingsLayout = (): ReactElement => {
  const location = useLocation()

  const dragStyle = { WebkitAppRegion: 'drag' } as CSSProperties
  const noDragStyle = { WebkitAppRegion: 'no-drag' } as CSSProperties
  const trafficLightDiameter = 14.3
  const trafficLightStyle = {
    width: trafficLightDiameter,
    height: trafficLightDiameter
  } as CSSProperties

  const navItems = [
    { path: '/settings/general', icon: Settings2, label: 'General' },
    { path: '/settings/language', icon: Globe, label: 'Language' },
    { path: '/settings/process', icon: ToolCase, label: 'Actions' },
    { path: '/settings/profile', icon: PersonStanding, label: 'Profile' }
  ]

  const navigate = useNavigate()

  useEffect(() => {
    const removeListener = window.electronAPI.onNavigateTo((path) => {
      navigate(path)
    })
    return () => {
      removeListener()
    }
  }, [navigate])

  return (
    <div
      className="flex h-screen bg-[var(--st-window-bg)] backdrop-[var(--st-window-backdrop)] p-1.5 gap-1.5 rounded-[20px] overflow-hidden"
      style={dragStyle}
    >
      {/* Sidebar Card */}
      <div
        className="min-w-[150px] bg-[var(--st-sidebar-bg)] rounded-2xl border border-[var(--st-sidebar-border)] flex flex-col shadow-[var(--st-sidebar-shadow)] backdrop-blur-md"
        style={noDragStyle}
      >
        {/* Custom Traffic Lights */}
        <div className="h-8 flex items-center px-2 mb-2 gap-2.5" style={dragStyle}>
          <div
            className="rounded-full bg-[#FF5F57] hover:bg-[#FF5F57]/80 cursor-pointer shadow-sm border border-black/5"
            onClick={() => window.electronAPI.closeSettingsWindow()}
            style={{ ...noDragStyle, ...trafficLightStyle }}
          />
          <div
            className="rounded-full bg-[#FEBC2E] hover:bg-[#FEBC2E]/80 cursor-pointer shadow-sm border border-black/5"
            onClick={() => window.electronAPI.minimizeSettingsWindow()}
            style={{ ...noDragStyle, ...trafficLightStyle }}
          />
          <div
            className="rounded-full bg-[#28C840] hover:bg-[#28C840]/80 cursor-pointer shadow-sm border border-black/5"
            onClick={() => window.electronAPI.maximizeSettingsWindow()}
            style={{ ...noDragStyle, ...trafficLightStyle }}
          />
        </div>

        <nav className="flex-1 px-2 pb-2 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path
            return (
              <Link
                key={item.path}
                to={item.path}
                className={clsx(
                  'flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-all duration-200',
                  isActive
                    ? 'bg-[var(--st-nav-item-bg-active)] text-[var(--st-nav-item-text-active)] font-medium'
                    : 'text-[var(--st-nav-item-text)] hover:bg-[var(--st-nav-item-bg-hover)] hover:text-[var(--st-nav-item-text-hover)]'
                )}
                style={noDragStyle}
              >
                <item.icon size={18} strokeWidth={2} />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Content Area Card */}
      <div
        className="flex-1 overflow-hidden flex flex-col"
        style={noDragStyle}
      >
        <div className="h-8 flex items-center" style={dragStyle}>

          {/* Title Content */}
          <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2" style={noDragStyle}>
            <img src={icon} alt="Risee" className="w-5 h-5 object-contain titlebar-icon" />
            <span className="text-sm font-medium text-[var(--hp-text-primary)] opacity-90">Risee</span>
          </div>

          <button
            onClick={() => window.electronAPI.openHistoryWindow()}
            className="ml-auto mr-2 px-2 py-0.5 cursor-pointer rounded-md 
            bg-black/3 hover:bg-black/5 active:bg-black/10 transition-colors 
            dark:bg-white/5 dark:hover:bg-white/10 dark:active:bg-white/20
            text-xs font-medium text-[var(--st-nav-item-text)] flex items-center gap-1.5"
            style={noDragStyle}
          >
            <span>Open History</span>
            <span className="text-sm">🕒</span>
          </button>
        </div>
        <div className="flex-1 overflow-auto px-8 ">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
