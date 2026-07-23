import type { PromptCoachOutput } from '@forma/contracts'
import { useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { promptCoachCopy } from './copy'

type Props = {
  brandId: string
}

/**
 * Painel leve de Prompt Coach — melhora briefing; nunca executa a tarefa.
 */
export function PromptCoachPanel({ brandId }: Props) {
  const [briefing, setBriefing] = useState('')
  const [goal, setGoal] = useState('')
  const [result, setResult] = useState<PromptCoachOutput | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = promptCoachCopy

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!briefing.trim()) {
      setError('Informe um briefing.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const next = await marketingApi.coachPrompt({
        briefing: briefing.trim(),
        goal: goal.trim() || undefined,
      })
      setResult(next)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="prompt-coach-title" data-prompt-coach={brandId}>
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="prompt-coach-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <p className="mk-muted" role="note">{copy.disclaimer}</p>

      <form className="mk-stack" onSubmit={(event) => void onSubmit(event)}>
        <label className="mk-field">
          <span className="mk-field__label">{copy.briefingLabel}</span>
          <span className="mk-field__hint">{copy.briefingHint}</span>
          <textarea
            className="mk-input"
            rows={6}
            value={briefing}
            onChange={(event) => setBriefing(event.target.value)}
            placeholder={copy.briefingPlaceholder}
            required
          />
        </label>
        <label className="mk-field">
          <span className="mk-field__label">{copy.goalLabel}</span>
          <input
            className="mk-input"
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            placeholder={copy.goalPlaceholder}
          />
        </label>
        <div className="mk-page-actions">
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {busy ? 'Analisando…' : copy.submitCta}
          </button>
        </div>
      </form>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {result ? (
        <div className="mk-stack" style={{ marginTop: '1.5rem' }}>
          <p className="mk-muted" role="status">{copy.didNotExecute}</p>

          <article className="mk-panel" style={{ padding: '1rem' }}>
            <p className="mk-eyebrow">{copy.resultTitle}</p>
            <p style={{ whiteSpace: 'pre-wrap', margin: '0.5rem 0 0' }}>{result.improvedBrief}</p>
          </article>

          <article className="mk-panel" style={{ padding: '1rem' }}>
            <p className="mk-eyebrow">{copy.notesTitle}</p>
            {result.coachingNotes.length === 0 ? (
              <p className="mk-muted">{copy.emptyNotes}</p>
            ) : (
              <ul className="mk-stack" style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem' }}>
                {result.coachingNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </article>

          <article className="mk-panel" style={{ padding: '1rem' }}>
            <p className="mk-eyebrow">{copy.risksTitle}</p>
            {result.risks.length === 0 ? (
              <p className="mk-muted">{copy.emptyRisks}</p>
            ) : (
              <ul className="mk-stack" style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem' }}>
                {result.risks.map((risk) => (
                  <li key={risk}>{risk}</li>
                ))}
              </ul>
            )}
          </article>
        </div>
      ) : null}
    </section>
  )
}
