import { Monitor, Moon, Sun, X, ShieldCheck, ChevronRight } from 'lucide-react'
import { useApp } from '../state'
import { Threshold } from '../components/common'
import logo from '../../build/mark.svg'

const modes = [
  [Moon, 'dark'],
  [Sun, 'light'],
  [Monitor, 'system'],
] as const

export function Settings() {
  const { t, prefs, save, saving, choose, show, startup } = useApp()
  return (
    <>
      <h2>{t('general')}</h2>
      <div className="panel settingsBlock">
        <div className="optionLine">
          <span>{t('language')}</span>
          <div className="segments">
            {(['en', 'ru'] as const).map((lang) => (
              <button
                key={lang}
                data-testid={'lang-' + lang}
                aria-pressed={prefs.language === lang}
                disabled={saving}
                onClick={() => save({ language: lang })}
              >
                {t(lang)}
              </button>
            ))}
          </div>
        </div>
        <div className="optionLine">
          <span>{t('theme')}</span>
          <div className="segments">
            {modes.map(([Icon, theme]) => (
              <button
                key={theme}
                data-testid={'theme-' + theme}
                disabled={saving}
                aria-pressed={prefs.theme === theme}
                onClick={() => save({ theme })}
              >
                <Icon />
                {t(theme)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <h2>{t('scanPrefs')}</h2>
      <div className="panel settingsBlock">
        <div className="optionLine">
          <div className="grow min-w-0">
            <span>{t('defaultFolder')}</span>
            <small className="truncate" title={prefs.defaultFolder ?? undefined}>
              {prefs.defaultFolder ?? t('unset')}
            </small>
          </div>
          {prefs.defaultFolder && (
            <button
              className="icon-btn"
              disabled={saving}
              title={t('reset')}
              aria-label={t('reset')}
              onClick={() => save({ defaultFolder: null })}
            >
              <X />
            </button>
          )}
          <button
            className="secondary"
            disabled={saving}
            onClick={async () => {
              const path = await choose()
              if (path) void save({ defaultFolder: path })
            }}
          >
            {t('change')}
          </button>
        </div>
        <div className="optionLine">
          <div>
            <span>{t('dotFiles')}</span>
            <small>{t('dotBody')}</small>
          </div>
          <button
            role="switch"
            className="switch"
            disabled={saving}
            aria-checked={prefs.includeHidden}
            aria-label={t('dotFiles')}
            onClick={() => save({ includeHidden: !prefs.includeHidden })}
          >
            <i />
          </button>
        </div>
        <div className="optionLine">
          <span>{t('thresholdSet')}</span>
          <Threshold />
        </div>
      </div>
      <h2>{t('about')}</h2>
      <div className="panel settingsBlock">
        <div className="optionLine">
          <span className="flex items-center gap-3">
            <img src={logo} alt="" width={24} />
            {t('brand')}
          </span>
          <small>
            {t('version')} {startup.version} · {t('readOnly')}
          </small>
        </div>
        <button className="optionLine link" onClick={() => show('privacy')}>
          <span className="flex items-center gap-3">
            <ShieldCheck className="cyan" size={22} />
            {t('privacy')}
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
    </>
  )
}
