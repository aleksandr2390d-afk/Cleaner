import { useLayoutEffect, useRef } from 'react'
import {
  LayoutDashboard,
  ChartPie,
  Copy,
  FileBox,
  BrushCleaning,
  FolderTree,
  Settings2,
  ShieldCheck,
  ScanLine,
  AlertCircle,
  X,
  type LucideIcon,
} from 'lucide-react'
import logo from '../build/mark.svg'
import type { Startup } from '../shared/model'
import { AppContext, useController, useApp, type Page } from './state'
import { Modal, Notice, Progress } from './components/common'
import { Overview } from './pages/Overview'
import { Analyzer, Large } from './pages/Explorer'
import { Duplicates, Organizer } from './pages/Tools'
import { Temporary } from './pages/Temporary'
import { Settings } from './pages/Settings'

const icons: Record<Page, LucideIcon> = {
  overview: LayoutDashboard,
  analyzer: ChartPie,
  duplicates: Copy,
  large: FileBox,
  temp: BrushCleaning,
  organizer: FolderTree,
  settings: Settings2,
}
const pages = {
  overview: Overview,
  analyzer: Analyzer,
  duplicates: Duplicates,
  large: Large,
  temp: Temporary,
  organizer: Organizer,
  settings: Settings,
}

function Nav({ id }: { id: Page }) {
  const { page, navigate, t } = useApp()
  const Icon = icons[id]
  return (
    <button
      className="navBtn"
      title={t(id)}
      aria-current={page === id ? 'page' : undefined}
      data-testid={'nav-' + id}
      onClick={() => navigate(id)}
    >
      <Icon />
      <span>{t(id)}</span>
    </button>
  )
}

function Sidebar() {
  const { t, show, startup } = useApp()
  return (
    <aside>
      <div className="brand">
        <img src={logo} alt="" />
        <span>{t('brand')}</span>
      </div>
      <nav>
        <h2 className="eyebrow">{t('workspace')}</h2>
        <Nav id="overview" />
        <Nav id="analyzer" />
        <h2 className="eyebrow">{t('tools')}</h2>
        <Nav id="duplicates" />
        <Nav id="large" />
        <Nav id="temp" />
        <Nav id="organizer" />
      </nav>
      <div className="sideBottom">
        <Nav id="settings" />
        <button className="privacy" onClick={() => show('privacy')} title={t('privacy')}>
          <ShieldCheck />
          <span>{t('local')}</span>
          <small>{startup.version}</small>
        </button>
      </div>
    </aside>
  )
}

export function App({ startup }: { startup: Startup }) {
  const app = useController(startup)
  const { page, overlay, show, t, progress, result, message, notify } = app
  const root = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (root.current) root.current.scrollTop = 0
  }, [page])
  const Current = pages[page]
  const canScan = page !== 'settings' && page !== 'temp'
  return (
    <AppContext.Provider value={app}>
      <div className={'shell ' + startup.platform}>
        <Sidebar />
        <div className="workspace">
          <div className="titlebar" />
          <main ref={root}>
            <div className="canvas">
              <header>
                <h1>{t(page)}</h1>
                {canScan && (
                  <button
                    className="solid"
                    data-testid="scan"
                    disabled={!!progress}
                    onClick={() => show('scan')}
                  >
                    <ScanLine />
                    {t(progress ? 'scanning' : result ? 'anotherScan' : 'scan')}
                  </button>
                )}
              </header>
              <Progress />
              {canScan && result?.truncated && <Notice warning>{t('limit')}</Notice>}
              <section key={page} className={'page ' + page}>
                <Current />
              </section>
            </div>
          </main>
        </div>
        {overlay && <Modal />}
        {message && (
          <div role="alert" className="toast">
            <AlertCircle />
            <span>{t(message)}</span>
            <button aria-label={t('close')} className="icon-btn" onClick={() => notify(null)}>
              <X />
            </button>
          </div>
        )}
      </div>
    </AppContext.Provider>
  )
}
