import { createRoot } from 'react-dom/client'
import { useState, useEffect } from 'react'
import type { Startup } from '../shared/model'
import { translator } from './i18n/messages'
import { App } from './App'
import '@fontsource-variable/inter'
import './styles.css'

function StartupScreen() {
  const [data, setData] = useState<Startup>()
  const [error, setError] = useState(false)
  const t = translator('en')
  function load() {
    setError(false)
    Promise.resolve()
      .then(() => window.cleaner.startup())
      .then(setData)
      .catch(() => setError(true))
  }
  useEffect(load, [])
  if (data) return <App startup={data} />
  return (
    <div className="boot">
      {error ? (
        <>
          {t('startupError')}
          <button className="solid" onClick={load}>
            {t('retry')}
          </button>
        </>
      ) : (
        t('loading')
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<StartupScreen />)
