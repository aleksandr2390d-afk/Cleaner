import { useState } from 'react'
import {
  ChevronDown,
  FolderLock,
  ListChecks,
  ShieldCheck,
  FolderClock,
  LoaderCircle,
  ScanLine,
} from 'lucide-react'
import type { TempPreview } from '../../shared/model'
import { useApp } from '../state'
import { nameOf } from '../files'
import { Notice } from '../components/common'
import { Incremental } from './Explorer'

const safeguards = [
  [FolderLock, 'tempScope', 'tempScopeBody'],
  [ShieldCheck, 'tempExclude', 'tempExcludeBody'],
  [ListChecks, 'tempConfirm', 'tempConfirmBody'],
] as const

function Preview({ data }: { data: TempPreview }) {
  const { t, fmt } = useApp()
  const [selected, select] = useState(new Set<string>())
  const total = data.items.reduce((sum, item) => sum + (selected.has(item.path) ? item.size : 0), 0)
  return (
    <>
      {data.truncated && <Notice warning>{t('tempLimit')}</Notice>}
      <div className="tempResult panel">
        <div className="sourceLine">
          <strong className="truncate" title={data.root}>
            {data.root}
          </strong>
          <span>
            {t('skips')} {fmt.num(data.skipped)}
          </span>
          <time>{fmt.stamp(data.checkedAt)}</time>
        </div>
        {data.items.length ? (
          <>
            <div className="optionLine">
              <b>
                {t('tempMatches')} · {fmt.num(data.items.length)}
              </b>
              <span>
                {t('selected')} {selected.size} · {fmt.bytes(total)}
              </span>
            </div>
            <Incremental
              items={data.items}
              render={(item) => (
                <label className="groupRow" key={item.path} title={item.path}>
                  <input
                    type="checkbox"
                    checked={selected.has(item.path)}
                    onChange={(event) => {
                      const next = new Set(selected)
                      if (event.target.checked) next.add(item.path)
                      else next.delete(item.path)
                      select(next)
                    }}
                  />
                  <div className="truncate">{nameOf(item.path)}</div>
                  <b>{fmt.bytes(item.size)}</b>
                  <time>{fmt.stamp(item.modified)}</time>
                </label>
              )}
            />
          </>
        ) : (
          <div className="optionLine">{t('tempNone')}</div>
        )}
      </div>
    </>
  )
}

export function Temporary() {
  const { t } = useApp()
  const [preview, setPreview] = useState<TempPreview>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function inspect() {
    setBusy(true)
    setError(false)
    setPreview(undefined)
    try {
      const report = await window.cleaner.inspectTemp()
      if (report) setPreview(report)
      else setError(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <p className="intro">{t('tempIntro')}</p>
      <div className="tempScope panel">
        <div className="metricIcon violet">
          <FolderClock />
        </div>
        <div>
          <h3>{t('tempTitle')}</h3>
          <p>{t('tempDetails')}</p>
        </div>
        <button className="solid" disabled={busy} onClick={inspect}>
          {busy ? <LoaderCircle className="spin" /> : <ScanLine />}
          {t(busy ? 'loading' : 'tempAction')}
        </button>
      </div>
      {error ? <Notice warning>{t('tempError')}</Notice> : <Notice>{t('tempNotice')}</Notice>}
      {preview && <Preview data={preview} />}
      <div className="sectionHeading">
        <h2>{t('tempPolicy')}</h2>
      </div>
      <div className="groupList panel rules">
        {safeguards.map(([Icon, title, body]) => (
          <details key={title}>
            <summary>
              <Icon />
              <b>{t(title)}</b>
              <ChevronDown />
            </summary>
            <p>{t(body)}</p>
          </details>
        ))}
      </div>
    </>
  )
}
