import { useEffect, useRef, useState, useLayoutEffect, useMemo } from 'react'
import type { ReactElement } from 'react'
import { Check, Copy, Settings, Volume2 } from 'lucide-react'
import { useProcessStore } from '../store/useProcessStore'
import { useServiceStore } from '../store/useServiceStore'
import { useConfigStore } from '../store/useConfigStore'
import { useHistoryStore } from '../store/useHistoryStore'

import { callLLM } from '../services/llm'
import { LANGUAGE_OPTIONS, LanguageValue } from '../types/language'
import { useTts } from '../hooks/useTts'
import { useStoreSync } from '../hooks/useStoreSync'
import { estimateTextWidth, detectLanguageByScript } from '../utils/languageUtils'
import { buildTranslationMessages } from '../utils/promptUtils'
import { Scrollbar } from '../components/ui/Scrollbar'

const TEXT_OFFSET = 23
const LANGUAGE_TEXT_OFFSET = 57 // 18 + 30
const CAPSULE_GAP = 5

const PIN_GAP = 10
const TOOL_GAP = 24

const BASE_INSTRUCTION_AFTER_DRAG_GAP = 108

const PIN_CAPSULE_ID = '__pin__'
const DRAG_CAPSULE_ID = '__drag__'
const CLOSE_CAPSULE_ID = '__close__'
const EDIT_CAPSULE_ID = '__edit__'
const INSTRUCTION_CAPSULE_ID = '__instruction__'
const TOOL_IDS = [PIN_CAPSULE_ID, DRAG_CAPSULE_ID, CLOSE_CAPSULE_ID, EDIT_CAPSULE_ID]

const START_MARKER_LEAD = 8
const BOARD_OFFSET = 6
const BOARD_OUTPUT_EXTRA = 6

const CAPSULE_HEIGHT = 24
const CAPSULE_PADDING_X = 12
const CAPSULE_TEXT_CLASS = 'text-[12px] font-medium'
const CAPSULE_TEXT_DY = 1
const CAPSULE_BOARD_HEIGHT = CAPSULE_HEIGHT + 10

const OUTPUT_GAP = 1
const CAPSULE_EPS = 0.5
const MAX_INPUT_HEIGHT = 106
const FRAME_WIDTH = 376

const CONTAINER_PADDING_Y = 84
const CONTAINER_EXTRA_HEIGHT = CONTAINER_PADDING_Y * 2

