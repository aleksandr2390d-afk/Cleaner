import {
  ChevronRight,
  Clock3,
  Copy,
  FileBox,
  Layers,
  ScanLine,
  CircleCheck,
  CircleX,
  CircleStop,
  AlertCircle,
  type LucideIcon,
} from 'lucide-react'
import { useApp, type Activity, type Page } from '../state'
import { Disk } from '../components/Disk'
import type { Key } from '../i18n/messages'

function Metric({
  icon: Icon,
  label,
  go,
  tone,
  value,
}: {
  icon: LucideIcon
  label: Key
  go: Page
  tone: string
  value?: string
}) {
  const { t, navigate, result } = useApp()
  const desc = value ?? t(result || go !== 'large' ? 'notChecked' : 'waiting')
  return (
    <button className="metric" onClick={() => navigate(go)} title={t(label) + ' · ' + desc}>
      <div className={'metricIcon ' + tone}>
        <Icon />
      </div>
      <div>
        <span>{t(label)}</span>
        <strong aria-label={desc}>{value ?? '—'}</strong>
      </div>
      <ChevronRight className="arrow" />
    </button>
  )
}

const activityIcons = {
  completed: CircleCheck,
  failed: CircleX,
  incomplete: AlertCircle,
  interrupted: CircleStop,
}
function ActivityRow({ item }: { item: Activity }) {
  const { t, fmt } = useApp()
  const Icon = activityIcons[item.event]
  return (
    <div className={'activityRow ' + item.event}>
      <Icon />
      <div className="grow min-w-0">
        <b>{t(item.event)}</b>
        <p className="truncate" title={item.root}>
          {item.root}
        </p>
      </div>
      {item.count !== undefined && (
        <small>
          {t('files')} {fmt.num(item.count)}
        </small>
      )}
      <time>{fmt.time(item.at)}</time>
    </div>
  )
}

function EmptyActivity() {
  const { t } = useApp()
  return (
    <div className="activityEmpty">
      <div className="activityArtwork" aria-hidden="true">
        <svg
          viewBox="0 0 108 70"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.5"
        >
          <path d="M9 29h6m-3-3v6M88 46h8m-4-4v8M78 11h6m-3-3v6" />
          <path d="M29 53H18m-5 0h-2M88 23h7M20 14l3 3m71 15h2" />
          <circle cx="22" cy="39" r="1.4" />
          <circle cx="68" cy="6" r="1" />
          <path
            d="M31 30V19q0-4 4-4h11l6 6h21q4 0 4 4v26q0 5-5 5H35q-4 0-4-4Z"
            fill="var(--art)"
            stroke="var(--artLine)"
            strokeWidth="2"
          />
          <rect x="36" y="26" width="36" height="18" rx="3" fill="var(--artLine)" />
          <path
            d="M27 33q0-3 3-3h47q4 0 4 3l-4 19q-1 5-5 5H36q-5 0-5-5Z"
            fill="var(--art)"
            strokeWidth="2"
            stroke="var(--artLine)"
          />
        </svg>
        <ScanLine />
      </div>
      <h3>{t('emptyActivity')}</h3>
      <p>{t('emptyBody')}</p>
    </div>
  )
}

export function Overview() {
  const { t, result, prefs, fmt, activity } = useApp()
  const large =
    result &&
    (result.minSizeMB === prefs.minSizeMB
      ? result.largeCount
      : result.items.filter((i) => i.kind === 'file' && i.size >= prefs.minSizeMB * 1048576).length)
  return (
    <>
      <Disk />
      <div className="sectionHeading">
        <h2>{t('summary')}</h2>
        <span data-testid={result ? 'last-scan' : undefined}>
          <Clock3 />
          {result ? t('last') + ' · ' + fmt.stamp(result.finishedAt) : t('never')}
        </span>
      </div>
      <div className="panel metrics">
        <Metric
          icon={FileBox}
          label="large"
          tone="violet"
          go="large"
          value={large === null ? undefined : fmt.num(large)}
        />
        <Metric icon={Copy} label="groups" tone="blue" go="duplicates" />
        <Metric icon={Layers} label="reclaimable" tone="cyan" go="temp" />
      </div>
      <div className="sectionHeading">
        <h2>{t('recent')}</h2>
        {!!activity.length && <span>{t('session')}</span>}
      </div>
      <div className="panel activity">
        {activity.length ? (
          activity.map((item) => <ActivityRow item={item} key={item.at} />)
        ) : (
          <EmptyActivity />
        )}
      </div>
    </>
  )
}
