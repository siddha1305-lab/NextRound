import { useEffect, useState, type FormEvent } from 'react'

const ROUND_TYPE_LABELS: Record<string, string> = {
  coding: 'Coding',
  system_design: 'System design',
  behavioral: 'Behavioral',
  product_collab: 'Product collab',
  hiring_manager: 'Hiring manager',
  other: 'Other',
}
const ALL_ROUND_TYPES = Object.keys(ROUND_TYPE_LABELS)

const MIN_WORDS = 25

function countWords(text: string): number {
  const trimmed = text.trim()
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length
}

interface Props {
  onSaved: (id: number) => void
  onCancel: () => void
}

function Capture({ onSaved, onCancel }: Props) {
  const [rawDump, setRawDump] = useState('')
  const [company, setCompany] = useState('')
  const [roundType, setRoundType] = useState('')
  const [companySuggestions, setCompanySuggestions] = useState<string[]>([])
  const [roundTypeOrder, setRoundTypeOrder] = useState<string[]>(ALL_ROUND_TYPES)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/debriefs/suggestions')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: { companies: string[]; round_types: string[] }) => {
        setCompanySuggestions(data.companies)
        const rest = ALL_ROUND_TYPES.filter((rt) => !data.round_types.includes(rt))
        setRoundTypeOrder([...data.round_types, ...rest])
      })
      .catch(() => {
        // Suggestions are a convenience, not required to capture — fail silently.
      })
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/debriefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_dump: rawDump, company, round_type: roundType }),
      })
      if (!res.ok) throw new Error(`${res.status}`)
      const created: { id: number } = await res.json()
      onSaved(created.id)
    } catch {
      setError('Could not save — your dump is still here, try again.')
      setSubmitting(false)
    }
  }

  const wordCount = countWords(rawDump)
  const meetsMinLength = wordCount >= MIN_WORDS
  const canSave = meetsMinLength && company.trim().length > 0 && roundType.length > 0

  return (
    <div className="min-h-screen bg-white text-neutral-900 max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-medium">New debrief</h1>
        <button onClick={onCancel} className="text-sm text-neutral-500 hover:text-neutral-900">
          Cancel
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <textarea
            autoFocus
            value={rawDump}
            onChange={(e) => setRawDump(e.target.value)}
            placeholder="Brain-dump the round — questions asked, how you felt about each, anything the interviewer pushed on, what you didn't get to…"
            rows={10}
            className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
          <p className={`mt-1 text-xs ${meetsMinLength ? 'text-neutral-400' : 'text-amber-600'}`}>
            {meetsMinLength
              ? `${wordCount} words`
              : `${wordCount}/${MIN_WORDS} words — add a bit more detail so there's enough to work with.`}
          </p>
        </div>

        <div className="flex gap-3">
          <div className="flex-1">
            <label className="block text-xs font-medium text-neutral-500 mb-1">Company</label>
            <input
              list="company-suggestions"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full rounded-md border border-neutral-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
            <datalist id="company-suggestions">
              {companySuggestions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="flex-1">
            <label className="block text-xs font-medium text-neutral-500 mb-1">Round type</label>
            <select
              value={roundType}
              onChange={(e) => setRoundType(e.target.value)}
              className="w-full rounded-md border border-neutral-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
            >
              <option value="" disabled>
                Select…
              </option>
              {roundTypeOrder.map((rt) => (
                <option key={rt} value={rt}>
                  {ROUND_TYPE_LABELS[rt]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={!canSave || submitting}
          className="self-start rounded-md bg-neutral-900 text-white px-4 py-2 text-sm font-medium hover:bg-neutral-700 disabled:opacity-40 disabled:hover:bg-neutral-900"
        >
          {submitting ? 'Saving…' : 'Save debrief'}
        </button>
      </form>
    </div>
  )
}

export default Capture
