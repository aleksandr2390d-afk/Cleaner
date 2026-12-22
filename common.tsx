import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlertCircle,
  X,
  FolderOpen,
  HardDrive,
  ChevronRight,
  ScanLine,
  ShieldCheck,
  Info,
  LoaderCircle,
  FileSearch,
  type LucideIcon,
} from 'lucide-react'
import { useApp } from '../state'
import type { Key } from '../i18n/messages'

export function Modal() {
  const { t, fmt, show, overlay, volumes, choose, scan, prefs, loading } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-heading"
      onCancel={() => show(null)}
      onClick={(e) => {
        if (e.target === ref.current) show(null)
      }}
    >
      <div className="dialogBody">
        <button className="icon-btn close" aria-label={t('close')} onClick={() => show(null)}>
          <X />
        </button>
        {overlay === 'scan' ? (
          <>
            <div className="emblem">
              <ScanLine />
            </div>
            <h2 id="modal-heading">{t('where')}</h2>
            <p>{t('scanHelp')}</p>
            <button
              data-testid="choose-and-scan"
              className="choice choose"
              onClick={async () => {
                const path = await choose()
                if (path) void scan(path)
                else show(null)
              }}
            >
              <FolderOpen />
              <span>
                <b>{t('pick')}</b>
                <small>{t('pickBody')}</small>
              </span>
              <ChevronRight />
            </button>
            {prefs.defaultFolder && (
              <button className="choice" onClick={() => scan(prefs.defaultFolder!)}>
                <FolderOpen />
                <span>
                  <b>{t('defaultFolder')}</b>
                  <small title={prefs.defaultFolder}>{prefs.defaultFolder}</small>
                </span>
                <ChevronRight />
              </button>
            )}
            <h3 className="eyebrow">{t('drives')}</h3>
            {!volumes.length && <p>{t(loading ? 'loading' : 'driveError')}</p>}
            {volumes.map((v) => (
              <button key={v.root} className="choice" onClick={() => scan(v.root)}>
                <HardDrive />
                <span>
                  <b>
                    {t('disk')} ({v.root})
                  </b>
                  <small>
                    {fmt.bytes(v.available)} {t('available').toLowerCase()}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="emblem cyan">
              <ShieldCheck />
            </div>
            <h2 id="modal-heading">{t('privacy')}</h2>
            <p>{t('privacyBody')}</p>
            <p>{t('storageBody')}</p>
          </>
        )}
      </div>
    </dialog>
  )
}

export function Notice({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  const Icon = warning ? AlertCircle : Info
  return (
    <div className={'note ' + (warning ? 'warning' : '')}>
      <Icon size={17} />
      <span>{children}</span>
    </div>
  )
}

export function Progress() {
  const { progress, fmt, t, cancel, canceling, current } = useApp()
  if (!progress) return null
  return (
    <div className="progress panel" role="status">
      <LoaderCircle className="spin accent" />
      <div className="min-w-0 flex-1">
        <div className="truncate">
          <b>{t('scanning')}</b> · {current}
        </div>
        <small>
          {t('files')} {fmt.num(progress.files)} · {t('folders')} {fmt.num(progress.folders)} ·{' '}
          {fmt.bytes(progress.bytes)}
        </small>
      </div>
      <button className="secondary" disabled={canceling} onClick={cancel}>
        {t(canceling ? 'cancelling' : 'cancel')}
      </button>
    </div>
  )
}
export function Empty({
  icon: Icon = FileSearch,
  title,
  body,
  scan = false,
}: {
  icon?: LucideIcon
  title: Key
  body: Key
  scan?: boolean
}) {
  const { t, show, progress } = useApp()
  return (
    <div className="empty panel">
      <div className="emptyIcon">
        <Icon />
      </div>
      <h2>{t(title)}</h2>
      <p>{t(body)}</p>
      {scan && (
        <button className="secondary" disabled={!!progress} onClick={() => show('scan')}>
          <FolderOpen />
          {t('scanFolder')}
        </button>
      )}
    </div>
  )
}

export function Threshold() {
  const { prefs, save, t, saving } = useApp()
  const [input, setInput] = useState(String(prefs.minSizeMB))
  const valid = /^\d+$/.test(input) && +input > 0 && +input <= 1_048_576
  useEffect(() => setInput(String(prefs.minSizeMB)), [prefs.minSizeMB, saving])
  return (
    <label className="threshold" title={t('thresholdInfo')}>
      <input
        type="number"
        step={1}
        min={1}
        max={1048576}
        value={input}
        aria-label={t('thresholdSet')}
        aria-invalid={!valid}
        onChange={(event) => setInput(event.target.value)}
        onBlur={() => {
          if (valid && Number(input) !== prefs.minSizeMB) void save({ minSizeMB: Number(input) })
          else setInput(String(prefs.minSizeMB))
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setInput(String(prefs.minSizeMB))
        }}
      />
      <span>{t('mb')}</span>
    </label>
  )
}

export function FolderSummary() {
  const { result, t, fmt } = useApp()
  if (!result) return null
  return (
    <div className="sourceLine panel">
      <FolderOpen />
      <strong className="truncate" title={result.root}>
        {result.root}
      </strong>
      <span>
        {t('files')} <b>{fmt.num(result.files)}</b>
      </span>
      <span>
        {t('folders')} <b>{fmt.num(result.folders)}</b>
      </span>
      <b>{fmt.bytes(result.bytes)}</b>
      {!!result.skipped && (
        <span title={t('skipHelp')}>
          {t('skips')} {fmt.num(result.skipped)}
        </span>
      )}
    </div>
  )
}
