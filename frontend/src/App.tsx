import { useEffect, useState } from 'react'

type HealthState = 'checking' | 'ok' | 'error'

function App() {
  const [health, setHealth] = useState<HealthState>('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => setHealth(data.status === 'ok' ? 'ok' : 'error'))
      .catch(() => setHealth('error'))
  }, [])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-white text-neutral-900">
      <h1 className="text-2xl font-medium">NextRound</h1>
      <p className="text-sm text-neutral-500">
        backend:{' '}
        <span
          className={
            health === 'ok'
              ? 'text-emerald-600'
              : health === 'error'
                ? 'text-red-600'
                : 'text-neutral-400'
          }
        >
          {health}
        </span>
      </p>
    </div>
  )
}

export default App
