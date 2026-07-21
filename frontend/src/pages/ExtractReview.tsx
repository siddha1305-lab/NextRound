import { useEffect, useState } from 'react'

type SelfAssessment = 'strong' | 'okay' | 'weak' | 'not_stated'
type InterviewerSignal = 'positive' | 'neutral' | 'probing' | 'negative' | 'not_stated'

const SELF_ASSESSMENTS: SelfAssessment[] = ['strong', 'okay', 'weak', 'not_stated']
const INTERVIEWER_SIGNALS: InterviewerSignal[] = ['positive', 'neutral', 'probing', 'negative', 'not_stated']

interface ExtractedQuestion {
  summary: string
  verbatim_fragments: string[]
  self_assessment: SelfAssessment
  interviewer_signal: InterviewerSignal
  probe_detail: string | null
  topics: string[]
}

interface ExtractionResult {
  duration_minutes: number | null
  questions: ExtractedQuestion[]
  not_covered: string[]
  overall_mood: string | null
  uncertain: string[]
}

interface EditableQuestion {
  summary: string
  verbatim_fragments: string
  self_assessment: SelfAssessment
  interviewer_signal: InterviewerSignal
  probe_detail: string
  topics: string
}

const BLANK_QUESTION: EditableQuestion = {
  summary: '',
  verbatim_fragments: '',
  self_assessment: 'not_stated',
  interviewer_signal: 'not_stated',
  probe_detail: '',
  topics: '',
}

function toEditableQuestion(q: ExtractedQuestion): EditableQuestion {
  return {
    summary: q.summary,
    verbatim_fragments: q.verbatim_fragments.join('\n'),
    self_assessment: q.self_assessment,
    interviewer_signal: q.interviewer_signal,
    probe_detail: q.probe_detail ?? '',
    topics: q.topics.join('\n'),
  }
}

