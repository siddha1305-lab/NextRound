import { useEffect, useState } from 'react'

interface Debrief {
  id: number
  raw_dump: string
  company: string | null
  round_type: string | null
  extraction_status: string
  created_at: string
}

interface Evidence {
  source: 'debrief' | 'drill'
  question_id: number | null
  debrief_id: number | null
  drill_id: number | null
  company: string | null
  round_type: string | null
  created_at: string
  summary: string
  self_assessment: string
  probe_detail: string | null
}

interface Skill {
  node_id: string
  label: string
  category: string
  score: number
  confidence: number
  trend: 'up' | 'down' | 'flat' | null
  is_pattern: boolean
  pattern_companies: string[]
  evidence: Evidence[]
}

interface Props {
  onNewDebrief: () => void
  onSelectDebrief: (id: number) => void
  onOpenDrills: () => void
}

function scoreTone(score: number): string {
  if (score <= -0.34) return 'bg-red-500'
  if (score < 0.34) return 'bg-amber-400'
  return 'bg-emerald-500'
}

function trendGlyph(trend: Skill['trend']): string {
  if (trend === 'up') return '↗'
  if (trend === 'down') return '↘'
  if (trend === 'flat') return '→'
  return ''
}

function Home({ onNewDebrief, onSelectDebrief, onOpenDrills }: Props) {
  const [skills, setSkills] = useState<Skill[]>([])
  const [debriefs, setDebriefs] = useState<Debrief[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [generatingFor, setGeneratingFor] = useState<number | null>(null)

  useEffect(() => {
    Promise.all([
      fetch('/api/skills').then((res) => (res.ok ? res.json() : Promise.reject(res.status))),
      fetch('/api/debriefs').then((res) => (res.ok ? res.json() : Promise.reject(res.status))),
    ])
      .then(([skillsData, debriefsData]) => {
        setSkills(skillsData)
        setDebriefs(debriefsData)
      })
      .catch(() => setError('Could not load your data.'))
      .finally(() => setLoading(false))
  }, [])

  async function handleGenerateDrill(questionId: number) {
    setGeneratingFor(questionId)
    try {
      const res = await fetch(`/api/questions/${questionId}/drill`, { method: 'POST' })
      if (!res.ok) throw new Error(`${res.status}`)
      onOpenDrills()
    } catch {
      setError('Could not generate a drill — try again.')
      setGeneratingFor(null)
    }
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-medium">NextRound</h1>
        <div className="flex items-center gap-3">
          <button onClick={onOpenDrills} className="text-sm text-neutral-500 hover:text-neutral-900">
            Drills
          </button>
          <button
            onClick={onNewDebrief}
            className="rounded-md bg-neutral-900 text-white px-4 py-2 text-sm font-medium hover:bg-neutral-700"
          >
            New debrief
          </button>
        </div>
      </div>

      {loading && <p className="text-sm text-neutral-500">Loading…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && !error && (
        <>
          <section className="mb-8">
            <h2 className="text-sm font-medium text-neutral-500 mb-3">
              Your skills — weakest first
            </h2>

            {skills.length === 0 && (
              <p className="text-sm text-neutral-400">
                No skill data yet — it builds as you save debriefs.
              </p>
            )}

            <div className="flex flex-col gap-2">
              {skills.map((s) => (
                <div key={s.node_id} className="rounded-md border border-neutral-200">
                  <button
                    onClick={() => setExpanded(expanded === s.node_id ? null : s.node_id)}
                    className="w-full flex items-center gap-3 p-3 text-left hover:bg-neutral-50 rounded-md"
                  >
                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${scoreTone(s.score)}`} />
                    <span className="font-medium text-sm">{s.label}</span>
                    {s.trend && <span className="text-neutral-400 text-sm">{trendGlyph(s.trend)}</span>}
                    {s.is_pattern && (
                      <span className="rounded-full bg-red-50 border border-red-200 text-red-700 text-xs px-2 py-0.5">
                        Pattern · {s.pattern_companies.join(' + ')}
                      </span>
                    )}
                    <span className="ml-auto text-xs text-neutral-400 whitespace-nowrap">
                      {s.confidence} {s.confidence === 1 ? 'data point' : 'data points'}
                    </span>
                  </button>

                  {expanded === s.node_id && (
                    <ul className="border-t border-neutral-100 px-3 py-2 flex flex-col gap-1">
                      {s.evidence.map((e, i) => (
                        <li
                          key={`${e.source}-${e.question_id ?? e.drill_id}-${i}`}
                          className="flex items-center gap-2 py-1 px-2 rounded hover:bg-neutral-50"
                        >
                          <button
                            onClick={() => e.debrief_id != null && onSelectDebrief(e.debrief_id)}
                            disabled={e.debrief_id == null}
                            className="flex-1 min-w-0 text-left text-sm flex items-baseline gap-2"
                          >
                            <span
                              className={`text-xs shrink-0 ${
                                e.self_assessment === 'weak'
                                  ? 'text-red-600'
                                  : e.self_assessment === 'strong'
                                    ? 'text-emerald-600'
                                    : e.self_assessment === 'practiced'
                                      ? 'text-neutral-400 italic'
                                      : 'text-neutral-400'
                              }`}
                            >
                              {e.self_assessment}
                            </span>
                            <span className="text-neutral-700 truncate">{e.summary}</span>
                            <span className="ml-auto text-xs text-neutral-400 shrink-0">
                              {e.company ?? '—'}
                            </span>
                          </button>
                          {e.source === 'debrief' &&
                            e.self_assessment === 'weak' &&
                            e.question_id != null && (
                              <button
                                onClick={() => handleGenerateDrill(e.question_id!)}
                                disabled={generatingFor === e.question_id}
                                className="shrink-0 text-xs text-neutral-500 hover:text-neutral-900 disabled:opacity-40 whitespace-nowrap"
                              >
                                {generatingFor === e.question_id ? 'Generating…' : 'Generate drill'}
                              </button>
                            )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-medium text-neutral-500 mb-3">Debriefs</h2>
            {debriefs.length === 0 && (
              <p className="text-sm text-neutral-400">No debriefs yet — capture your first round.</p>
            )}
            <ul className="divide-y divide-neutral-200">
              {debriefs.map((d) => (
                <li key={d.id}>
                  <button
                    onClick={() => onSelectDebrief(d.id)}
                    className="w-full flex items-center justify-between py-3 hover:bg-neutral-50 -mx-2 px-2 rounded text-left"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm">
                        {d.company ?? 'Unknown company'}
                        <span className="text-neutral-400 font-normal">
                          {' '}
                          · {d.round_type ?? 'unspecified'}
                        </span>
                      </p>
                      <p className="text-sm text-neutral-500 truncate max-w-md">{d.raw_dump}</p>
                    </div>
                    <span className="text-xs text-neutral-400 whitespace-nowrap ml-4">
                      {new Date(d.created_at).toLocaleDateString()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}

export default Home
