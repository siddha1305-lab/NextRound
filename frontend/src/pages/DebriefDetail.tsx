import { useEffect, useState } from 'react'

interface Debrief {
  id: number
  raw_dump: string
  company: string | null
  round_type: string | null
  duration_minutes: number | null
  overall_mood: string | null
  not_covered: string[]
  extraction_status: string
  created_at: string
}

interface Question {
  id: number
  order_index: number
  summary: string
  verbatim_fragments: string[]
  self_assessment: string
  interviewer_signal: string
  probe_detail: string | null
  topics_raw: string[]
  taxonomy_node: string | null
}

type Taxonomy = Record<string, { category: string; label: string; description: string }>

interface Props {
  id: number
  onBack: () => void
}

function DebriefDetail({ id, onBack }: Props) {
  const [debrief, setDebrief] = useState<Debrief | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [taxonomy, setTaxonomy] = useState<Taxonomy>({})
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    setDebrief(null)
    setQuestions([])
    setError(null)
    Promise.all([
      fetch(`/api/debriefs/${id}`).then((res) => (res.ok ? res.json() : Promise.reject(res.status))),
      fetch(`/api/debriefs/${id}/questions`).then((res) =>
        res.ok ? res.json() : Promise.reject(res.status),
      ),
      fetch('/api/taxonomy').then((res) => (res.ok ? res.json() : Promise.reject(res.status))),
    ])
      .then(([debriefData, questionsData, taxonomyData]) => {
        setDebrief(debriefData)
        setQuestions(questionsData)
        setTaxonomy(taxonomyData)
      })
      .catch(() => setError('Could not load this debrief.'))
  }, [id])

  async function reassignNode(questionId: number, node: string) {
    const previous = questions
    setQuestions((qs) =>
      qs.map((q) => (q.id === questionId ? { ...q, taxonomy_node: node } : q)),
    )
    try {
      const res = await fetch(`/api/questions/${questionId}/node`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taxonomy_node: node }),
      })
      if (!res.ok) throw new Error(`${res.status}`)
    } catch {
      setQuestions(previous)
      setError('Could not update the skill mapping — try again.')
    }
  }

  async function handleDelete() {
    if (
      !window.confirm(
        'Delete this debrief? This also removes any drills grounded in it and its evidence from the skill model. This cannot be undone.',
      )
    ) {
      return
    }
    setDeleting(true)
    try {
      const res = await fetch(`/api/debriefs/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(`${res.status}`)
      onBack()
    } catch {
      setError('Could not delete — try again.')
      setDeleting(false)
    }
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-sm text-neutral-500 hover:text-neutral-900">
          ← Home
        </button>
        {debrief && (
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="text-sm text-red-600 hover:text-red-800 disabled:opacity-40"
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        )}
      </div>

      {error && <p className="text-sm text-red-600 mt-4">{error}</p>}

      {debrief && (
        <div className="mt-4">
          <h1 className="text-2xl font-medium">{debrief.company ?? 'Unknown company'}</h1>
          <p className="text-sm text-neutral-500 mb-4">
            {debrief.round_type ?? 'unspecified'}
            {debrief.duration_minutes != null && <> · {debrief.duration_minutes} min</>} ·{' '}
            {new Date(debrief.created_at).toLocaleString()}
          </p>

          {questions.length > 0 && (
            <div className="flex flex-col gap-3 mb-6">
              <h2 className="text-sm font-medium text-neutral-500">Questions</h2>
              {questions.map((q) => (
                <div key={q.id} className="rounded-md border border-neutral-200 p-4">
                  <p className="text-sm font-medium mb-2">{q.summary}</p>
                  <div className="flex flex-wrap gap-2 text-xs mb-3">
                    <span
                      className={`rounded-full px-2 py-0.5 border ${
                        q.self_assessment === 'weak'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : q.self_assessment === 'strong'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-500'
                      }`}
                    >
                      self: {q.self_assessment}
                    </span>
                    <span className="rounded-full px-2 py-0.5 border border-neutral-200 bg-neutral-50 text-neutral-500">
                      signal: {q.interviewer_signal}
                    </span>
                    {q.topics_raw.map((t) => (
                      <span
                        key={t}
                        className="rounded-full px-2 py-0.5 border border-neutral-200 text-neutral-500"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  {q.probe_detail && (
                    <p className="text-sm text-neutral-600 mb-3">
                      <span className="text-neutral-400">Pushed on:</span> {q.probe_detail}
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-neutral-400">Skill:</label>
                    <select
                      value={q.taxonomy_node ?? ''}
                      onChange={(e) => reassignNode(q.id, e.target.value)}
                      className="rounded-md border border-neutral-300 p-1.5 text-xs"
                    >
                      <option value="" disabled>
                        Unmapped
                      </option>
                      {Object.entries(taxonomy).map(([nodeId, node]) => (
                        <option key={nodeId} value={nodeId}>
                          {node.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}

          {debrief.not_covered.length > 0 && (
            <p className="text-sm text-neutral-500 mb-4">
              <span className="text-neutral-400">Not covered:</span>{' '}
              {debrief.not_covered.join(', ')}
            </p>
          )}

          <details className="text-sm">
            <summary className="cursor-pointer text-neutral-500">Original dump</summary>
            <p className="mt-2 whitespace-pre-wrap leading-relaxed border border-neutral-200 rounded-md p-4">
              {debrief.raw_dump}
            </p>
          </details>
        </div>
      )}
    </div>
  )
}

export default DebriefDetail
