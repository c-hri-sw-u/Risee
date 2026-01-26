import { ReactElement, useMemo } from 'react'
import { ChevronLeft, ChevronRight, ChevronsRight } from 'lucide-react'
import { HistoryEntry } from '../store/useHistoryStore'

interface CalendarStripProps {
    activeDay: Date
    onDateSelect: (date: Date) => void
    entries: HistoryEntry[]
}

export function CalendarStrip({ activeDay, onDateSelect, entries }: CalendarStripProps): ReactElement {
    // Helpers for date manipulation
    const startOfDay = (date: Date) => {
        const d = new Date(date)
        d.setHours(0, 0, 0, 0)
        return d
    }

    const isSameDay = (d1: Date, d2: Date) => {
        return (
            d1.getFullYear() === d2.getFullYear() &&
            d1.getMonth() === d2.getMonth() &&
            d1.getDate() === d2.getDate()
        )
    }

    const isActiveDayToday = isSameDay(activeDay, new Date())

    // Calculate the 7-day window ending at activeDay
    const calendarDays = useMemo(() => {
        const days: Date[] = []
        // Add 6 previous days
        for (let i = 6; i >= 1; i--) {
            const d = new Date(activeDay)
            d.setDate(d.getDate() - i)
            days.push(d)
        }
        // Add active day
        days.push(new Date(activeDay))
        return days
    }, [activeDay])

    // Get current month name
    const monthDisplayName = activeDay.toLocaleString('en-US', { month: 'short' }).toUpperCase()

    // Find previous/next dates with records
    const { hasPrevious, hasNext, prevDate, nextDate } = useMemo(() => {
        const activeStart = startOfDay(activeDay)

        // Sort all unique dates from entries
        const datesWithRecords = Array.from(new Set(
            entries.map(e => startOfDay(new Date(e.createdAt)).getTime())
        )).sort((a, b) => a - b)

        let prev: Date | null = null
        let next: Date | null = null

        // Find closest date before active
        for (let i = datesWithRecords.length - 1; i >= 0; i--) {
            if (datesWithRecords[i] < activeStart.getTime()) {
                prev = new Date(datesWithRecords[i])
                break
            }
        }

        // Find closest date after active
        for (let i = 0; i < datesWithRecords.length; i++) {
            if (datesWithRecords[i] > activeStart.getTime()) {
                next = new Date(datesWithRecords[i])
                break
            }
        }

        return {
            hasPrevious: !!prev,
            hasNext: !!next,
            prevDate: prev,
            nextDate: next
        }
    }, [activeDay, entries])


    const handlePrevClick = () => {
        if (prevDate) onDateSelect(prevDate)
    }

    const handleNextClick = () => {
        if (nextDate) onDateSelect(nextDate)
    }

    const handleJumpToday = () => {
        onDateSelect(new Date())
    }

    return (
        <div className="flex align-center justify-center gap-1 w-full max-w-xl mx-auto px-4">
            
            {/* Calendar Strip */}
            <div className="rounded-full shadow-[0_0_6px_var(--hp-box-bg)] bg-[var(--hp-box-bg)] p-1.5 mt-1">
                <div className="flex items-center justify-between gap-1">
                    {calendarDays.map((date) => {
                        const isSelected = isSameDay(date, activeDay)
                        const isToday = isSameDay(date, new Date())

                        return (
                            <button
                                key={date.toISOString()}
                                onClick={() => onDateSelect(date)}
                                className={`flex flex-col items-center justify-center py-2 px-1 rounded-full transition-all min-w-[46px] ${isSelected
                                    ? 'bg-[var(--hp-tab-active-bg)] text-[var(--hp-bg)] shadow-[0_0_4px_var(--hp-tab-active-bg)]'
                                    : 'hover:bg-[var(--hp-card-active-bg)] hover:shadow-[0_0_6px_var(--hp-card-active-bg)] hover:border-[var(--hp-card-border)] text-[var(--hp-text-secondary)]'
                                    }`}
                            >
                                <span className={`text-[11px] font-semibold ${isSelected ? 'text-[var(--hp-bg)]' : 'text-[var(--hp-text-primary)]'}`}>
                                    {isToday ? 'Today' : date.getDate()}
                                </span>

                                {/* Optional dot for items if needed, adhering to swift logic simplified for now 
                                    Swift doesn't seem to show dots in the screenshot logic provided, but does pass recordCount.
                                    The logic "if recordCount > 0" is commented out in Swift file provided.
                                    So I will skip it too for clean look.
                                */}
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Header with Navigation */}
            <div className="flex items-center h-2 py-6 px-2">

                {/* <div className="flex-1" /> */}

                <div className="flex items-center gap-0.5">
                    <button
                        onClick={handlePrevClick}
                        disabled={!hasPrevious}
                        className={`p-1 rounded transition-colors ${hasPrevious
                            ? 'text-[var(--hp-text-secondary)] hover:text-[var(--hp-text-secondary)] hover:bg-[var(--hp-card-active-bg)]'
                            : 'text-[var(--hp-text-tertiary)] opacity-75 cursor-not-allowed'
                            }`}
                    >
                        <ChevronLeft size={10} strokeWidth={3} />
                    </button>

                    <span className="text-xs font-semibold text-[var(--hp-text-primary)] opacity-50 min-w-[30px] text-center">
                        {monthDisplayName}
                    </span>

                    <button
                        onClick={handleNextClick}
                        disabled={!hasNext}
                        className={`p-1 rounded transition-colors ${hasNext
                            ? 'text-[var(--hp-text-secondary)] hover:text-[var(--hp-text-primary)] hover:bg-[var(--hp-card-active-bg)]'
                            : 'text-[var(--hp-text-tertiary)] opacity-75 cursor-not-allowed'
                            }`}
                    >
                        <ChevronRight size={10} strokeWidth={3} />
                    </button>

                    {!isActiveDayToday && (
                        <button
                            onClick={handleJumpToday}
                            className="p-1 rounded text-[var(--hp-text-secondary)] hover:text-[var(--hp-text-primary)] hover:bg-[var(--hp-card-active-bg)]"
                            title="Jump to Today"
                        >
                            <ChevronsRight size={12} strokeWidth={3} />
                        </button>
                    )}
                </div>
            </div>

        </div>
    )
}
