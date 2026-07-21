import { useEffect, useState } from 'react'

interface Drill {
  id: number
  taxonomy_node: string
  skill_label: string
  question_summary: string | null
  company: string | null
  prompt: string
  follow_up_probe: string | null
  status: 'open' | 'done'
  created_at: string
  completed_at: string | null
}

interface Props {
  onBack: () => void
}

function Drills({ onBack }: Props) {
  const [drills, setDrills] = useState<Drill[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<number | null>(null)

  useEffect(() => {
    fetch('/api/drills')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then(setDrills)
      .catch(() => setError('Could not load drills.'))
      .finally(() => setLoading(false))
  }, [])

  async function toggleStatus(drill: Drill) {
    const nextStatus = drill.status === 'open' ? 'done' : 'open'
    setUpdatingId(drill.id)
    try {
      const res = await fetch(`/api/drills/${drill.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (!res.ok) throw new Error(`${res.status}`)
      const updated: Drill = await res.json()
      setDrills((ds) => ds.map((d) => (d.id === drill.id ? updated : d)))
    } catch {
      setError('Could not update that drill — try again.')
    } finally {
      setUpdatingId(null)
    }
  }

  const open = drills.filter((d) => d.status === 'open')
  const done = drills.filter((d) => d.status === 'done')

  function DrillCard({ drill }: { drill: Drill }) {
    return (
      <div className="rounded-md border border-neutral-200 p-4 flex flex-col gap-2">
        <div className="flex items-center gap-2 text-xs text-neutral-400">
          <span className="rounded-full border border-neutral-200 px-2 py-0.5">
            {drill.skill_label}
          </span>
          {drill.company && <span>from {drill.company}</span>}
        </div>
        {drill.question_summary && (
          <p className="text-xs text-neutral-400 italic">
            Grounded in: {drill.question_summary}
          </p>
        )}
        <p className="text-sm">{drill.prompt}</p>
        {drill.follow_up_probe && (
          <p className="text-sm text-neutral-500">
            <span className="text-neutral-400">Likely follow-up:</span> {drill.follow_up_probe}
          </p>
        )}
        <button
          onClick={() => toggleStatus(drill)}
          disabled={updatingId === drill.id}
          className={`self-start mt-1 rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${
            drill.status === 'open'
              ? 'bg-neutral-900 text-white hover:bg-neutral-700'
              : 'border border-neutral-300 text-neutral-500 hover:bg-neutral-50'
          }`}
        >
          {updatingId === drill.id ? 'Saving…' : drill.status === 'open' ? 'Mark done' : 'Mark not done'}
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-medium">Drills</h1>
        <button onClick={onBack} className="text-sm text-neutral-500 hover:text-neutral-900">
          ← Home
        </button>
      </div>

      {loading && <p className="text-sm text-neutral-500">Loading…</p>}
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {!loading && drills.length === 0 && !error && (
        <p className="text-sm text-neutral-400">
          No drills yet — generate one from a weak skill on the home screen.
        </p>
      )}

      {open.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-medium text-neutral-500 mb-3">To practice</h2>
          <div className="flex flex-col gap-3">
            {open.map((d) => (
              <DrillCard key={d.id} drill={d} />
            ))}
          </div>
        </section>
      )}

      {done.length > 0 && (
        <section>
          <h2 className="text-sm font-medium text-neutral-500 mb-3">Done</h2>
          <div className="flex flex-col gap-3">
            {done.map((d) => (
              <DrillCard key={d.id} drill={d} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export default Drills
