import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import type { Preferences, ScanProgress, ScanResult, Startup, Volume } from '../shared/model'
import { formatters } from './files'
import { translator, type Key } from './i18n/messages'

export type Page = 'overview' | 'analyzer' | 'duplicates' | 'large' | 'temp' | 'organizer' | 'settings'
export type Overlay = 'scan' | 'privacy' | null
export type Activity = {
  event: 'completed' | 'incomplete' | 'interrupted' | 'failed'
  root: string
  at: number
  count?: number
}

function useAppearance(prefs: Preferences) {
  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => {
      document.documentElement.lang = prefs.language
      document.documentElement.dataset.theme =
        prefs.theme === 'system' ? (media.matches ? 'dark' : 'light') : prefs.theme
    }
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [prefs.theme, prefs.language])
}

export function useController(startup: Startup) {
  const [prefs, setPrefs] = useState(startup.preferences)
  const [page, navigate] = useState<Page>('overview')
  const [overlay, show] = useState<Overlay>(null)
  const [message, notify] = useState<Key | null>(startup.settingsWarning ? 'settingsError' : null)
  const [volumes, setVolumes] = useState<Volume[]>([])
  const [loading, setLoading] = useState(true)
  const [disk, setDisk] = useState('')
  const [progress, update] = useState<ScanProgress | null>(null)
  const [current, setCurrent] = useState('')
  const [result, setResult] = useState<ScanResult | null>(null)
  const [activity, setActivity] = useState<Activity[]>([])
  const [canceling, setCanceling] = useState(false)
  const [saving, setSaving] = useState(false)
  const [destination, setDestination] = useState<string | null>(null)
  const [grouping, setGrouping] = useState<'category' | 'extension'>('category')
  const t = useMemo(() => translator(prefs.language), [prefs.language])
  const fmt = useMemo(() => formatters(t, prefs.language), [prefs.language, t])
  useAppearance(prefs)
  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setVolumes(await window.cleaner.volumes())
    } catch {
      setVolumes([])
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void refresh()
    // IPC progress events can reach the renderer after the invoke promise resolves.
    return window.cleaner.onProgress((next) => update((previous) => (previous ? next : null)))
  }, [refresh])
  async function save(change: Partial<Preferences>) {
    if (saving) return
    const next = { ...prefs, ...change }
    setSaving(true)
    try {
      await window.cleaner.savePreferences(next)
      setPrefs(next)
    } catch {
      notify('saveError')
    } finally {
      setSaving(false)
    }
  }
  async function choose() {
    try {
      return await window.cleaner.chooseFolder()
    } catch {
      notify('pickError')
      return null
    }
  }
  async function reveal(item: string) {
    try {
      await window.cleaner.reveal(item)
    } catch {
      notify('revealError')
    }
  }
  const record = (entry: Activity) => setActivity((list) => [entry, ...list].slice(0, 30))
  async function scan(root: string) {
    if (progress) return
    show(null)
    notify(null)
    setCurrent(root)
    update({ files: 0, folders: 0, bytes: 0, skipped: 0 })
    try {
      const found = await window.cleaner.scan(root)
      if (found) {
        const discovered = await window.cleaner.volumes().catch(() => null)
        setResult(found)
        record({
          event: found.truncated ? 'incomplete' : 'completed',
          root,
          at: found.finishedAt,
          count: found.files,
        })
        if (discovered) {
          setVolumes(discovered)
          const match = discovered
            .filter((v) => root.startsWith(v.root))
            .sort((a, b) => b.root.length - a.root.length)[0]
          if (match) setDisk(match.root)
        } else notify('driveError')
      } else record({ event: 'interrupted', root, at: Date.now() })
    } catch {
      notify('scanError')
      record({ event: 'failed', root, at: Date.now() })
    } finally {
      update(null)
      setCanceling(false)
    }
  }
  async function cancel() {
    setCanceling(true)
    try {
      await window.cleaner.cancel()
    } catch {
      notify('cancelError')
      setCanceling(false)
    }
  }
  return {
    page,
    navigate,
    overlay,
    show,
    prefs,
    save,
    saving,
    startup,
    t,
    fmt,
    volumes,
    loading,
    refresh,
    volume: volumes.find((v) => v.root === disk) ?? volumes[0],
    setDisk,
    choose,
    scan,
    cancel,
    progress,
    canceling,
    current,
    result,
    activity,
    message,
    notify,
    reveal,
    destination,
    setDestination,
    grouping,
    setGrouping,
  }
}
export const AppContext = createContext<ReturnType<typeof useController> | null>(null)
export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw Error('Missing context')
  return context
}
