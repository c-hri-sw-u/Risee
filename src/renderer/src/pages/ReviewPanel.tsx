import { ReactElement, useState, useMemo, useEffect, useRef } from 'react'
import { useHistoryStore } from '../store/useHistoryStore'
import { useConfigStore } from '../store/useConfigStore'
import { useProcessStore } from '../store/useProcessStore'
import { detectLanguageByScript } from '../utils/languageUtils'
import { useTts } from '../hooks/useTts'
import { Volume2, Trash2 } from 'lucide-react'
import eyesClosed from '../assets/eyes_closed.png'
import eyesOpened from '../assets/eyes_opened.png'
const FONT_SIZE_CLASS = 'text-xs'

export default function ReviewPanel(): ReactElement {
  const {
    reviewPanelEntryLimit: entryLimit = 5,
    reviewPanelToolbarCollapsed: isToolbarCollapsed,
    reviewPanelSelectedProcessId,
    setReviewPanelEntryLimit: setEntryLimit,
    setReviewPanelToolbarCollapsed: setIsToolbarCollapsed,
    setReviewPanelSelectedProcessId
  } = useConfigStore()
  const [isHovered, setIsHovered] = useState(false)
  const [isMoveHovered, setIsMoveHovered] = useState(false)
  const history = useHistoryStore((state) => state.entries)
  const removeEntry = useHistoryStore((state) => state.removeEntry)
  const processThresholds = useHistoryStore((state) => state.processThresholds)
  const setProcessThreshold = useHistoryStore((state) => state.setProcessThreshold)
  const processes = useProcessStore((state) => state.processes)
  const nativeLanguage = useConfigStore((state) => state.nativeLanguage)
  const contentRef = useRef<HTMLDivElement>(null)
  const { handlePlayTts } = useTts()
  const isDragging = useRef(false)
  const hasMoved = useRef(false)
  const dragStartPos = useRef<{ x: number; y: number } | null>(null)
  const dragOffset = useRef<{ x: number; y: number } | null>(null)

  const [isLeftSide, setIsLeftSide] = useState(true)

  const checkIsLeftSide = (x: number): boolean => {
    // We assume the window width is relatively small compared to screen width.
    // Using the center of the screen as the dividing line.
    const screenWidth = window.screen.availWidth
    const screenLeft = (window.screen as any).availLeft || 0
    const screenCenter = screenLeft + screenWidth / 2

    // We can use the drag position (x) as the top-left of the window, 
    // or add half window width to check center-to-center. 
    // Since we don't track window width in state, checking "left side of window < center" is a simple approximation
    // that usually feels right for "sticking to left side".
    return x < screenCenter
  }

  useEffect(() => {
    // Initial check
    window.electronAPI.getReviewPanelPosition().then(([x]) => {
      setIsLeftSide(checkIsLeftSide(x))
    })

    const handleUp = (): void => {
      isDragging.current = false
      dragOffset.current = null
    }

    const handleMove = async (e: MouseEvent): Promise<void> => {
      if (!isDragging.current || !dragOffset.current || !dragStartPos.current) return

      const moveDist = Math.sqrt(
        Math.pow(e.screenX - dragStartPos.current.x, 2) + Math.pow(e.screenY - dragStartPos.current.y, 2)
      )

      if (moveDist > 3) {
        hasMoved.current = true
      }

      // Only move if we have moved enough to count as a drag, OR if we already started dragging
      if (hasMoved.current) {
        const newX = e.screenX - dragOffset.current.x
        const newY = e.screenY - dragOffset.current.y

        // Update side state immediately during drag
        setIsLeftSide(checkIsLeftSide(newX))

        await window.electronAPI.setReviewPanelPosition(newX, newY)
      }
    }

    window.addEventListener('mouseup', handleUp)
    window.addEventListener('mousemove', handleMove)

    return () => {
      window.removeEventListener('mouseup', handleUp)
      window.removeEventListener('mousemove', handleMove)
    }
  }, [])


  const uniqueProcesses = useMemo(() => {
    const processes = new Set(history.filter(item => !item.deletedAt).map((item) => item.processId).filter(Boolean))
    return Array.from(processes).sort()
  }, [history])

  const currentProcessId = useMemo(() => {
    if (reviewPanelSelectedProcessId && uniqueProcesses.includes(reviewPanelSelectedProcessId)) {
      return reviewPanelSelectedProcessId
    }
    if (uniqueProcesses.includes('translate')) return 'translate'
    return uniqueProcesses.length > 0 ? uniqueProcesses[0] : undefined
  }, [uniqueProcesses, reviewPanelSelectedProcessId])

  const currentThreshold = currentProcessId ? (processThresholds[currentProcessId] || 30) : 30


  const allEligibleHistory = useMemo(() => {
    return history.filter((item) => {
      // Exclude deleted items
      if (item.deletedAt) return false

      const threshold = currentProcessId ? (processThresholds[currentProcessId] || 30) : 30
      const isLengthEligible = item.input.length < threshold && item.output.length < threshold
      if (!currentProcessId) return isLengthEligible
      return isLengthEligible && item.processId === currentProcessId
    })
  }, [history, currentProcessId, processThresholds])

  const currentProcessIcon = useMemo(() => {
    if (!currentProcessId) return null
    const process = processes.find((p) => p.id === currentProcessId)
    return process ? process.icon : null
  }, [processes, currentProcessId])

  const currentProcessName = useMemo(() => {
    if (!currentProcessId) return 'None'
    const process = processes.find((p) => p.id === currentProcessId)
    return process ? process.name : currentProcessId
  }, [processes, currentProcessId])

  const filteredHistory = useMemo(() => {
    return allEligibleHistory.slice(0, entryLimit)
  }, [allEligibleHistory, entryLimit])

  useEffect(() => {
    if (!contentRef.current) return

    const updateHeight = (): void => {
      if (contentRef.current) {
        const height = contentRef.current.offsetHeight
        // Add vertical padding (py-4 = 32px) + buffer
        window.electronAPI.updateReviewPanelHeight(height + 40)
      }
    }

    const observer = new ResizeObserver(updateHeight)
    observer.observe(contentRef.current)

    // Initial update
    updateHeight()

    return () => observer.disconnect()
  }, [filteredHistory, isToolbarCollapsed]) // Re-run when history changes

  return (
    <div
      className="relative flex w-screen items-center rounded-2xl bg-transparent justify-center px-0 pb-0"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        opacity: isHovered && !isMoveHovered ? 0 : 1,
        transition: 'opacity 0.6s ease-in-out'
      }}
    >
      <div
        ref={contentRef}
        className="flex flex-col gap-1 rounded-xl bg-white/0 px-1.5 py-1.5 border border-[var(--rv-panel-border)] border-dashed w-full max-w-full justify-center mx-2"
      >
        {/* Toolbar */}
        <div className="flex flex-col justify-start w-full gap-1">
          {/* first row */}
          <div
            className="flex justify-start w-full gap-1 items-center"
            onMouseEnter={() => setIsMoveHovered(true)}
            onMouseLeave={() => setIsMoveHovered(false)}
          >
            {/* icon */}
            <div
              className={`flex items-center justify-center rounded-3xl mr-1 cursor-move select-none transition-transform active:scale-95 ${isToolbarCollapsed ? 'opacity-100' : ''}`}
              onMouseEnter={() => setIsMoveHovered(true)}
              onMouseLeave={() => setIsMoveHovered(false)}
              onMouseDown={async (e) => {
                isDragging.current = true
                hasMoved.current = false
                dragStartPos.current = { x: e.screenX, y: e.screenY }
                const [winX, winY] = await window.electronAPI.getReviewPanelPosition()
                dragOffset.current = {
                  x: e.screenX - winX,
                  y: e.screenY - winY
                }
              }}
              onClick={() => {
                if (!hasMoved.current) {
                  setIsToolbarCollapsed(!isToolbarCollapsed)
                }
              }}
            >
              <img
                src={isToolbarCollapsed ? eyesClosed : eyesOpened}
                alt="Toggle"
                className="w-5 h-5 object-contain pointer-events-none"
              />
            </div>

            {isToolbarCollapsed && (
              <span className="text-[10px] text-gray-400 py-1 px-2 rounded-full bg-black/20 text-white dark:text-black dark:bg-white/20 font-medium whitespace-nowrap select-none animate-in fade-in zoom-in duration-300">
                👈 Click to Unfold Toolbar
              </span>
            )}

            {/* process selector */}
            {!isToolbarCollapsed && (
              <div
                className="flex items-center justify-center rounded-full gap-0.5 text-[12px] font-medium shadow-[var(--rv-card-shadow)] select-none"
                onMouseEnter={() => setIsMoveHovered(true)}
                onMouseLeave={() => setIsMoveHovered(false)}
                style={{
                  color: 'var(--rv-pill-text-selected)',
                  background: 'var(--rv-pill-bg)',
                  border: '1px solid var(--rv-pill-border)'
                }}
              >
                {/* left arrow button */}
                <button
                  className={`flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium cursor-pointer select-none transition-colors hover:bg-[var(--rv-btn-bg-hover)]`}
                  onClick={() => {
                    const idx = currentProcessId ? uniqueProcesses.indexOf(currentProcessId) : 0
                    const prevIdx = (idx - 1 + uniqueProcesses.length) % uniqueProcesses.length
                    setReviewPanelSelectedProcessId(uniqueProcesses[prevIdx])
                  }}
                  style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                >
                  {'<'}
                </button>

                <span className="max-w-[100px] truncate flex items-center justify-center gap-1">
                  <span>{currentProcessIcon}</span>
                  <span className="truncate">{currentProcessName || 'None'}</span>
                </span>

                {/* right arrow button */}
                <button
                  className={`flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium cursor-pointer select-none transition-colors hover:bg-[var(--rv-btn-bg-hover)]`}
                  onClick={() => {
                    const idx = currentProcessId ? uniqueProcesses.indexOf(currentProcessId) : 0
                    const nextIdx = (idx + 1) % uniqueProcesses.length
                    setReviewPanelSelectedProcessId(uniqueProcesses[nextIdx])
                  }}
                  style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                >
                  {'>'}
                </button>
              </div>
            )}

          </div>

          {/* second row */}
          {!isToolbarCollapsed && (
            <div
              className="flex justify-start w-full gap-1"
              onMouseEnter={() => setIsMoveHovered(true)}
              onMouseLeave={() => setIsMoveHovered(false)}
            >
              {/* number of entries */}
              <div
                className="flex items-center justify-center rounded-full gap-0.5 text-[12px] font-medium shadow-[var(--rv-card-shadow)] select-none"
                onMouseEnter={() => setIsMoveHovered(true)}
                onMouseLeave={() => setIsMoveHovered(false)}
                style={{
                  color: 'var(--rv-pill-text-selected)',
                  background: 'var(--rv-pill-bg)',
                  border: '1px solid var(--rv-pill-border)'
                }}
              >
                {/* add a minus button */}
                <button
                  className={`flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium cursor-pointer select-none transition-colors ${entryLimit <= 1 ? 'opacity-20 cursor-not-allowed' : 'hover:bg-[var(--rv-btn-bg-hover)]'}`}
                  onClick={() => {
                    // Determine the effective maximum we are currently at (in case history length changed effectively reducing available items below limit)
                    const effectiveCurrent = Math.min(entryLimit, allEligibleHistory.length)
                    setEntryLimit(Math.max(1, effectiveCurrent - 1))
                  }}
                  style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                >
                  -
                </button>

                👁️ {filteredHistory.length}

                {/* add a plus button */}
                <button
                  className={`flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium cursor-pointer select-none transition-colors ${entryLimit >= allEligibleHistory.length ? 'opacity-20 cursor-not-allowed' : 'hover:bg-[var(--rv-btn-bg-hover)]'}`}
                  onClick={() => {
                    if (entryLimit < allEligibleHistory.length) {
                      setEntryLimit(entryLimit + 1)
                    }
                  }}
                  style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                >
                  +
                </button>
              </div>


              {/* threshold */}
              <div
                className="flex items-center justify-center rounded-full gap-0.5 text-[12px] font-medium shadow-[var(--rv-card-shadow)] select-none"
                onMouseEnter={() => setIsMoveHovered(true)}
                onMouseLeave={() => setIsMoveHovered(false)}
                style={{
                  color: 'var(--rv-pill-text-selected)',
                  background: 'var(--rv-pill-bg)',
                  border: '1px solid var(--rv-pill-border)'
                }}
              >
                {/* minus button */}
                <button
                  className={`flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium cursor-pointer select-none transition-colors ${currentThreshold <= 10 ? 'opacity-20 cursor-not-allowed' : 'hover:bg-[var(--rv-btn-bg-hover)]'}`}
                  onClick={() => {
                    if (currentProcessId) {
                      const newThreshold = Math.max(10, currentThreshold - 10)
                      setProcessThreshold(currentProcessId, newThreshold)
                    }
                  }}
                  style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                >
                  -
                </button>

                🚧 {currentThreshold}

                {/* plus button */}
                <button
                  className={`flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium cursor-pointer select-none transition-colors hover:bg-[var(--rv-btn-bg-hover)]`}
                  onClick={() => {
                    if (currentProcessId) {
                      const newThreshold = currentThreshold + 10
                      setProcessThreshold(currentProcessId, newThreshold)
                    }
                  }}
                  style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                >
                  +
                </button>
              </div>
            </div>
          )}

          {/* third row */}
          {!isToolbarCollapsed && (
            <div
              className="flex justify-between w-full gap-1"
              onMouseEnter={() => setIsMoveHovered(true)}
              onMouseLeave={() => setIsMoveHovered(false)}
            >
              {/* History Button (Left) */}
              <button
                className="flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium shadow-[var(--rv-card-shadow)] cursor-pointer select-none transition-colors hover:bg-[var(--rv-btn-bg-hover)] text-[var(--rv-pill-text-selected)] bg-[var(--rv-pill-bg)] border border-[var(--rv-pill-border)]"
                onClick={() => window.electronAPI.openHistoryWindow()}
                style={{
                  ...({ WebkitAppRegion: 'no-drag' } as any)
                }}
              >
                🕑 History
              </button>

              {/* Settings Button (Right) */}
              <button
                className="flex items-center justify-center rounded-full px-2 py-0.5 text-[12px] font-medium shadow-[var(--rv-card-shadow)] cursor-pointer select-none transition-colors hover:bg-[var(--rv-btn-bg-hover)] text-[var(--rv-pill-text-selected)] bg-[var(--rv-pill-bg)] border border-[var(--rv-pill-border)]"
                onClick={() => window.electronAPI.openSettingsWindow()}
                style={{
                  ...({ WebkitAppRegion: 'no-drag' } as any)
                }}
              >
                ⚙️ Settings
              </button>
            </div>
          )}

        </div>


        {filteredHistory.length > 0 ? (
          filteredHistory.map((item, index) => {
            const inputLang = item.inputLanguage || detectLanguageByScript(item.input)
            const outputLang = item.outputLanguage || detectLanguageByScript(item.output)

            return (
              <div key={item.id} className={`flex flex-col justify-center ${FONT_SIZE_CLASS} gap-0 rounded-lg bg-transparent ${isLeftSide ? 'items-start' : 'items-end'} group`}>
                <div className={`flex items-start w-full ${isLeftSide ? 'flex-row' : 'flex-row-reverse'}`}>
                  <div
                    className="flex items-start relative overflow-hidden text-[var(--rv-card-text)] bg-[var(--rv-card-bg)] rounded px-1.5 py-1 font-medium w-fit group/text cursor-pointer"
                    style={{
                      boxShadow: 'var(--rv-card-shadow)',
                    }}
                    title={item.input}
                    onMouseEnter={nativeLanguage === inputLang ? () => setIsMoveHovered(true) : undefined}
                    onMouseLeave={nativeLanguage === inputLang ? () => setIsMoveHovered(false) : undefined}
                  >
                    {/* Blur Layer */}
                    {nativeLanguage === inputLang && (
                      <div className="absolute inset-0 z-10 backdrop-blur-sm bg-[var(--rv-blur-layer)] transition-opacity duration-200 opacity-100 group-hover/text:opacity-0" />
                    )}
                    <span className="mr-1 pt-[3px] font-medium text-[var(--rv-index-text)] text-[8px] relative z-20">
                      {index + 1}
                    </span>
                    {item.input}
                  </div>
                  <button
                    className="flex items-center justify-center p-1.5 bg-[var(--rv-action-btn-bg)] shadow-[var(--rv-card-shadow)] rounded cursor-pointer text-[var(--rv-action-btn-text)] hover:transition-colors hover:bg-[var(--rv-btn-bg-hover)]"
                    onMouseEnter={() => setIsMoveHovered(true)}
                    onMouseLeave={() => setIsMoveHovered(false)}
                    onClick={() => handlePlayTts(item.input, (item.inputLanguage || 'en') as any)}
                    style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                  >
                    <Volume2 size={12} />
                  </button>
                  <button
                    className="flex items-center justify-center p-1.5 bg-[var(--rv-action-btn-bg-secondary)] shadow-[var(--rv-card-shadow)] rounded cursor-pointer text-[var(--rv-action-btn-text)] hover:transition-colors hover:bg-[var(--rv-btn-bg-hover)]"
                    onMouseEnter={() => setIsMoveHovered(true)}
                    onMouseLeave={() => setIsMoveHovered(false)}
                    onClick={() => removeEntry(item.id)}
                    style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                <div className={`flex items-start w-full ${isLeftSide ? 'flex-row' : 'flex-row-reverse'}`}>
                  <div
                    className="flex items-start relative overflow-hidden text-[var(--rv-card-text)] bg-[var(--rv-card-bg)] rounded px-1.5 py-1 font-medium w-fit group/text cursor-pointer"
                    style={{
                      boxShadow: 'var(--rv-card-shadow)',
                    }}
                    title={item.output}
                    onMouseEnter={nativeLanguage === outputLang ? () => setIsMoveHovered(true) : undefined}
                    onMouseLeave={nativeLanguage === outputLang ? () => setIsMoveHovered(false) : undefined}
                  >
                    {/* Blur Layer */}
                    {nativeLanguage === outputLang && (
                      <div className="absolute inset-0 z-10 backdrop-blur-sm bg-[var(--rv-blur-layer)] transition-opacity duration-200 opacity-100 group-hover/text:opacity-0" />
                    )}
                    <span className="mr-1 pt-[3px] font-medium text-[var(--rv-index-text)] text-[8px] relative z-20">
                      {index + 1}
                    </span>

                    {item.output}
                  </div>
                  <button
                    className="flex items-center justify-center p-1.5 bg-[var(--rv-action-btn-bg)] shadow-[var(--rv-card-shadow)] rounded cursor-pointer text-[var(--rv-action-btn-text)] hover:transition-colors hover:bg-[var(--rv-btn-bg-hover)]"
                    onMouseEnter={() => setIsMoveHovered(true)}
                    onMouseLeave={() => setIsMoveHovered(false)}
                    onClick={() => handlePlayTts(item.output, (item.outputLanguage || 'en') as any)}
                    style={{ ...({ WebkitAppRegion: 'no-drag' } as any) }}
                  >
                    <Volume2 size={12} />
                  </button>
                </div>
              </div>
            )
          })
        ) : (
          <div className={`text-gray-400 ${FONT_SIZE_CLASS} text-center py-2`}>No recent short history</div>
        )}
      </div>
    </div >
  )
}
