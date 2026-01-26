import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'

interface ScrollbarProps {
  targetRef: React.RefObject<HTMLTextAreaElement | null>
  height: number
  className?: string
  dependency?: any
}

export function Scrollbar({
  targetRef,
  height,
  className,
  dependency
}: ScrollbarProps): ReactElement | null {
  const [thumbHeight, setThumbHeight] = useState(0)
  const [thumbTop, setThumbTop] = useState(0)
  const [visible, setVisible] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const startYRef = useRef(0)
  const startTopRef = useRef(0)
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Delay initialization slightly to ensure layout is settled
    const timer = setTimeout(() => {
      const el = targetRef.current
      const track = trackRef.current
      if (!el || !track) return

      const update = (): void => {
        const { clientHeight, scrollHeight, scrollTop } = el
        const { clientHeight: trackHeight } = track
        
        if (scrollHeight <= clientHeight + 1) {
          setVisible(false)
          return
        }
        setVisible(true)
        
        const scrollRatio = clientHeight / scrollHeight
        const tHeight = Math.max(20, trackHeight * scrollRatio)
        setThumbHeight(tHeight)

        const maxScrollTop = scrollHeight - clientHeight
        const maxThumbTop = trackHeight - tHeight
        const tTop = maxScrollTop > 0 ? (scrollTop / maxScrollTop) * maxThumbTop : 0
        setThumbTop(tTop)
      }

      update()
      const onResize = (): void => {
        update()
      }
      const prevOnScroll = el.onscroll
      el.onscroll = () => {
        update()
      }
      
      // Cleanup function attached to the element
      (el as any).__scrollbarCleanup = () => {
        el.onscroll = prevOnScroll
        window.removeEventListener('resize', onResize)
      }
      window.addEventListener('resize', onResize)
    }, 100)

    return () => {
      clearTimeout(timer)
      const el = targetRef.current
      if (el && typeof (el as any).__scrollbarCleanup === 'function') {
        (el as any).__scrollbarCleanup()
      }
    }
  }, [targetRef, height, dependency])

  useEffect(() => {
    const onMouseMove = (e: MouseEvent): void => {
      if (!isDragging || !targetRef.current || !trackRef.current) return
      e.preventDefault()
      const deltaY = e.clientY - startYRef.current
      const el = targetRef.current
      const track = trackRef.current
      
      const { scrollHeight, clientHeight } = el
      const { clientHeight: trackHeight } = track
      
      const maxThumbTop = trackHeight - thumbHeight
      const maxScrollTop = scrollHeight - clientHeight

      const newThumbTop = Math.max(0, Math.min(maxThumbTop, startTopRef.current + deltaY))
      const scrollProgress = newThumbTop / maxThumbTop
      el.scrollTop = scrollProgress * maxScrollTop
    }

    const onMouseUp = (): void => {
      setIsDragging(false)
    }

    if (isDragging) {
      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onMouseUp)
    }
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [isDragging, thumbHeight, targetRef])

  const onMouseDown = (e: React.MouseEvent): void => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
    startYRef.current = e.clientY
    startTopRef.current = thumbTop
  }

  return (
    <div 
      ref={trackRef}
      className={`absolute w-1 rounded-full z-30 ${className} ${visible ? 'bg-gray-200/50 dark:bg-gray-700/50' : 'bg-transparent pointer-events-none'}`}
    >
      <div
        style={{
          height: thumbHeight,
          transform: `translateY(${thumbTop}px)`,
          opacity: visible ? 1 : 0
        }}
        onMouseDown={onMouseDown}
        className={`w-full rounded-full bg-gray-300/50 dark:bg-gray-600/50 cursor-pointer hover:bg-gray-400/80 dark:hover:bg-gray-500/80 transition-colors ${isDragging ? 'bg-gray-500 dark:bg-gray-400' : ''}`}
      />
    </div>
  )
}