function linesToArray(s: string): string[] {
  return s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

interface Props {
  id: number
  onDone: () => void
  onCancel: () => void
}

function ExtractReview({ id, onDone, onCancel }: Props) {
  const [rawDump, setRawDump] = useState('')
  const [phase, setPhase] = useState<'extracting' | 'editing' | 'error' | 'saving'>('extracting')
  const [errorMessage, setErrorMessage] = useState('')
  const [uncertain, setUncertain] = useState<string[]>([])

  const [durationMinutes, setDurationMinutes] = useState('')
  const [overallMood, setOverallMood] = useState('')
  const [notCovered, setNotCovered] = useState('')
  const [questions, setQuestions] = useState<EditableQuestion[]>([])

  useEffect(() => {
    fetch(`/api/debriefs/${id}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: { raw_dump: string }) => setRawDump(data.raw_dump))
      .catch(() => {
        // Non-critical — the raw dump is just shown for reference during review.
      })
  }, [id])

  useEffect(() => {
    runExtraction()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  function runExtraction() {
    setPhase('extracting')
    setErrorMessage('')
    fetch(`/api/debriefs/${id}/extract`, { method: 'POST' })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({ detail: `${res.status}` }))
          throw new Error(body.detail || `${res.status}`)
        }
        return res.json()
      })
      .then((result: ExtractionResult) => {
        setDurationMinutes(result.duration_minutes != null ? String(result.duration_minutes) : '')
        setOverallMood(result.overall_mood ?? '')
        setNotCovered(result.not_covered.join('\n'))
        setUncertain(result.uncertain)
        setQuestions(result.questions.map(toEditableQuestion))
        setPhase('editing')
      })
      .catch((err) => {
        setErrorMessage(err.message || 'Extraction failed.')
        setPhase('error')
      })
  }

  function updateQuestion(index: number, patch: Partial<EditableQuestion>) {
    setQuestions((qs) => qs.map((q, i) => (i === index ? { ...q, ...patch } : q)))
  }

  function removeQuestion(index: number) {
    setQuestions((qs) => qs.filter((_, i) => i !== index))
  }

  function addQuestion() {
    setQuestions((qs) => [...qs, { ...BLANK_QUESTION }])
  }

  async function handleSave() {
    setPhase('saving')
    setErrorMessage('')
    try {
      const res = await fetch(`/api/debriefs/${id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          duration_minutes: durationMinutes.trim() ? Number(durationMinutes) : null,
          overall_mood: overallMood.trim() || null,
          not_covered: linesToArray(notCovered),
          uncertain,
          questions: questions.map((q) => ({
            summary: q.summary,
            verbatim_fragments: linesToArray(q.verbatim_fragments),
            self_assessment: q.self_assessment,
            interviewer_signal: q.interviewer_signal,
            probe_detail: q.probe_detail.trim() || null,
            topics: linesToArray(q.topics),
          })),
        }),
      })
      if (!res.ok) throw new Error(`${res.status}`)
      onDone()
    } catch {
      setErrorMessage('Could not save — your edits are still here, try again.')
      setPhase('editing')
    }
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-medium">Review extraction</h1>
        <button onClick={onCancel} className="text-sm text-neutral-500 hover:text-neutral-900">
          Back to home
        </button>
      </div>

      {rawDump && (
        <details className="mb-6 rounded-md border border-neutral-200 p-3 text-sm">
          <summary className="cursor-pointer text-neutral-500">Your original dump</summary>
          <p className="mt-2 whitespace-pre-wrap text-neutral-700">{rawDump}</p>
        </details>
      )}

      {phase === 'extracting' && (
        <div className="flex items-center gap-3 text-sm text-neutral-500 py-8">
          <span className="h-4 w-4 rounded-full border-2 border-neutral-300 border-t-neutral-900 animate-spin" />
          Extracting your debrief…
        </div>
      )}

      {phase === 'error' && (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="mb-3">{errorMessage}</p>
          <button
            onClick={runExtraction}
            className="rounded-md bg-red-600 text-white px-3 py-1.5 text-sm font-medium hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {(phase === 'editing' || phase === 'saving') && (
        <div className="flex flex-col gap-6">
          {uncertain.length > 0 && (
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-500">
              <p className="mb-1">Couldn't be grounded in your dump:</p>
              <ul className="list-disc list-inside">
                {uncertain.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-neutral-500 mb-1">Duration (minutes)</label>
              <input
                type="number"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-md border border-neutral-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium text-neutral-500 mb-1">Overall mood</label>
              <input
                value={overallMood}
                onChange={(e) => setOverallMood(e.target.value)}
                className="w-full rounded-md border border-neutral-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">
              Not covered (one per line)
            </label>
            <textarea
              value={notCovered}
              onChange={(e) => setNotCovered(e.target.value)}
              rows={2}
              className="w-full rounded-md border border-neutral-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-neutral-500">Questions</h2>
              <button
                onClick={addQuestion}
                className="text-sm text-neutral-500 hover:text-neutral-900"
              >
                + Add question
              </button>
            </div>

            {questions.length === 0 && (
              <p className="text-sm text-neutral-400">No questions extracted.</p>
            )}

            {questions.map((q, i) => (
              <div key={i} className="rounded-md border border-neutral-200 p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <textarea
                    value={q.summary}
                    onChange={(e) => updateQuestion(i, { summary: e.target.value })}
                    placeholder="Question summary"
                    rows={2}
                    className="flex-1 rounded-md border border-neutral-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  />
                  <button
                    onClick={() => removeQuestion(i)}
                    className="text-xs text-neutral-400 hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>

                <div className="flex gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-neutral-500 mb-1">
                      Self-assessment
                    </label>
                    <select
                      value={q.self_assessment}
                      onChange={(e) =>
                        updateQuestion(i, { self_assessment: e.target.value as SelfAssessment })
                      }
                      className="w-full rounded-md border border-neutral-300 p-2 text-sm"
                    >
                      {SELF_ASSESSMENTS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-neutral-500 mb-1">
                      Interviewer signal
                    </label>
                    <select
                      value={q.interviewer_signal}
                      onChange={(e) =>
                        updateQuestion(i, { interviewer_signal: e.target.value as InterviewerSignal })
                      }
                      className="w-full rounded-md border border-neutral-300 p-2 text-sm"
                    >
                      {INTERVIEWER_SIGNALS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-500 mb-1">
                    What the interviewer pushed on
                  </label>
                  <input
                    value={q.probe_detail}
                    onChange={(e) => updateQuestion(i, { probe_detail: e.target.value })}
                    className="w-full rounded-md border border-neutral-300 p-2 text-sm"
                  />
                </div>

                <div className="flex gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-neutral-500 mb-1">
                      Topics (one per line)
                    </label>
                    <textarea
                      value={q.topics}
                      onChange={(e) => updateQuestion(i, { topics: e.target.value })}
                      rows={2}
                      className="w-full rounded-md border border-neutral-300 p-2 text-sm"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-neutral-500 mb-1">
                      Verbatim fragments (one per line)
                    </label>
                    <textarea
                      value={q.verbatim_fragments}
                      onChange={(e) => updateQuestion(i, { verbatim_fragments: e.target.value })}
                      rows={2}
                      className="w-full rounded-md border border-neutral-300 p-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {errorMessage && <p className="text-sm text-red-600">{errorMessage}</p>}

          <button
            onClick={handleSave}
            disabled={phase === 'saving'}
            className="self-start rounded-md bg-neutral-900 text-white px-4 py-2 text-sm font-medium hover:bg-neutral-700 disabled:opacity-40"
          >
            {phase === 'saving' ? 'Saving…' : 'Save debrief'}
          </button>
        </div>
      )}
    </div>
  )
}

export default ExtractReview
