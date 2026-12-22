import { memo } from 'react'
import { ChevronDown, HardDrive, RefreshCw, LoaderCircle, AlertCircle } from 'lucide-react'
import { useApp } from '../state'

// A decorative line study, separate from the measured capacity gauge.
const Contour = memo(function Contour() {
  return (
    <svg
      className="contour"
      viewBox="0 0 480 260"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wave" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#8965ff" stopOpacity="0" />
          <stop offset=".26" stopColor="#9b6bff" stopOpacity=".5" />
          <stop offset=".61" stopColor="#755bff" />
          <stop offset=".81" stopColor="#598aff" />
          <stop offset="1" stopColor="#52e1fa" />
        </linearGradient>
        <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".75" fill="var(--faint)" />
        </pattern>
      </defs>
      <rect width="480" height="260" opacity=".22" fill="url(#grid)" />
      {Array.from({ length: 44 }, (_, i) => {
        const p = i / 43
        return (
          <path
            key={i}
            d={`M-12 ${168 + 100 * p} C 90 ${175 - 27 * p}, 115 ${107 - 50 * p}, 236 ${156 + 36 * p} S 385 ${28 + 165 * p}, 495 ${52 + 5 * p + 76 * p * p}`}
            stroke="url(#wave)"
            strokeWidth={i % 7 === 1 ? 1.35 : 0.87}
            opacity={0.88 - 0.6 * p}
          />
        )
      })}
    </svg>
  )
})

function Gauge({ fraction }: { fraction: number }) {
  const { t, fmt } = useApp()
  const percent = fmt.num(fraction * 100)
  const count = 84
  return (
    <div className="gauge" role="img" aria-label={t('utilization') + ' ' + percent + '%'}>
      <svg viewBox="0 0 220 220" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="meter" x1="0" y1=".1" x2=".95" y2=".82">
            <stop stopColor="#ac79ff" />
            <stop offset=".42" stopColor="#8861ff" />
            <stop offset=".72" stopColor="#6685ff" />
            <stop offset="1" stopColor="#52dbfc" />
          </linearGradient>
          <mask id="ticks">
            {Array.from({ length: count }, (_, i) => (
              <path
                d="M110 10 L110 32"
                stroke="white"
                strokeWidth="4.65"
                strokeLinecap="round"
                transform={`rotate(${(i * 360) / count} 110 110)`}
                key={i}
              />
            ))}
          </mask>
        </defs>
        <g mask="url(#ticks)">
          <circle cx="110" cy="110" r="89" stroke="var(--meter)" strokeWidth="32" />
          <circle
            cx="110"
            cy="110"
            r="89"
            stroke="url(#meter)"
            strokeWidth="32"
            strokeDasharray={100 * fraction + ' 100'}
            pathLength="100"
            transform="rotate(-92.14 110 110)"
          />
        </g>
      </svg>
      <div>
        <strong>
          {percent}
          <span>%</span>
        </strong>
        <small>{t('utilization')}</small>
      </div>
    </div>
  )
}

export function Disk() {
  const { t, fmt, volumes, volume, setDisk, loading, refresh } = useApp()
  if (!volume)
    return (
      <div className="panel hero fallback">
        {loading ? (
          <LoaderCircle className="spin" />
        ) : (
          <>
            <AlertCircle />
            {t('driveError')}
            <button className="secondary" onClick={refresh}>
              {t('retry')}
            </button>
          </>
        )}
      </div>
    )
  const used = volume.total - volume.available
  const label = (root: string) =>
    t('disk') + ' (' + (root.endsWith('\\') ? root.slice(0, -1) : root) + ')'
  return (
    <div className="panel hero">
      <Contour />
      <Gauge fraction={used / volume.total} />
      <div className="diskData">
        <label className="diskName">
          <HardDrive size={21} />
          <span className="truncate">{label(volume.root)}</span>
          {volumes.length > 1 && (
            <>
              <ChevronDown size={16} />
              <select
                aria-label={t('disk')}
                value={volume.root}
                onChange={(e) => setDisk(e.target.value)}
              >
                {volumes.map((v) => (
                  <option key={v.root} value={v.root}>
                    {label(v.root)}
                  </option>
                ))}
              </select>
            </>
          )}
        </label>
        <p>
          {fmt.bytes(volume.total)} {t('capacity')}
        </p>
        <div className="diskMetrics">
          <div>
            <span>
              <i />
              {t('used')}
            </span>
            <strong>{fmt.bytes(used)}</strong>
          </div>
          <div>
            <span>
              <i />
              {t('available')}
            </span>
            <strong>{fmt.bytes(volume.available)}</strong>
          </div>
        </div>
      </div>
      <button
        className="icon-btn refresh"
        title={t('refresh')}
        aria-label={t('refresh')}
        disabled={loading}
        onClick={refresh}
      >
        <RefreshCw className={loading ? 'spin' : ''} />
      </button>
    </div>
  )
}
