import type { JSX } from 'react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { animateEnter } from './lib/useDrop'
import { pickEffects, readDeviceCaps } from './lib/effects'
import { Background } from './components/Background'
import { ConvertTab } from './components/ConvertTab'
import { ModelOverlay } from './components/ModelOverlay'
import { Nav } from './components/Nav'
import { TitleBar } from './components/TitleBar'
import { Toasts, type ToastItem } from './components/Toasts'
import { Glass } from './components/ui'
import { AppContext, type Tab, type ToastKind } from './store'
import { applyJobsPatch } from '@shared/jobs'
import type { ConvertOptions, ImageFile, Job, ModelProgress, Settings } from '@shared/types'

const TAB_ORDER: Tab[] = ['convert', 'results', 'settings']

// Only the Convert tab is needed for the first paint. The other tabs and the compare view are split
// out and fetched when the browser is idle (or at once if the user gets there first), so their code,
// their first render and the IPC calls they make on mount stay out of startup.
const loadResults = (): Promise<typeof import('./components/ResultsTab')> => import('./components/ResultsTab')
const loadSettings = (): Promise<typeof import('./components/SettingsTab')> => import('./components/SettingsTab')
const loadCompare = (): Promise<typeof import('./components/CompareModal')> => import('./components/CompareModal')
const ResultsTab = lazy(() => loadResults().then((m) => ({ default: m.ResultsTab })))
const SettingsTab = lazy(() => loadSettings().then((m) => ({ default: m.SettingsTab })))
const CompareModal = lazy(() => loadCompare().then((m) => ({ default: m.CompareModal })))