export default function QuickInput(): ReactElement {
  const { processes } = useProcessStore()
  const { services, activeServiceId, hasHydrated: hasHydratedServices, setActiveService } =
    useServiceStore()
  const { nativeLanguage, targetLanguages } = useConfigStore()
  const addHistoryEntry = useHistoryStore((state) => state.addEntry)
  const updateHistoryEntry = useHistoryStore((state) => state.updateEntry)
  const [value, setValue] = useState('')
  const [outputValue, setOutputValue] = useState('')
  const [placeholder, setPlaceholder] = useState('Input text and press Return')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const outputTextareaRef = useRef<HTMLTextAreaElement>(null)
  const lastValidLanguageValueRef = useRef<string | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const [languagePage, setLanguagePage] = useState(0)
  const [processPage, setProcessPage] = useState(0)
  const [inputHeight, setInputHeight] = useState(40)
  const [outputHeight, setOutputHeight] = useState(0)
  const pathRef = useRef<SVGPathElement>(null)
  const textRefs = useRef<Array<SVGTextElement | null>>([])
  const [textWidths, setTextWidths] = useState<number[]>([])
  const languageTextRefs = useRef<Array<SVGTextElement | null>>([])
  const [languageTextWidths, setLanguageTextWidths] = useState<number[]>([])
  const [segments, setSegments] = useState<
    {
      id: string
      label: string
      dashLength: number
      dashOffset: number
      textOffset: number
      layout?: {
        x: number
        y: number
        angle: number
      }
    }[]
  >([])
  const [languageSegments, setLanguageSegments] = useState<
    {
      value: string
      label: string
      isNative: boolean
      flipX: boolean
      textPathId: 'language-path' | 'language-path-reversed'
      dashParts: {
        dashLength: number
        dashOffset: number
      }[]
      textParts: {
        text: string
        startOffset: number
      }[]
      layout: {
        x: number
        y: number
      }
    }[]
  >([])
  const [startMarker, setStartMarker] = useState<{
    x: number
    y: number
    angle: number
  } | null>(null)
  const [languageStartMarker, setLanguageStartMarker] = useState<{
    x: number
    y: number
    angle: number
  } | null>(null)
  const [pathLength, setPathLength] = useState(0)
  const [languagePathLength, setLanguagePathLength] = useState(0)
  const languagePathRef = useRef<SVGPathElement>(null)
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null)
  const [activeProcessId, setActiveProcessId] = useState<string | null>(null)
  const [selectionLayer, setSelectionLayer] = useState<'process' | 'language'>('process')
  const [selectedLanguageValue, setSelectedLanguageValue] = useState<string | null>(null)
  const [activeLanguageValue, setActiveLanguageValue] = useState<LanguageValue | null>(null)

  const [selectedOutputLanguage, setSelectedOutputLanguage] = useState<LanguageValue | null>(
    nativeLanguage
  )
  const [dragLayout, setDragLayout] = useState<{
    x: number
    y: number
    width: number
    height: number
    angle: number
  } | null>(null)
  const [isPinned, setIsPinned] = useState(false)
  const [isInputCopied, setIsInputCopied] = useState(false)
  const [isOutputCopied, setIsOutputCopied] = useState(false)
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(null)
  const segmentsRef = useRef(segments)

  // Use TTS hook
  const { isTtsLoading, isTtsInputLoading, handlePlayTts, handlePlayInputTts } = useTts()

  // Sync stores across windows
  useStoreSync()

  const pageSize = useMemo(() => {
    return targetLanguages.length + 1
  }, [targetLanguages.length])

  const PROCESS_PAGE_SIZE = 3

  const processPageCount = useMemo(() => {
    if (processes.length <= PROCESS_PAGE_SIZE) return 1
    return Math.ceil(processes.length / PROCESS_PAGE_SIZE)
  }, [processes.length])

  useEffect(() => {
    setProcessPage((prev) => {
      if (processPageCount <= 0) return 0
      return Math.min(prev, processPageCount - 1)
    })
  }, [processPageCount])

  const goPrevProcessPage = (): void => {
    if (processPageCount <= 1) return
    setProcessPage((prev) => (prev - 1 + processPageCount) % processPageCount)
    // After page change, selection will be updated by useEffect
  }

  const goNextProcessPage = (): void => {
    if (processPageCount <= 1) return
    setProcessPage((prev) => (prev + 1) % processPageCount)
    // After page change, selection will be updated by useEffect
  }

  // Detect language from input text
  const detectedInputLanguage = useMemo(() => {
    if (!value.trim()) return null
    return detectLanguageByScript(value)
  }, [value])

  // Check if input appears to be in native language
  const inputIsNativeLanguage = useMemo(() => {
    if (!detectedInputLanguage) return false
    return detectedInputLanguage === nativeLanguage
  }, [detectedInputLanguage, nativeLanguage])

  const pinnedLanguages = useMemo(() => {
    // If input is detected as native language, put target languages first
    if (inputIsNativeLanguage) {
      return [...targetLanguages, nativeLanguage]
    }
    // Default: native language first, then targets
    return [nativeLanguage, ...targetLanguages]
  }, [nativeLanguage, targetLanguages, inputIsNativeLanguage])

  const remainingLanguages = useMemo(() => {
    const pinnedSet = new Set(pinnedLanguages)
    return LANGUAGE_OPTIONS.map((o) => o.value).filter((v) => !pinnedSet.has(v))
  }, [pinnedLanguages])

  const languagePageCount = useMemo(() => {
    if (pageSize <= 0) return 1
    if (remainingLanguages.length <= 0) return 1
    return 1 + Math.ceil(remainingLanguages.length / pageSize)
  }, [pageSize, remainingLanguages.length])

  useEffect(() => {
    setLanguagePage((prev) => {
      if (languagePageCount <= 0) return 0
      return Math.min(prev, languagePageCount - 1)
    })
  }, [languagePageCount])

  const pageLanguages = useMemo(() => {
    const clampPage = ((languagePage % languagePageCount) + languagePageCount) % languagePageCount

    if (clampPage === 0) {
      const next: typeof pinnedLanguages = []
      const used = new Set<string>()
      for (const v of pinnedLanguages) {
        if (used.has(v)) continue
        next.push(v)
        used.add(v)
      }
      return next
    }

    const start = (clampPage - 1) * pageSize
    return remainingLanguages.slice(start, start + pageSize)
  }, [languagePage, languagePageCount, pageSize, pinnedLanguages, remainingLanguages])

  const ringLanguageOptions = useMemo(() => {
    const base = pageLanguages.map((value) => {
      const label = LANGUAGE_OPTIONS.find((o) => o.value === value)?.label ?? value
      return { value, label, isNative: value === nativeLanguage, flipX: false }
    })

    const editItem = { value: '__language_edit__', label: '⚙', isNative: false, flipX: false }

    if (languagePageCount <= 1) return [...base, editItem]

    const pageLabel = `${languagePage + 1}/${languagePageCount}`
    return [
      ...base,
      { value: '__page_prev__', label: '←', isNative: false, flipX: false },
      { value: '__page_home__', label: `↺ ${pageLabel}`, isNative: false, flipX: false },
      { value: '__page_next__', label: '→', isNative: false, flipX: false },
      { value: '__language_edit__', label: '⚙', isNative: false, flipX: false }
    ]
  }, [nativeLanguage, pageLanguages, languagePageCount, languagePage])

  const goPrevTargetLanguage = (): void => {
    if (languagePageCount <= 1) return
    setLanguagePage((prev) => (prev - 1 + languagePageCount) % languagePageCount)
  }

  const goNextTargetLanguage = (): void => {
    if (languagePageCount <= 1) return
    setLanguagePage((prev) => (prev + 1) % languagePageCount)
  }

  useEffect(() => {
    // When language page changes, select the first item
    if (selectionLayer === 'language') {
      const firstItem = ringLanguageOptions[0]
      if (firstItem) {
        setSelectedLanguageValue(firstItem.value)
      }
    }
  }, [languagePage, ringLanguageOptions, selectionLayer])

  const runProcess = async (processId: string, language: string): Promise<void> => {
    // Cancel previous request if it exists
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }

    if (!value.trim()) return

    const process = processes.find((p) => p.id === processId)
    if (!process) return
    setCurrentHistoryId(null)
    setOutputValue('Processing...')

    // Create new controller for this request
    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      if (!hasHydratedServices && services.length === 0) {
        setOutputValue('Loading services...')
        return
      }

      const defaultServiceId = process.defaultServiceId ?? null
      const activeId = activeServiceId ?? null

      const serviceFromDefault = defaultServiceId
        ? services.find((s) => s.id === defaultServiceId)
        : undefined
      const serviceFromActive = activeId ? services.find((s) => s.id === activeId) : undefined

      const service = serviceFromDefault ?? serviceFromActive ?? services[0]

      if (!service) {
        setOutputValue('Error: No service configured. Please add one in Settings → Services.')
        return
      }

      const activeValid = activeId ? Boolean(serviceFromActive) : false
      if (!activeValid) {
        setActiveService(service.id)
      }

      const messages = buildTranslationMessages(process.prompt, value, language)

      // Pass the signal to callLLM
      const response = await callLLM(service, messages, controller.signal)

      if (controller.signal.aborted) {
        return
      }

      if (response.error) {
        setOutputValue(`Error: ${response.error.message}`)
      } else {
        const nextOutput = response.content?.trim() ?? ''
        setOutputValue(nextOutput)
        if (process.addToHistory && nextOutput) {
          const newId = addHistoryEntry({
            processId: process.id,
            input: value.trim(),
            output: nextOutput,
            inputLanguage: detectedInputLanguage ?? undefined,
            outputLanguage: language
          })
          setCurrentHistoryId(newId)
        }
      }
    } catch (err: any) {
      // Ignore if this specific request was aborted
      if (controller.signal.aborted) {
        return
      }
      // Also check error name/message just in case
      if (err.name === 'AbortError' || err.message?.includes('aborted')) {
        return
      }
      console.error('QuickInput Processing Error:', err)
    } finally {
      // Only set isProcessing to false if this is still the active controller
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }
    }
  }

  const handleProcessClick = (processId: string): void => {
    // Allow clicking even if processing to switch/restart
    // if (isProcessing) return

    // Ensure input has focus after click
    if (textareaRef.current) {
      textareaRef.current.focus()
    }

    if (processId === '__process_page_prev__') {
      goPrevProcessPage()
      return
    }
    if (processId === '__process_page_next__') {
      goNextProcessPage()
      return
    }
    if (processId === '__process_page_home__') {
      setProcessPage(0)
      return
    }
    if (processId === PIN_CAPSULE_ID) {
      console.log('Pin clicked. Current:', isPinned)
      const nextPinned = !isPinned
      setIsPinned(nextPinned)
      try {
        window.electronAPI.setQuickInputPin(nextPinned)
      } catch (e) {
        console.error('Failed to set pin via IPC:', e)
      }
      return
    }
    if (processId === CLOSE_CAPSULE_ID) {
      window.electronAPI.hideQuickInput()
      return
    }
    if (processId === EDIT_CAPSULE_ID) {
      window.electronAPI.openSettingsWindow('process')
      return
    }
    if (processId === INSTRUCTION_CAPSULE_ID) return
    setSelectedProcessId(processId)
    setActiveProcessId(processId)
    setSelectionLayer('language')
    setSelectedLanguageValue(null)
    setActiveLanguageValue(null)
  }

  const handleLanguageClick = (
    languageValue: string,
    options?: { processId?: string; activateProcess?: boolean }
  ): void => {
    if (languageValue === '__page_prev__') {
      goPrevTargetLanguage()
      return
    }
    if (languageValue === '__page_next__') {
      goNextTargetLanguage()
      return
    }
    if (languageValue === '__language_edit__') {
      window.electronAPI.openSettingsWindow('language')
      return
    }
    if (languageValue === '__page_home__') {
      setLanguagePage(0)
      return
    }
    const processId = options?.processId ?? selectedProcessId ?? activeProcessId
    if (!processId) return
    const typedValue = languageValue as LanguageValue
    setSelectedOutputLanguage(typedValue)
    setSelectedLanguageValue(languageValue)
    setActiveLanguageValue(typedValue)
    if (options?.activateProcess) {
      setSelectedProcessId(processId)
      setActiveProcessId(processId)
    }
    setSelectionLayer('language')
    runProcess(processId, languageValue)
  }

  useEffect(() => {
    segmentsRef.current = segments
  }, [segments])

  useEffect(() => {
    if (selectionLayer !== 'language') return
    if (languageSegments.length <= 0) {
      if (selectedLanguageValue !== null) setSelectedLanguageValue(null)
      return
    }
    if (selectedLanguageValue && languageSegments.some((s) => s.value === selectedLanguageValue)) return
    setSelectedLanguageValue(languageSegments[0].value)
  }, [languageSegments, selectedLanguageValue, selectionLayer])

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    const THRESHOLD = 65
    // pr-12 (3rem = 48px) vs pr-20 (5rem = 80px)
    const PADDING_WIDE = '48px'
    const PADDING_NARROW = '80px'

    const measure = (): { raw: number; clamped: number } => {
      textarea.style.height = '40px'
      textarea.style.overflowY = 'hidden'
      const scrollHeight = textarea.scrollHeight
      const raw = Math.max(40, scrollHeight + 6)
      const clamped = Math.min(raw, MAX_INPUT_HEIGHT)
      return { raw, clamped }
    }

    const originalPadding = textarea.style.paddingRight

    // 1. Initial Measure
    let { raw, clamped } = measure()

    // Infer current state from computed style
    let currentIsNarrow = true
    const computed = window.getComputedStyle(textarea)
    const pRight = parseInt(computed.paddingRight, 10)
    if (!isNaN(pRight)) {
      currentIsNarrow = pRight > 60 // 80 vs 48
    }

    const impliesNarrow = clamped <= THRESHOLD

    if (currentIsNarrow !== impliesNarrow) {
      // 2. Cross-check due to potential layout change
      const candidatePadding = impliesNarrow ? PADDING_NARROW : PADDING_WIDE
      textarea.style.paddingRight = candidatePadding

      const m2 = measure()
      const impliesNarrow2 = m2.clamped <= THRESHOLD

      if (impliesNarrow !== impliesNarrow2) {
        // Loop detected (bistable state).
        // Pick the larger height to ensure content fits (avoid scrollbar).
        if (m2.clamped > clamped) {
          raw = m2.raw
          clamped = m2.clamped
        }
      } else {
        // Stable at new padding
        raw = m2.raw
        clamped = m2.clamped
      }
    }

    // Restore and Apply
    textarea.style.paddingRight = originalPadding
    textarea.style.height = `${clamped}px`
    textarea.style.overflowY = raw > MAX_INPUT_HEIGHT ? 'auto' : 'hidden'

    setInputHeight(clamped)
  }, [value])

  // Split into two effects to handle the output ref which might appear later
  useLayoutEffect(() => {
    const outputTextarea = outputTextareaRef.current
    let currentOutputHeight = 0

    if (outputValue && outputTextarea) {
      const THRESHOLD = 65
      const PADDING_WIDE = '48px'
      const PADDING_NARROW = '80px'

      const measure = (): { raw: number; clamped: number } => {
        outputTextarea.style.height = '40px'
        outputTextarea.style.overflowY = 'hidden'
        const outScrollHeight = outputTextarea.scrollHeight
        const raw = Math.max(40, outScrollHeight + 6)
        const clamped = Math.min(raw, MAX_INPUT_HEIGHT)
        return { raw, clamped }
      }

      const originalPadding = outputTextarea.style.paddingRight

      // 1. Initial Measure
      let { raw, clamped } = measure()

      let currentIsNarrow = true
      const computed = window.getComputedStyle(outputTextarea)
      const pRight = parseInt(computed.paddingRight, 10)
      if (!isNaN(pRight)) {
        currentIsNarrow = pRight > 60
      }

      const impliesNarrow = clamped <= THRESHOLD

      if (currentIsNarrow !== impliesNarrow) {
        // 2. Cross-check
        const candidatePadding = impliesNarrow ? PADDING_NARROW : PADDING_WIDE
        outputTextarea.style.paddingRight = candidatePadding

        const m2 = measure()
        const impliesNarrow2 = m2.clamped <= THRESHOLD

        if (impliesNarrow !== impliesNarrow2) {
          // Loop detected
          if (m2.clamped > clamped) {
            raw = m2.raw
            clamped = m2.clamped
          }
        } else {
          // Stable at new padding
          raw = m2.raw
          clamped = m2.clamped
        }
      }

      // Restore and Apply
      outputTextarea.style.paddingRight = originalPadding
      currentOutputHeight = clamped
      outputTextarea.style.height = `${currentOutputHeight}px`
      outputTextarea.style.overflowY = raw > MAX_INPUT_HEIGHT ? 'auto' : 'hidden'
    }
    setOutputHeight(currentOutputHeight)

    const totalHeight = inputHeight + (outputValue ? currentOutputHeight + OUTPUT_GAP : 20)
    // Add a small buffer (2px) to prevent sub-pixel clipping at the bottom
    window.electronAPI.updateQuickInputHeight(totalHeight + CONTAINER_EXTRA_HEIGHT + 2)
  }, [outputValue, inputHeight, selectedProcessId])

  const capsuleItems = useMemo(() => {
    const start = processPage * PROCESS_PAGE_SIZE
    const pageProcesses = processes.slice(start, start + PROCESS_PAGE_SIZE)

    const base = pageProcesses.map((process) => {
      const icon = process.icon ?? ''
      let label = process.name
      if (label.length > 15) {
        label = label.slice(0, 15) + '...'
      }
      const displayLabel = icon ? `${icon} ${label}` : label
      return {
        id: process.id,
        label,
        icon,
        displayLabel
      }
    })

    const pinCapsule = {
      id: PIN_CAPSULE_ID,
      label: '📌',
      icon: '',
      displayLabel: '📌'
    }

    const dragCapsule = {
      id: DRAG_CAPSULE_ID,
      label: '🖐️',
      icon: '',
      displayLabel: '🖐️'
    }

    const instructionCapsule = {
      id: INSTRUCTION_CAPSULE_ID,
      label: 'Return ⏎: Run  |  ⌥ + Arrows: Navigate |  Esc: Close / Go Back',
      icon: '',
      displayLabel: 'Return ⏎: Run  |  ⌥ + Arrows: Navigate |  Esc: Close / Go Back'
    }

    const closeCapsule = {
      id: CLOSE_CAPSULE_ID,
      label: '',
      icon: '',
      displayLabel: ''
    }

    const editCapsule = {
      id: EDIT_CAPSULE_ID,
      label: '⚙',
      icon: '',
      displayLabel: '⚙'
    }

    if (processPageCount <= 1) return [...base, editCapsule, pinCapsule, dragCapsule, closeCapsule, instructionCapsule]

    const pageLabel = `${processPage + 1}/${processPageCount}`
    return [
      ...base,
      { id: '__process_page_prev__', label: '←', icon: '', displayLabel: '←' },
      { id: '__process_page_home__', label: `↺ ${pageLabel}`, icon: '', displayLabel: `↺ ${pageLabel}` },
      { id: '__process_page_next__', label: '→', icon: '', displayLabel: '→' },
      editCapsule,
      pinCapsule,
      dragCapsule,
      closeCapsule,
      instructionCapsule
    ]
  }, [processes, processPage, processPageCount])

  useEffect(() => {
    // When process page changes, select the first item and reset to process layer
    const firstItem = capsuleItems.length > 0 ? capsuleItems[0] : null

    if (
      firstItem &&
      activeProcessId === null
    ) {
      setSelectedProcessId(firstItem.id)
      setSelectionLayer('process')
      setActiveProcessId(null)
      setSelectedLanguageValue(null)
      setActiveLanguageValue(null)
    }
  }, [processPage, capsuleItems, isPinned])

  const capsuleItemsRef = useRef(capsuleItems)

  useEffect(() => {
    capsuleItemsRef.current = capsuleItems
  }, [capsuleItems])

  useLayoutEffect(() => {
    let active = true
    let raf = 0
    const measure = (): void => {
      if (!active) return
      const widths = capsuleItems.map((_, i) => textRefs.current[i]?.getComputedTextLength() ?? 0)
      setTextWidths(widths)

      const languageWidths = ringLanguageOptions.map((_, i) => {
        return languageTextRefs.current[i]?.getComputedTextLength() ?? 0
      })
      setLanguageTextWidths(languageWidths)
    }
    const schedule = (): void => {
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(measure)
      })
    }
    schedule()
    document.fonts?.ready?.then(() => {
      if (!active) return
      schedule()
    })
    return () => {
      active = false
      cancelAnimationFrame(raf)
    }
  }, [inputHeight, capsuleItems, ringLanguageOptions])

  useEffect(() => {
    const off = window.electronAPI.onQuickInputInit(({ value, placeholder }) => {
      setValue(value ? value.trim() : '')
      setOutputValue('')
      setPlaceholder(placeholder || 'Input text and press Return')
      const firstProcessId =
        segmentsRef.current[0]?.id ?? capsuleItemsRef.current[0]?.id ?? null
      setSelectedProcessId(firstProcessId)
      setActiveProcessId(null)
      setSelectionLayer('process')
      setSelectedLanguageValue(null)
      setActiveLanguageValue(null)
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus()
          textareaRef.current.select()
        }
      }, 0)
    })
    return () => {
      off?.()
    }
  }, [])

  useEffect(() => {
    setSelectedOutputLanguage((prev) => prev ?? nativeLanguage)
  }, [nativeLanguage])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (selectionLayer === 'language') {
        if (activeLanguageValue) {
          setActiveLanguageValue(null)
          return
        }
        setActiveProcessId(null)
        setSelectionLayer('process')
        setSelectedLanguageValue(null)
        return
      }
      window.electronAPI.hideQuickInput()
      return
    }


    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      const isUp = e.key === 'ArrowUp'
      if (selectionLayer === 'process') {
        if (isUp) {
          goPrevProcessPage()
        } else {
          goNextProcessPage()
        }
        return
      }
      // Language layer
      if (isUp) {
        goPrevTargetLanguage()
      } else {
        goNextTargetLanguage()
      }
      return
    }

    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      const delta = e.key === 'ArrowLeft' ? -1 : 1
      if (selectionLayer === 'process') {
        if (segments.length <= 0) return
        const currentIndex = Math.max(
          0,
          segments.findIndex((s) => s.id === selectedProcessId)
        )
        const nextIndex = (currentIndex + delta + segments.length) % segments.length
        setSelectedProcessId(segments[nextIndex].id)
        setSelectedLanguageValue(null)
        setActiveLanguageValue(null)
        return
      }
      if (languageSegments.length <= 0) return
      const currentIndex = Math.max(
        0,
        languageSegments.findIndex((s) => s.value === selectedLanguageValue)
      )
      const nextIndex = (currentIndex + delta + languageSegments.length) % languageSegments.length
      setSelectedLanguageValue(languageSegments[nextIndex].value)
      return
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (selectionLayer === 'process') {
        if (!selectedProcessId) return

        if (selectedProcessId === '__process_page_prev__') {
          goPrevProcessPage()
          return
        }
        if (selectedProcessId === '__process_page_next__') {
          goNextProcessPage()
          return
        }
        if (selectedProcessId === '__process_page_home__') {
          setProcessPage(0)
          return
        }

        if (selectedProcessId === PIN_CAPSULE_ID) {
          const nextPinned = !isPinned
          setIsPinned(nextPinned)
          window.electronAPI.setQuickInputPin(nextPinned)
          return
        }

        setActiveProcessId(selectedProcessId)
        setSelectionLayer('language')
        if (languageSegments[0]) setSelectedLanguageValue(languageSegments[0].value)
        return
      }
      const processId = selectedProcessId ?? activeProcessId
      if (!processId) return
      const languageValue = selectedLanguageValue ?? languageSegments[0]?.value
      if (!languageValue) return
      handleLanguageClick(languageValue, { processId, activateProcess: true })
      return
    }
  }

  const handleCopy = async (text: string): Promise<void> => {
    if (!text) return
    await navigator.clipboard.writeText(text)
  }

  const handleInputCopy = async (): Promise<void> => {
    if (!value.trim()) return
    await handleCopy(value)
    setIsInputCopied(true)
    setTimeout(() => setIsInputCopied(false), 1000)
  }

  const handleOutputCopy = async (): Promise<void> => {
    if (!outputValue.trim()) return
    await handleCopy(outputValue)
    setIsOutputCopied(true)
    setTimeout(() => setIsOutputCopied(false), 1000)
  }

  const onPlayOutputTts = async (): Promise<void> => {
    const text = outputValue.trim() || value.trim()
    const languageValue = selectedOutputLanguage ?? nativeLanguage
    const error = await handlePlayTts(text, languageValue)
    if (error) {
      setOutputValue(`TTS Error: ${error}`)
    }
  }

  const onPlayInputTts = async (): Promise<void> => {
    const error = await handlePlayInputTts(value.trim())
    if (error) {
      setValue(`TTS Input Error: ${error}`)
    }
  }

  const boardPathData = useMemo(() => {
    const w = FRAME_WIDTH
    const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
    const r = Math.min(24, h / 2)
    const or = r + BOARD_OFFSET
    const ox = -BOARD_OFFSET
    const oy = -BOARD_OFFSET
    const ow = w + 2 * BOARD_OFFSET
    const oh = h + 2 * BOARD_OFFSET
    const straightH = h - 2 * r
    const startY = oy + or + straightH / 2

    return `M ${ox} ${startY}
            V ${oy + or}
            A ${or} ${or} 0 0 1 ${ox + or} ${oy}
            H ${ox + ow - or}
            A ${or} ${or} 0 0 1 ${ox + ow} ${oy + or}
            V ${oy + oh - or}
            A ${or} ${or} 0 0 1 ${ox + ow - or} ${oy + oh}
            H ${ox + or}
            A ${or} ${or} 0 0 1 ${ox} ${oy + oh - or}
            V ${startY}
            Z`
  }, [inputHeight, outputHeight, outputValue])

  const capsuleBoardDash = useMemo(() => {
    // Process items only (exclude pin and drag and instruction)
    const processSegments = segments.filter(
      (s) => s.id !== PIN_CAPSULE_ID && s.id !== DRAG_CAPSULE_ID && s.id !== CLOSE_CAPSULE_ID && s.id !== INSTRUCTION_CAPSULE_ID
    )
    if (processSegments.length === 0 || pathLength <= 0) return null

    const first = processSegments[0]
    // The last process segment
    const last = processSegments[processSegments.length - 1]

    const firstStart = ((-first.dashOffset % pathLength) + pathLength) % pathLength
    const lastStart = ((-last.dashOffset % pathLength) + pathLength) % pathLength
    const lastEnd = lastStart + last.dashLength

    // Calculate total span covered by process segments
    let span = lastEnd - firstStart
    if (span < 0) span += pathLength

    return {
      dashArray: `${span} ${pathLength * 2}`,
      dashOffset: -firstStart
    }
  }, [segments, pathLength])

  const toolBoardDash = useMemo(() => {
    const toolSegments = segments.filter(
      (s) => s.id === PIN_CAPSULE_ID || s.id === DRAG_CAPSULE_ID || s.id === CLOSE_CAPSULE_ID
    )
    if (toolSegments.length === 0 || pathLength <= 0) return null

    const first = toolSegments[0]
    const last = toolSegments[toolSegments.length - 1]

    const firstStart = ((-first.dashOffset % pathLength) + pathLength) % pathLength
    const lastStart = ((-last.dashOffset % pathLength) + pathLength) % pathLength
    const lastEnd = lastStart + last.dashLength

    let span = lastEnd - firstStart
    if (span < 0) span += pathLength

    return {
      dashArray: `${span} ${pathLength * 2}`,
      dashOffset: -firstStart
    }
  }, [segments, pathLength])

  const instructionBoardDash = useMemo(() => {
    const items = segments.filter((s) => s.id === INSTRUCTION_CAPSULE_ID)
    if (items.length === 0 || pathLength <= 0) return null
    const first = items[0]
    const last = items[items.length - 1]
    const firstStart = ((-first.dashOffset % pathLength) + pathLength) % pathLength
    const lastStart = ((-last.dashOffset % pathLength) + pathLength) % pathLength
    const lastEnd = lastStart + last.dashLength
    let span = lastEnd - firstStart
    if (span < 0) span += pathLength
    return {
      dashArray: `${span} ${pathLength * 2}`,
      dashOffset: -firstStart
    }
  }, [segments, pathLength])

  const languageCapsuleBoardDash = useMemo(() => {
    if (languageSegments.length === 0 || languagePathLength <= 0) return null
    const first = languageSegments.find((item) => item.dashParts.length > 0)
    const last = [...languageSegments].reverse().find((item) => item.dashParts.length > 0)
    if (!first || !last) return null
    const firstPart = first.dashParts[0]
    const lastPart = last.dashParts[last.dashParts.length - 1]
    const firstStart = ((-firstPart.dashOffset % languagePathLength) + languagePathLength) % languagePathLength
    const lastStart = ((-lastPart.dashOffset % languagePathLength) + languagePathLength) % languagePathLength
    const lastEnd = lastStart + lastPart.dashLength

    if (lastEnd < firstStart) {
      // Wrapped case: content crosses the 0/length boundary
      // ON: 0..lastEnd
      // OFF: lastEnd..firstStart
      // ON: firstStart..length
      const gap = firstStart - lastEnd
      const tail = languagePathLength - firstStart
      return {
        dashArray: `${lastEnd} ${gap} ${tail}`,
        dashOffset: 0
      }
    }

    const span = lastEnd - firstStart
    return {
      dashArray: `${span} ${languagePathLength * 2}`,
      dashOffset: -firstStart
    }
  }, [languageSegments, languagePathLength])

  const pathData = useMemo(() => {
    const w = FRAME_WIDTH
    const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
    const r = Math.min(24, h / 2)
    const or = r + TEXT_OFFSET
    const ox = -TEXT_OFFSET
    const oy = -TEXT_OFFSET
    const ow = w + 2 * TEXT_OFFSET
    const oh = h + 2 * TEXT_OFFSET
    const straightH = h - 2 * r
    const startY = oy + or + straightH / 2

    return `M ${ox} ${startY}
            V ${oy + or}
            A ${or} ${or} 0 0 1 ${ox + or} ${oy}
            H ${ox + ow - or}
            A ${or} ${or} 0 0 1 ${ox + ow} ${oy + or}
            V ${oy + oh - or}
            A ${or} ${or} 0 0 1 ${ox + ow - or} ${oy + oh}
            H ${ox + or}
            A ${or} ${or} 0 0 1 ${ox} ${oy + oh - or}
            V ${startY}
            Z`
  }, [inputHeight, outputHeight, outputValue])

  const pathDataReversed = useMemo(() => {
    const w = FRAME_WIDTH
    const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
    const r = Math.min(24, h / 2)
    const or = r + TEXT_OFFSET
    const ox = -TEXT_OFFSET
    const oy = -TEXT_OFFSET
    const ow = w + 2 * TEXT_OFFSET
    const oh = h + 2 * TEXT_OFFSET
    const straightH = h - 2 * r
    const startY = oy + or + straightH / 2
    return `M ${ox} ${startY}
            V ${oy + oh - or}
            A ${or} ${or} 0 0 0 ${ox + or} ${oy + oh}
            H ${ox + ow - or}
            A ${or} ${or} 0 0 0 ${ox + ow} ${oy + oh - or}
            V ${oy + or}
            A ${or} ${or} 0 0 0 ${ox + ow - or} ${oy}
            H ${ox + or}
            A ${or} ${or} 0 0 0 ${ox} ${oy + or}
            V ${startY}
            Z`
  }, [inputHeight, outputHeight, outputValue])

  const languagePathData = useMemo(() => {
    const w = FRAME_WIDTH
    const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
    const r = Math.min(24, h / 2)
    const or_inner = r + TEXT_OFFSET
    const diff = LANGUAGE_TEXT_OFFSET - TEXT_OFFSET
    const or = or_inner + diff
    const ox = -LANGUAGE_TEXT_OFFSET
    const oy = -LANGUAGE_TEXT_OFFSET
    const ow = w + 2 * LANGUAGE_TEXT_OFFSET
    const oh = h + 2 * LANGUAGE_TEXT_OFFSET
    const straightH = h - 2 * r
    const startY = oy + or + straightH / 2

    return `M ${ox} ${startY}
            V ${oy + or}
            A ${or} ${or} 0 0 1 ${ox + or} ${oy}
            H ${ox + ow - or}
            A ${or} ${or} 0 0 1 ${ox + ow} ${oy + or}
            V ${oy + oh - or}
            A ${or} ${or} 0 0 1 ${ox + ow - or} ${oy + oh}
            H ${ox + or}
            A ${or} ${or} 0 0 1 ${ox} ${oy + oh - or}
            V ${startY}
            Z`
  }, [inputHeight, outputHeight, outputValue])

  const languagePathDataReversed = useMemo(() => {
    const w = FRAME_WIDTH
    const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
    const r = Math.min(24, h / 2)
    const or_inner = r + TEXT_OFFSET
    const diff = LANGUAGE_TEXT_OFFSET - TEXT_OFFSET
    const or = or_inner + diff
    const ox = -LANGUAGE_TEXT_OFFSET
    const oy = -LANGUAGE_TEXT_OFFSET
    const ow = w + 2 * LANGUAGE_TEXT_OFFSET
    const oh = h + 2 * LANGUAGE_TEXT_OFFSET
    const straightH = h - 2 * r
    const startY = oy + or + straightH / 2

    return `M ${ox} ${startY}
            V ${oy + oh - or}
            A ${or} ${or} 0 0 0 ${ox + or} ${oy + oh}
            H ${ox + ow - or}
            A ${or} ${or} 0 0 0 ${ox + ow} ${oy + oh - or}
            V ${oy + or}
            A ${or} ${or} 0 0 0 ${ox + ow - or} ${oy}
            H ${ox + or}
            A ${or} ${or} 0 0 0 ${ox} ${oy + or}
            V ${startY}
            Z`
  }, [inputHeight, outputHeight, outputValue])

  useLayoutEffect(() => {
    const path = pathRef.current
    if (!path) return

    const length = path.getTotalLength()
    if (!length) return

    setPathLength(length)

    const boardHeight =
      inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
    const r = Math.min(24, boardHeight / 2)
    const straightH = boardHeight - 2 * r
    const instructionAfterDragGap = Math.round(
      BASE_INSTRUCTION_AFTER_DRAG_GAP + straightH * 1
    )


    const startOffset = 0
    const startPoint = path.getPointAtLength(startOffset)
    const startNext = path.getPointAtLength((startOffset + 1) % length)
    const startAngle =
      (Math.atan2(startNext.y - startPoint.y, startNext.x - startPoint.x) * 180) /
      Math.PI
    setStartMarker({
      x: startPoint.x,
      y: startPoint.y,
      angle: startAngle
    })

    const items = capsuleItems.map((item, i) => {
      const measuredWidth = textWidths[i] ?? 0
      const fallbackWidth = estimateTextWidth(item.displayLabel)
      const width = measuredWidth > 0 ? measuredWidth : fallbackWidth
      let capsuleLength = Math.max(width + CAPSULE_PADDING_X * 2, CAPSULE_HEIGHT)

      if (item.id === CLOSE_CAPSULE_ID || item.id === EDIT_CAPSULE_ID) {
        // Fixed size for close/edit capsule
        // Standard capsule with icon:
        capsuleLength = 16 + CAPSULE_PADDING_X * 2 // Icon is around 16px visual?
      }

      return { ...item, capsuleLength }
    })

    let cursor = 0
    const next: {
      id: string
      label: string
      dashLength: number
      dashOffset: number
      textOffset: number
      layout?: { x: number; y: number; angle: number }
    }[] = []

    let previousWasTool = false

    for (const item of items) {
      const isTool = TOOL_IDS.includes(item.id)
      const isInstruction = item.id === INSTRUCTION_CAPSULE_ID

      // Calculate gap before this item
      // Default gap is CAPSULE_GAP
      // If start of Tool Section, we want PIN_GAP
      // If between Tools, we want TOOL_GAP
      // Note: cursor from previous iteration includes CAPSULE_GAP at the end

      let effectiveCursor = cursor
      let gapBefore = CAPSULE_GAP

      if (isTool) {
        if (!previousWasTool && cursor > 0) {
          // Transition from Process to Tool
          gapBefore = PIN_GAP
        } else if (previousWasTool) {
          // Tool to Tool
          gapBefore = TOOL_GAP
        }

        // Since cursor has CAPSULE_GAP baked in from previous iteration, remove it
        if (cursor > 0) {
          effectiveCursor = cursor - CAPSULE_GAP
        }
      }
      if (isInstruction) {
        if (previousWasTool && cursor > 0) {
          gapBefore = instructionAfterDragGap
          // Remove previously baked CAPSULE_GAP so our custom gap is exact
          effectiveCursor = cursor - CAPSULE_GAP
        }
      }

      const rawStart = startOffset + START_MARKER_LEAD + gapBefore + effectiveCursor
      const rawEnd = rawStart + item.capsuleLength
      if (rawEnd > startOffset + length - CAPSULE_HEIGHT - CAPSULE_EPS) break

      const centerPos = rawStart + item.capsuleLength / 2
      const centerWrapped = ((centerPos % length) + length) % length

      // Calculate geometry for tools
      let layout: { x: number; y: number; angle: number } | undefined


      if (isTool && path) {
        const point = path.getPointAtLength(centerWrapped)
        const nextPoint = path.getPointAtLength((centerWrapped + 1) % length)
        // atan2 returns angle in radians, convert to degrees
        let angle = (Math.atan2(nextPoint.y - point.y, nextPoint.x - point.x) * 180) / Math.PI
        layout = {
          x: point.x,
          y: point.y,
          angle
        }




      }

      const dashLength = Math.max(0, item.capsuleLength - CAPSULE_HEIGHT)
      const dashStart = rawStart + CAPSULE_HEIGHT / 2
      const dashStartWrapped = ((dashStart % length) + length) % length
      const dashOffset = -dashStartWrapped

      next.push({
        id: item.id,
        label: item.displayLabel,
        dashLength,
        dashOffset,
        textOffset: centerWrapped,
        layout
      })

      cursor += item.capsuleLength + CAPSULE_GAP
      previousWasTool = isTool
    }

    setSegments(next)

    // Calculate Drag Layout for drag overlay
    const dragItem = next.find((s) => s.id === DRAG_CAPSULE_ID)
    if (dragItem && path) {
      const point = path.getPointAtLength(dragItem.textOffset)
      const nextPoint = path.getPointAtLength((dragItem.textOffset + 1) % length)
      const angle = (Math.atan2(nextPoint.y - point.y, nextPoint.x - point.x) * 180) / Math.PI
      const width = dragItem.dashLength + CAPSULE_HEIGHT
      setDragLayout({
        x: point.x,
        y: point.y,
        width,
        height: CAPSULE_HEIGHT,
        angle
      })
    } else {
      setDragLayout(null)
    }

    const langPath = languagePathRef.current
    if (langPath) {
      const lLength = langPath.getTotalLength()
      setLanguagePathLength(lLength)

      const isPageControl =
        selectedProcessId === '__process_page_prev__' ||
        selectedProcessId === '__process_page_next__' ||
        selectedProcessId === '__process_page_home__' ||
        selectedProcessId === PIN_CAPSULE_ID

      if (selectedProcessId && !isPageControl) {
        const selectedIndex = next.findIndex((s) => s.id === selectedProcessId)
        const selectedSegment = selectedIndex >= 0 ? next[selectedIndex] : undefined

        const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
        const baseTextOffset = selectedSegment?.textOffset ?? 0

        // Get the actual position of the process capsule center on the master path
        const processCenterPoint = path.getPointAtLength(baseTextOffset)

        // Find the closest point on the language path using binary search
        const findClosestOffset = (targetX: number, targetY: number): number => {
          let bestOffset = 0
          let bestDist = Infinity
          // Sample the path to find approximate location
          const samples = 36
          for (let i = 0; i < samples; i++) {
            const offset = (i / samples) * lLength
            const pt = langPath.getPointAtLength(offset)
            const dist = (pt.x - targetX) ** 2 + (pt.y - targetY) ** 2
            if (dist < bestDist) {
              bestDist = dist
              bestOffset = offset
            }
          }
          // Refine with binary-like search
          let step = lLength / samples / 2
          for (let iter = 0; iter < 8; iter++) {
            for (const delta of [-step, step]) {
              const testOffset = ((bestOffset + delta) % lLength + lLength) % lLength
              const pt = langPath.getPointAtLength(testOffset)
              const dist = (pt.x - targetX) ** 2 + (pt.y - targetY) ** 2
              if (dist < bestDist) {
                bestDist = dist
                bestOffset = testOffset
              }
            }
            step /= 2
          }
          return bestOffset
        }

        const alignOffset = findClosestOffset(processCenterPoint.x, processCenterPoint.y)

        const langItems = ringLanguageOptions.map((item, i) => {
          const measuredWidth = languageTextWidths[i] ?? 0
          const fallbackWidth = estimateTextWidth(item.label)
          const labelWidth = measuredWidth > 0 ? measuredWidth : fallbackWidth
          let capsuleLength = Math.max(labelWidth + CAPSULE_PADDING_X * 2, CAPSULE_HEIGHT)
          if (item.value === '__language_edit__') {
            capsuleLength = 16 + CAPSULE_PADDING_X * 2
          }
          return { ...item, index: i, capsuleLength, labelWidth }
        })

        const isPageControlValue =
          selectedLanguageValue === '__page_prev__' ||
          selectedLanguageValue === '__page_next__' ||
          selectedLanguageValue === '__page_home__' ||
          selectedLanguageValue === '__language_edit__'

        if (selectedLanguageValue !== null && !isPageControlValue) {
          lastValidLanguageValueRef.current = selectedLanguageValue
        }

        let anchorIndexRaw = -1

        if (selectedLanguageValue !== null && !isPageControlValue) {
          anchorIndexRaw = langItems.findIndex((item) => item.value === selectedLanguageValue)
        } else if (isPageControlValue && lastValidLanguageValueRef.current) {
          anchorIndexRaw = langItems.findIndex((item) => item.value === lastValidLanguageValueRef.current)
        }
        const anchorIndex = anchorIndexRaw >= 0 ? anchorIndexRaw : 0
        const anchorItem = langItems[anchorIndex]
        const cursorBeforeAnchor = langItems
          .slice(0, anchorIndex)
          .reduce((acc, item) => acc + item.capsuleLength + CAPSULE_GAP, 0)
        const anchorCenterOffset = START_MARKER_LEAD + CAPSULE_GAP + cursorBeforeAnchor + (anchorItem?.capsuleLength ?? 0) / 2
        const startOffset = ((alignOffset - anchorCenterOffset) % lLength + lLength) % lLength
        const endLimit = startOffset + lLength - CAPSULE_HEIGHT - CAPSULE_EPS

        const markerPoint = langPath.getPointAtLength(startOffset)
        const markerNext = langPath.getPointAtLength((startOffset + 1) % lLength)
        const markerAngle =
          (Math.atan2(markerNext.y - markerPoint.y, markerNext.x - markerPoint.x) * 180) / Math.PI
        setLanguageStartMarker({ x: markerPoint.x, y: markerPoint.y, angle: markerAngle })

        let cursor = 0
        const langNext: typeof languageSegments = []

        for (const item of langItems) {
          const rawStart = startOffset + START_MARKER_LEAD + CAPSULE_GAP + cursor
          const rawEnd = rawStart + item.capsuleLength
          if (rawEnd > endLimit) break

          const centerPos = rawStart + item.capsuleLength / 2
          const centerWrapped = ((centerPos % lLength) + lLength) % lLength
          const centerPoint = langPath.getPointAtLength(centerWrapped)
          const nextPoint = langPath.getPointAtLength((centerWrapped + 1) % lLength)
          const dx = nextPoint.x - centerPoint.x
          const dy = nextPoint.y - centerPoint.y
          const isHorizontal = Math.abs(dx) >= Math.abs(dy)
          const isBottom = centerPoint.y > h / 2 && isHorizontal
          const rotate180 =
            isBottom && item.value !== '__page_prev__' && item.value !== '__page_next__' && item.value !== '__language_edit__'
          const textPathId: 'language-path' | 'language-path-reversed' = rotate180
            ? 'language-path-reversed'
            : 'language-path'

          const textStartPos = rawStart + (item.capsuleLength - item.labelWidth) / 2
          const textStartOffset = ((textStartPos % lLength) + lLength) % lLength
          const textEndOffset = textStartOffset + item.labelWidth
          const textEl = languageTextRefs.current[item.index]
          const textParts: { text: string; startOffset: number }[] = []
          if (textEndOffset <= lLength) {
            const startOffsetResolved =
              rotate180 ? lLength - textEndOffset : textStartOffset
            textParts.push({ text: item.label, startOffset: startOffsetResolved })
          } else {
            const remaining = lLength - textStartOffset
            const totalChars = item.label.length
            let cut = 0
            if (textEl && totalChars > 0 && remaining > 0 && typeof textEl.getSubStringLength === 'function') {
              let lo = 0
              let hi = totalChars
              while (lo < hi) {
                const mid = Math.floor((lo + hi + 1) / 2)
                const w = textEl.getSubStringLength(0, mid)
                if (w <= remaining) lo = mid
                else hi = mid - 1
              }
              cut = lo
            } else {
              cut = Math.max(0, Math.min(totalChars, Math.floor((remaining / item.labelWidth) * totalChars)))
            }
            const part1 = item.label.slice(0, cut)
            const part2 = item.label.slice(cut)
            let part1Width = 0
            if (textEl && typeof textEl.getSubStringLength === 'function') {
              part1Width = textEl.getSubStringLength(0, cut)
            } else if (totalChars > 0) {
              part1Width = (cut / totalChars) * item.labelWidth
            }
            const part2Width = Math.max(0, item.labelWidth - part1Width)
            if (part1) {
              const startOffsetResolved = rotate180
                ? lLength - (textStartOffset + part1Width)
                : textStartOffset
              textParts.push({ text: part1, startOffset: startOffsetResolved })
            }
            if (part2) {
              const startOffsetResolved = rotate180 ? lLength - part2Width : 0
              textParts.push({ text: part2, startOffset: startOffsetResolved })
            }
          }
          const dashLength = Math.max(0, item.capsuleLength - CAPSULE_HEIGHT)
          const dashStart = rawStart + CAPSULE_HEIGHT / 2
          const dashStartWrapped = ((dashStart % lLength) + lLength) % lLength
          const dashParts =
            dashLength <= 0
              ? []
              : dashStartWrapped + dashLength <= lLength
                ? [{ dashLength, dashOffset: -dashStartWrapped }]
                : [
                  { dashLength: Math.max(0, lLength - dashStartWrapped), dashOffset: -dashStartWrapped },
                  { dashLength: Math.max(0, dashStartWrapped + dashLength - lLength), dashOffset: 0 }
                ]

          langNext.push({
            value: item.value,
            label: item.label,
            isNative: item.isNative,
            flipX: item.flipX,
            textPathId,
            dashParts,
            textParts,
            layout: {
              x: centerPoint.x,
              y: centerPoint.y
            }
          })

          cursor += item.capsuleLength + CAPSULE_GAP
        }
        setLanguageSegments(langNext)
      } else if (!selectedProcessId) {
        setLanguageSegments([])
        setLanguageStartMarker(null)
      }
    } else {
      setLanguageStartMarker(null)
    }
  }, [inputHeight, textWidths, capsuleItems, languageTextWidths, selectedProcessId, selectedLanguageValue, languagePathData, ringLanguageOptions])

  return (
    <div
      className="qi-container w-full h-full flex items-start justify-center"
      style={{ paddingTop: CONTAINER_PADDING_Y, paddingBottom: CONTAINER_PADDING_Y }}
    >
      <div className="relative" style={{ width: FRAME_WIDTH }}>
        <svg className="absolute top-0 left-0 w-full h-full overflow-visible">
          <defs>
            <path id="master-path" ref={pathRef} d={pathData} />
            <path id="master-path-reversed" d={pathDataReversed} />
            <path id="language-path" ref={languagePathRef} d={languagePathData} />
            <path id="language-path-reversed" d={languagePathDataReversed} />
          </defs>
          <path
            d={boardPathData}
            fill="var(--qi-board-bg)"
            stroke="var(--qi-board-border)"
            strokeWidth={1}
            pointerEvents="none"
            style={{ filter: 'drop-shadow(0 0 6px var(--qi-board-shadow))' }}
          />
          <g style={{ visibility: 'hidden' }}>
            {capsuleItems.map((item, i) => (
              <text
                key={`measure-${item.id}-${i}`}
                ref={(el) => {
                  textRefs.current[i] = el
                }}
                className={item.id === INSTRUCTION_CAPSULE_ID ? 'text-[10px]' : CAPSULE_TEXT_CLASS}
              >
                {item.displayLabel}
              </text>
            ))}
            {ringLanguageOptions.map((item, i) => (
              <text
                key={`measure-lang-${item.value}-${i}-${item.isNative ? 'native' : 'target'}`}
                ref={(el) => {
                  languageTextRefs.current[i] = el
                }}
                className={CAPSULE_TEXT_CLASS}
              >
                {item.label}
              </text>
            ))}
          </g>
          {startMarker && (
            <path
              d="M 4,0 L -2,3.5 L -2,-3.5 Z"
              strokeWidth={3}
              strokeLinejoin="round"
              transform={`translate(${startMarker.x}, ${startMarker.y}) rotate(${startMarker.angle + 180})`}
              className="qi-marker transition-colors"
              style={{
                fill: activeProcessId ? 'var(--qi-marker-active)' : 'var(--qi-marker-inactive)',
                stroke: activeProcessId ? 'var(--qi-marker-active)' : 'var(--qi-marker-inactive)',
                filter: 'drop-shadow(0 0 6px var(--qi-marker-shadow))'
              }}
            />
          )}
          {languageStartMarker && (
            <path
              d="M 4,0 L -2,3.5 L -2,-3.5 Z"
              strokeWidth={3}
              strokeLinejoin="round"
              transform={`translate(${languageStartMarker.x}, ${languageStartMarker.y}) rotate(${languageStartMarker.angle + 180})`}
              style={{
                opacity: selectedProcessId ? 1 : 0,
                transition: 'opacity 0.3s ease',
                fill: activeLanguageValue ? 'var(--qi-lang-marker-active)' : 'var(--qi-lang-marker-inactive)',
                stroke: activeLanguageValue ? 'var(--qi-lang-marker-active)' : 'var(--qi-lang-marker-inactive)',
                filter: 'drop-shadow(0 0 6px var(--qi-lang-marker-shadow))'
              }}
              className="qi-lang-marker transition-colors"
            />
          )}
          {languageCapsuleBoardDash && (
            <path
              d={languagePathData}
              fill="none"
              strokeWidth={CAPSULE_BOARD_HEIGHT}
              strokeLinecap="round"
              strokeDasharray={languageCapsuleBoardDash.dashArray}
              strokeDashoffset={languageCapsuleBoardDash.dashOffset}
              pointerEvents="none"
              style={{
                stroke: 'var(--qi-lang-capsule-board-bg)',
                filter: 'drop-shadow(0 0 6px var(--qi-lang-capsule-board-shadow))',
                transition: 'stroke-dashoffset 220ms ease'
              }}
            />
          )}
          {capsuleBoardDash && (
            <path
              d={pathData}
              fill="none"
              strokeWidth={CAPSULE_BOARD_HEIGHT}
              strokeLinecap="round"
              strokeDasharray={capsuleBoardDash.dashArray}
              strokeDashoffset={capsuleBoardDash.dashOffset}
              pointerEvents="none"
              style={{
                stroke: 'var(--qi-capsule-board-bg)',
                filter: 'drop-shadow(0 0 6px var(--qi-capsule-board-shadow))',
                transition: 'stroke-dashoffset 220ms ease'
              }}
            />
          )}
          {toolBoardDash && (
            <path
              d={pathData}
              fill="none"
              strokeWidth={CAPSULE_BOARD_HEIGHT}
              strokeLinecap="round"
              strokeDasharray={toolBoardDash.dashArray}
              strokeDashoffset={toolBoardDash.dashOffset}
              pointerEvents="none"
              style={{
                stroke: 'var(--qi-tool-board-bg)',
                filter: 'drop-shadow(0 0 6px var(--qi-tool-board-shadow))',
                transition: 'stroke-dashoffset 220ms ease'
              }}
            />
          )}
          {instructionBoardDash && (
            <path
              d={pathData}
              fill="none"
              strokeWidth={CAPSULE_BOARD_HEIGHT}
              strokeLinecap="round"
              strokeDasharray={instructionBoardDash.dashArray}
              strokeDashoffset={instructionBoardDash.dashOffset}
              pointerEvents="none"
              style={{
                stroke: 'var(--qi-instruction-board-bg)',
                filter: 'drop-shadow(0 0 6px var(--qi-instruction-board-shadow))',
                transition: 'stroke-dashoffset 220ms ease'
              }}
            />
          )}

          {/* Connecting Lines */}
          {languageCapsuleBoardDash && (
            <path
              d={languagePathData}
              fill="none"
              stroke="var(--qi-chain-line)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={languageCapsuleBoardDash.dashArray}
              strokeDashoffset={languageCapsuleBoardDash.dashOffset}
              pointerEvents="none"
              style={{
                transition: 'stroke-dashoffset 220ms ease'
              }}
            />
          )}
          {capsuleBoardDash && (
            <path
              d={pathData}
              fill="none"
              stroke="var(--qi-chain-line)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={capsuleBoardDash.dashArray}
              strokeDashoffset={capsuleBoardDash.dashOffset}
              pointerEvents="none"
              style={{
                transition: 'stroke-dashoffset 220ms ease'
              }}
            />
          )}
          {toolBoardDash && (
            <path
              d={pathData}
              fill="none"
              stroke="var(--qi-chain-line)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={toolBoardDash.dashArray}
              strokeDashoffset={toolBoardDash.dashOffset}
              pointerEvents="none"
              style={{
                transition: 'stroke-dashoffset 220ms ease'
              }}
            />
          )}
          {segments.map((item, i) => {
            const isActive = activeProcessId === item.id
            const isSelected = selectedProcessId === item.id
            const isPin = item.id === PIN_CAPSULE_ID
            const isDrag = item.id === DRAG_CAPSULE_ID
            const isTool = TOOL_IDS.includes(item.id)
            const isInstruction = item.id === INSTRUCTION_CAPSULE_ID
            return (
              <g
                key={`capsule-${item.id}-${i}`}
                className={`group ${isDrag ? 'cursor-move' : 'cursor-pointer'}`}
                onClick={(e) => {
                  e.stopPropagation()
                  handleProcessClick(item.id)
                }}
              >
                <path
                  d={pathData}
                  fill="none"
                  strokeWidth={CAPSULE_HEIGHT}
                  strokeLinecap="round"
                  strokeDasharray={`${item.dashLength} ${pathLength * 2}`}
                  strokeDashoffset={item.dashOffset}
                  pointerEvents="stroke"
                  className={isInstruction ? "qi-process-capsule transition-colors" : "qi-process-capsule transition-colors hover:stroke-[var(--qi-process-bg-hover)]"}
                  style={{
                    transition: 'stroke-dashoffset 220ms ease, stroke 220ms ease, filter 220ms ease',
                    filter: (isActive || (isPin && isPinned))
                      ? 'drop-shadow(0 0 4px var(--qi-process-bg-active))'
                      : isSelected
                        ? 'drop-shadow(0 0 4px var(--qi-process-bg-selected))'
                        : 'drop-shadow(0 0 4px var(--qi-process-bg-default))',
                    stroke: isInstruction
                      ? 'var(--qi-instruction-bg)'
                      : (isActive || (isPin && isPinned))
                        ? 'var(--qi-process-bg-active)'
                        : isSelected
                          ? 'var(--qi-process-bg-selected)'
                          : 'var(--qi-process-bg-default)'
                  }}
                />
                {isTool && item.layout ? (
                  item.id === CLOSE_CAPSULE_ID ? (
                    <g
                      style={{
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: `translate(${item.layout.x}px, ${item.layout.y}px)`
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        window.electronAPI.hideQuickInput()
                      }}
                    >
                      <text
                        dominantBaseline="central"
                        textAnchor="middle"
                        className="text-[12px] select-none"
                        dy={1}
                      >
                        ❌
                      </text>
                    </g>
                  ) : item.id === EDIT_CAPSULE_ID ? (
                    <g
                      style={{
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: `translate(${item.layout.x}px, ${item.layout.y}px)`
                      }}
                    >
                      <Settings
                        size={12}
                        strokeWidth={2.5}
                        className="transition-colors"
                        style={{
                          transform: 'translate(-7px, -7px)',
                          color: isActive || (isPin && isPinned)
                            ? 'var(--qi-process-text-active)'
                            : isSelected
                              ? 'var(--qi-process-text-selected)'
                              : 'var(--qi-process-text-default)',
                          transition: 'color 220ms ease'
                        }}
                      />
                    </g>
                  ) : (
                    <text
                      fill="currentColor"
                      className={`qi-process-text transition-colors select-none ${item.id === INSTRUCTION_CAPSULE_ID ? 'text-[10px]' : CAPSULE_TEXT_CLASS}`}
                      style={{
                        transition: 'fill 220ms ease',
                        fill: isInstruction
                          ? 'var(--qi-instruction-text)'
                          : (isActive || (isPin && isPinned))
                            ? 'var(--qi-process-text-active)'
                            : isSelected
                              ? 'var(--qi-process-text-selected)'
                              : 'var(--qi-process-text-default)',
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: `translate(${item.layout.x}px, ${item.layout.y}px) rotate(0deg)`
                      }}
                      dominantBaseline="middle"
                      textAnchor="middle"
                    >
                      {item.label}
                    </text>
                  )
                ) : (
                  <text
                    fill="currentColor"
                    className={`qi-process-text transition-colors select-none ${item.id === INSTRUCTION_CAPSULE_ID ? 'text-[10px]' : CAPSULE_TEXT_CLASS}`}
                    style={{
                      transition: 'fill 220ms ease',
                      fill: isInstruction
                        ? 'var(--qi-instruction-text)'
                        : (isActive || (isPin && isPinned))
                          ? 'var(--qi-process-text-active)'
                          : isSelected
                            ? 'var(--qi-process-text-selected)'
                            : 'var(--qi-process-text-default)'
                    }}
                    dominantBaseline="middle"
                    dy={CAPSULE_TEXT_DY}
                  >
                    <textPath
                      href={(() => {
                        if (item.id !== INSTRUCTION_CAPSULE_ID) return '#master-path'
                        const path = pathRef.current
                        if (!path) return '#master-path'
                        const center = item.textOffset
                        const next = (center + 1) % pathLength
                        const cpt = path.getPointAtLength(center)
                        const npt = path.getPointAtLength(next)
                        const dx = npt.x - cpt.x
                        const dy = npt.y - cpt.y
                        const isHorizontal = Math.abs(dx) >= Math.abs(dy)
                        const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
                        const isBottom = cpt.y > h / 2 && isHorizontal
                        return isBottom ? '#master-path-reversed' : '#master-path'
                      })()}
                      startOffset={(() => {
                        if (item.id !== INSTRUCTION_CAPSULE_ID) return item.textOffset
                        const path = pathRef.current
                        if (!path) return item.textOffset
                        const center = item.textOffset
                        const next = (center + 1) % pathLength
                        const cpt = path.getPointAtLength(center)
                        const npt = path.getPointAtLength(next)
                        const dx = npt.x - cpt.x
                        const dy = npt.y - cpt.y
                        const isHorizontal = Math.abs(dx) >= Math.abs(dy)
                        const h = inputHeight + (outputValue ? outputHeight + OUTPUT_GAP + BOARD_OUTPUT_EXTRA : 0)
                        const isBottom = cpt.y > h / 2 && isHorizontal
                        return isBottom ? Math.max(0, pathLength - item.textOffset) : item.textOffset
                      })()}
                      textAnchor="middle"
                    >
                      {item.label}
                    </textPath>
                  </text>
                )}
              </g>
            )
          })}
          {languageSegments.map((item, i) => (
            (() => {
              const isActive =
                activeLanguageValue !== null && item.value === (activeLanguageValue as unknown as string)
              const isSelected = item.value === selectedLanguageValue
              return (
                <g
                  key={`lang-capsule-${item.value}-${i}`}
                  className="group cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleLanguageClick(item.value, { activateProcess: true })
                  }}
                  style={{
                    opacity: selectedProcessId ? 1 : 0,
                    transition: 'opacity 0.3s ease',
                  }}
                >
                  {item.dashParts.map((part, partIndex) => {
                    if (part.dashLength <= 0) return null
                    return (
                      <path
                        key={`lang-dash-${item.value}-${i}-${partIndex}`}
                        d={languagePathData}
                        fill="none"
                        strokeWidth={CAPSULE_HEIGHT}
                        strokeLinecap="round"
                        strokeDasharray={`${part.dashLength} ${languagePathLength * 2}`}
                        strokeDashoffset={part.dashOffset}
                        pointerEvents="stroke"
                        className="qi-lang-capsule transition-colors hover:stroke-[var(--qi-lang-bg-hover)]"
                        style={{
                          transition: 'stroke-dashoffset 220ms ease, stroke 220ms ease, filter 220ms ease',
                          filter: isActive
                            ? 'drop-shadow(0 0 4px var(--qi-lang-bg-active))'
                            : isSelected
                              ? 'drop-shadow(0 0 4px var(--qi-lang-bg-selected))'
                              : 'drop-shadow(0 0 4px var(--qi-lang-bg-default))',
                          stroke: isActive
                            ? 'var(--qi-lang-bg-active)'
                            : isSelected
                              ? 'var(--qi-lang-bg-selected)'
                              : 'var(--qi-lang-bg-default)'
                        }}
                      />
                    )
                  })}
                  {item.value === '__language_edit__' && item.layout ? (
                    <g
                      style={{
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: `translate(${item.layout.x}px, ${item.layout.y}px)`
                      }}
                    >
                      <Settings
                        size={12}
                        strokeWidth={2.5}
                        className="transition-colors"
                        style={{
                          transform: 'translate(-7px, -7px)',
                          color: isActive
                            ? 'var(--qi-lang-text-active)'
                            : isSelected
                              ? 'var(--qi-lang-text-selected)'
                              : 'var(--qi-lang-text-default)',
                          transition: 'color 220ms ease'
                        }}
                      />
                    </g>
                  ) : (
                    <text
                      fill="currentColor"
                      className={`qi-lang-text transition-colors select-none ${CAPSULE_TEXT_CLASS}`}
                      style={{
                        transition: 'fill 220ms ease',
                        transform: item.flipX ? 'scaleX(-1)' : undefined,
                        transformOrigin: item.flipX ? 'center' : undefined,
                        transformBox: item.flipX ? 'fill-box' : undefined,
                        fill: isActive
                          ? 'var(--qi-lang-text-active)'
                          : isSelected
                            ? 'var(--qi-lang-text-selected)'
                            : 'var(--qi-lang-text-default)'
                      }}
                      dominantBaseline="middle"
                      dy={CAPSULE_TEXT_DY}
                    >
                      {item.textParts.map((part, partIndex) => (
                        <textPath
                          key={`lang-text-${item.value}-${i}-${partIndex}`}
                          href={`#${item.textPathId}`}
                          startOffset={part.startOffset}
                          textAnchor="start"
                        >
                          {part.text}
                        </textPath>
                      ))}
                    </text>
                  )}
                </g>
              )
            })()
          ))}
        </svg>

        <div className="relative mx-auto" style={{ width: FRAME_WIDTH }}>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            rows={1}
            style={{
              maxHeight: MAX_INPUT_HEIGHT,
              scrollbarWidth: 'none',
              background: 'var(--qi-input-bg)',
              borderColor: 'var(--qi-input-border)',
              color: 'var(--qi-input-text)',
              boxShadow: '0 0 10px var(--qi-input-shadow)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)'
            }}
            className={`relative z-10 quick-input w-full min-h-[40px] pl-4 py-2.5 text-sm rounded-[24px] border focus:outline-none resize-none leading-normal [&::-webkit-scrollbar]:hidden ${inputHeight > 65 ? 'pr-12' : 'pr-20'
              }`}
          />
          {inputHeight >= MAX_INPUT_HEIGHT && (
            <>
              <div
                className="pointer-events-none absolute top-[0px] left-[1px] right-[1px] h-6 rounded-t-[24px] z-10"
                style={{ background: `linear-gradient(to bottom, var(--qi-input-gradient-from), transparent)` }}
              />
              <div
                className="pointer-events-none absolute bottom-[6px] left-[1px] right-[1px] h-6 rounded-b-[24px] z-10"
                style={{ background: `linear-gradient(to top, var(--qi-input-gradient-from), transparent)` }}
              />
            </>
          )}
          <Scrollbar targetRef={textareaRef} height={inputHeight} className="right-10 top-[10px] bottom-[10px]" dependency={value} />
          <div className={`absolute right-3 top-[10px] z-20 flex items-center gap-0 ${inputHeight > 65 ? 'flex-col' : 'flex-row'}`}>
            <button
              type="button"
              onClick={onPlayInputTts}
              disabled={!value.trim() || isTtsInputLoading}
              aria-label="Play audio"
              title="Play audio"
              className="qi-action-btn cursor-pointer rounded-md p-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ color: 'var(--qi-btn-text)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--qi-btn-text-hover)'
                e.currentTarget.style.backgroundColor = 'var(--qi-btn-bg-hover)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--qi-btn-text)'
                e.currentTarget.style.backgroundColor = 'transparent'
              }}
            >
              <Volume2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleInputCopy}
              disabled={!value.trim()}
              aria-label="Copy input"
              title="Copy input"
              className="qi-action-btn cursor-pointer rounded-md p-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ color: 'var(--qi-btn-text)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--qi-btn-text-hover)'
                e.currentTarget.style.backgroundColor = 'var(--qi-btn-bg-hover)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--qi-btn-text)'
                e.currentTarget.style.backgroundColor = 'transparent'
              }}
            >
              {isInputCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {
          dragLayout && (
            <div
              className='absolute z-50 cursor-move'
              style={{
                left: dragLayout.x,
                top: dragLayout.y,
                width: dragLayout.width,
                height: dragLayout.height,
                transform: `translate(-50%, -50%) rotate(${dragLayout.angle}deg)`,
                ...({ WebkitAppRegion: 'drag' } as any)
              }}
              onClick={(e) => {
                e.stopPropagation()
              }}
            />
          )
        }





        {
          outputValue && (
            <div className="relative mx-auto" style={{ width: FRAME_WIDTH, marginTop: OUTPUT_GAP }}>
              <textarea
                ref={outputTextareaRef}
                value={outputValue}
                onChange={(e) => setOutputValue(e.target.value)}
                onBlur={() => {
                  if (currentHistoryId && outputValue.trim()) {
                    updateHistoryEntry(currentHistoryId, { output: outputValue.trim() })
                  }
                }}
                rows={1}
                style={{
                  maxHeight: MAX_INPUT_HEIGHT,
                  scrollbarWidth: 'none',
                  background: 'var(--qi-input-bg)',
                  borderColor: 'var(--qi-input-border)',
                  color: 'var(--qi-input-text)',
                  boxShadow: '0 0 10px var(--qi-input-shadow)',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)'
                }}
                className={`relative z-10 quick-input w-full min-h-[40px] pl-4 py-2.5 text-sm rounded-[24px] border focus:outline-none resize-none leading-normal [&::-webkit-scrollbar]:hidden ${outputHeight > 65 ? 'pr-12' : 'pr-20'
                  }`}
              />
              {outputHeight >= MAX_INPUT_HEIGHT && (
                <>
                  <div
                    className="pointer-events-none absolute top-[0px] left-[1px] right-[1px] h-6 rounded-t-[24px] z-10"
                    style={{ background: `linear-gradient(to bottom, var(--qi-input-gradient-from), transparent)` }}
                  />
                  <div
                    className="pointer-events-none absolute bottom-[6px] left-[1px] right-[1px] h-6 rounded-b-[24px] z-10"
                    style={{ background: `linear-gradient(to top, var(--qi-input-gradient-from), transparent)` }}
                  />
                </>
              )}
              <Scrollbar targetRef={outputTextareaRef} height={outputHeight} className="right-10 top-[10px] bottom-[10px]" dependency={outputValue} />
              <div className={`absolute right-3 top-[10px] z-20 flex items-center gap-0 ${outputHeight > 65 ? 'flex-col' : 'flex-row'}`}>
                <button
                  type="button"
                  onClick={onPlayOutputTts}
                  disabled={!outputValue.trim() || isTtsLoading}
                  aria-label="Play audio"
                  title="Play audio"
                  className="qi-action-btn cursor-pointer rounded-md p-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ color: 'var(--qi-btn-text)' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = 'var(--qi-btn-text-hover)'
                    e.currentTarget.style.backgroundColor = 'var(--qi-btn-bg-hover)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = 'var(--qi-btn-text)'
                    e.currentTarget.style.backgroundColor = 'transparent'
                  }}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleOutputCopy}
                  aria-label="Copy output"
                  title="Copy output"
                  className="qi-action-btn cursor-pointer rounded-md p-1 transition-colors"
                  style={{ color: 'var(--qi-btn-text)' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = 'var(--qi-btn-text-hover)'
                    e.currentTarget.style.backgroundColor = 'var(--qi-btn-bg-hover)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = 'var(--qi-btn-text)'
                    e.currentTarget.style.backgroundColor = 'transparent'
                  }}
                >
                  {isOutputCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )
        }
      </div>
    </div>
  )
}