export default function App(): JSX.Element {
  const [tab, setTab] = useState<Tab>('convert')
  const [settings, setSettings] = useState<Settings | null>(null)
  const [files, setFiles] = useState<ImageFile[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [dragging, setDragging] = useState(false)
  const [adding, setAdding] = useState(false)
  const [modelDl, setModelDl] = useState<ModelProgress | null>(null)
  const [compare, setCompare] = useState<Job | null>(null)
  // Secondary tabs mount once the browser is idle after startup, or as soon as they are opened.
  const [secondary, setSecondary] = useState(false)
  useEffect(() => {
    const id = requestIdleCallback(
      () => {
        void Promise.all([loadResults(), loadSettings(), loadCompare()]).then(() => setSecondary(true))
      },
      { timeout: 1500 }
    )
    return () => cancelIdleCallback(id)
  }, [])
  const toastId = useRef(0)
  const dragDepth = useRef(0)
  const panes = useRef<Record<Tab, HTMLDivElement | null>>({ convert: null, results: null, settings: null })
  const prevTab = useRef<Tab>(tab)

  // The newly selected pane flows in from the direction of travel, matching the nav drop.
  useLayoutEffect(() => {
    if (prevTab.current === tab) return
    const dir = TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(prevTab.current) ? 1 : -1
    prevTab.current = tab
    const pane = panes.current[tab]
    if (pane) animateEnter(pane, dir)
  }, [tab])


  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = ++toastId.current
    setToasts((t) => [...t, { id, message, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }, [])

  /** Reads the given paths (files or folders) and appends the images found to the list. */
  // Latest jobs, readable from inside state updaters without re-creating callbacks.
  const jobsRef = useRef<Job[]>([])
  jobsRef.current = jobs

  const addPaths = useCallback(
    async (paths: string[]) => {
      if (!paths.length) return
      setAdding(true)
      try {
        const probed = await window.api.probeFiles(paths)
        let skipped = 0
        let replaced = false
        setFiles((cur) => {
          // A list whose every file has already been processed is a finished batch: new images start
          // a new one instead of piling up behind the old results (those stay in the Results tab).
          const finished =
            cur.length > 0 &&
            cur.every((f) => {
              const j = jobsRef.current.find((j) => j.fileId === f.id)
              return j !== undefined && j.status !== 'queued'
            })
          const base = finished && probed.length ? [] : cur
          replaced = finished && probed.length > 0
          const have = new Set(base.map((f) => f.path.toLowerCase()))
          const fresh = probed.filter((f) => !have.has(f.path.toLowerCase()))
          skipped = probed.length - fresh.length
          return [...base, ...fresh]
        })
        if (!probed.length) toast('No images found in what was dropped', 'err')
        else if (replaced) toast('New batch started; the finished one is in Results')
        else if (skipped) toast(`${skipped} already in the list`)
      } finally {
        setAdding(false)
      }
    },
    [toast]
  )

  useEffect(() => {
    void window.api.getSettings().then(setSettings)
    void window.api.listJobs().then(setJobs)
    const offJobs = window.api.onJobsUpdate((patch) => setJobs((cur) => applyJobsPatch(cur, patch)))
    const offOpen = window.api.onFilesOpen((paths) => void addPaths(paths))
    const offModel = window.api.onModelProgress((p) => setModelDl(p.percent >= 100 || p.error ? null : p))
    return () => {
      offJobs()
      offOpen()
      offModel()
    }
  }, [addPaths])

  // Whole-window drag and drop, plus paste.
  useEffect(() => {
    const hasFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes('Files')
    const onEnter = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      e.preventDefault()
      dragDepth.current++
      setDragging(true)
    }
    const onOver = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onLeave = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (dragDepth.current === 0) setDragging(false)
    }
    const onDrop = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)
      const paths = Array.from(e.dataTransfer?.files ?? []).map((f) => window.api.pathForFile(f))
      void addPaths(paths)
      setTab('convert')
    }
    const onPaste = (e: ClipboardEvent): void => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      const items = Array.from(e.clipboardData?.files ?? [])
      if (items.length) {
        const paths = items.map((f) => window.api.pathForFile(f)).filter(Boolean)
        if (paths.length) {
          void addPaths(paths)
          return
        }
      }
      void window.api.readClipboardImage().then((p) => {
        if (p) void addPaths([p])
        else toast('Nothing to paste: copy an image or image files first')
      })
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('paste', onPaste)
    }
  }, [addPaths, toast])

  // Theme
  useEffect(() => {
    if (!settings) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      const t = settings.theme === 'system' ? (mq.matches ? 'dark' : 'light') : settings.theme
      document.documentElement.dataset.theme = t
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings])

  // Window material: follow what the main process actually applied, never the bare setting, so
  // the page only goes transparent when the window really is.
  useEffect(() => {
    const set = (e: string): void => {
      if (e !== 'none') document.documentElement.dataset.effect = e
      else delete document.documentElement.dataset.effect
    }
    void window.api.windowEffect().then(set)
    return window.api.onWindowEffect(set)
  }, [])

  // Rendering budget: lite on small machines or by choice (see lib/effects.ts).
  useEffect(() => {
    if (!settings) return
    const apply = (): void => {
      document.documentElement.dataset.effects = pickEffects(settings.effects, readDeviceCaps())
    }
    apply()
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings?.effects])

  // Ambient motion costs GPU time on every frame; run it only while someone is actually here.
  useEffect(() => {
    const root = document.documentElement
    let timer: ReturnType<typeof setTimeout> | null = null
    const idle = (): void => {
      root.dataset.idle = '1'
    }
    const awake = (): void => {
      if (document.hidden || !document.hasFocus()) return
      delete root.dataset.idle
      if (timer) clearTimeout(timer)
      timer = setTimeout(idle, 20_000)
    }
    const onVisibility = (): void => (document.hidden ? idle() : awake())
    window.addEventListener('focus', awake)
    window.addEventListener('blur', idle)
    document.addEventListener('visibilitychange', onVisibility)
    for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const)
      window.addEventListener(ev, awake, { passive: true })
    awake()
    return () => {
      if (timer) clearTimeout(timer)
      window.removeEventListener('focus', awake)
      window.removeEventListener('blur', idle)
      document.removeEventListener('visibilitychange', onVisibility)
      for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const) window.removeEventListener(ev, awake)
    }
  }, [])

  // Stable callbacks, so memoised tiles and rows are not re-rendered by a new function each time.
  const removeFile = useCallback((id: string) => setFiles((f) => f.filter((x) => x.id !== id)), [])
  const clearFiles = useCallback(() => setFiles([]), [])
  const closeCompare = useCallback(() => setCompare(null), [])

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = await window.api.saveSettings(patch)
    setSettings(next)
  }, [])

  const convertFiles = useCallback(
    async (targets: ImageFile[]) => {
      if (!settings || !targets.length) return
      const o: ConvertOptions = {
        format: settings.format,
        quality: settings.quality,
        maxSize: settings.maxSize,
        removeBackground: settings.removeBackground,
        bgModel: settings.bgModel,
        bgFill: settings.bgFill,
        outputMode: settings.outputMode,
        outputDir: settings.outputDir,
        suffix: settings.suffix,
        overwrite: settings.overwrite
      }
      if (o.removeBackground) {
        const st = await window.api.modelStatus(o.bgModel)
        if (!st.ready) {
          setModelDl({ model: o.bgModel, stage: 'Preparing', percent: 0 })
          try {
            await window.api.ensureModel(o.bgModel)
          } catch (e) {
            setModelDl(null)
            toast(`Could not download the model: ${(e as Error).message}`, 'err')
            return
          }
          setModelDl(null)
        }
      }
      await window.api.addJobs(
        targets.map((f) => ({ fileId: f.id, path: f.path })),
        o
      )
      toast(`${targets.length} ${targets.length === 1 ? 'image' : 'images'} queued`, 'ok')
    },
    [settings, toast]
  )

  // Automation hook for scripted checks (remote debugging): mirrors what drops and clicks do.
  useEffect(() => {
    ;(window as unknown as { facetTest: unknown }).facetTest = { addPaths, updateSettings, setTab, convertFiles, files }
  }, [addPaths, updateSettings, convertFiles, files])

  const activeCount = useMemo(() => jobs.filter((j) => j.status === 'queued' || j.status === 'working').length, [jobs])

  const ctx = useMemo(() => (settings ? { settings, updateSettings, toast, goTo: setTab } : null), [settings, updateSettings, toast])

  // Scroll-edge fades (as in the first installer): an edge fades only while content continues past
  // it, so the reflection band below it never ends on a hard line. See .content in the CSS.
  const contentRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    let raf = 0
    const update = (): void => {
      raf = 0
      const atTop = el.scrollTop <= 2
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 2
      el.style.setProperty('--fade-top', atTop ? '0px' : '40px')
      el.style.setProperty('--fade-bottom', atBottom ? '0px' : '56px')
    }
    const schedule = (): void => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    el.addEventListener('scroll', schedule, { passive: true })
    const ro = new ResizeObserver(schedule)
    ro.observe(el)
    for (const child of Array.from(el.children)) ro.observe(child)
    update()
    return () => {
      el.removeEventListener('scroll', schedule)
      ro.disconnect()
      if (raf) cancelAnimationFrame(raf)
    }
    // ctx is in the list because the scroller only exists once the settings have loaded.
  }, [tab, ctx])

  return (
    <>
      <Background />
      <div className="app">
        <TitleBar />
        {ctx && (
          <AppContext.Provider value={ctx}>
            <main className="shell">
              <Nav tab={tab} onChange={setTab} badges={{ results: activeCount }} />
              <div ref={contentRef} className="content">
                <div className="tabpane" hidden={tab !== 'convert'} ref={(el) => void (panes.current.convert = el)}>
                  <ConvertTab
                    files={files}
                    jobs={jobs}
                    adding={adding}
                    onAdd={addPaths}
                    onRemove={removeFile}
                    onClear={clearFiles}
                    onConvert={convertFiles}
                    onCompare={setCompare}
                  />
                </div>
                <div className="tabpane" hidden={tab !== 'results'} ref={(el) => void (panes.current.results = el)}>
                  <Suspense fallback={null}>
                    {(secondary || tab === 'results') && <ResultsTab jobs={jobs} files={files} onCompare={setCompare} />}
                  </Suspense>
                </div>
                <div className="tabpane" hidden={tab !== 'settings'} ref={(el) => void (panes.current.settings = el)}>
                  <Suspense fallback={null}>{(secondary || tab === 'settings') && <SettingsTab />}</Suspense>
                </div>
              </div>
            </main>
          </AppContext.Provider>
        )}
      </div>
      <Toasts items={toasts} />
      {dragging && (
        <div className="dragveil">
          <Glass pill className="dragveil__label">
            <ImagePlus size={22} />
            Drop to add images
          </Glass>
        </div>
      )}
      {modelDl && <ModelOverlay progress={modelDl} />}
      {compare && (
        <Suspense fallback={null}>
          <CompareModal job={compare} file={files.find((f) => f.id === compare.fileId)} onClose={closeCompare} />
        </Suspense>
      )}
    </>
  )
}
