import type { NextContentIdea } from '@forma/contracts'
import { useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { Button, InlineError, type Notify } from '../ui'
import { contentStudioCopy } from './copy'

type Props = {
  brandId: string
  notify?: Notify
}

/**
 * Insights owned → fila de próximo conteúdo → calendário.
 */
export function InsightsNextContentPanel({ brandId, notify }: Props) {
  const [ideas, setIdeas] = useState<NextContentIdea[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const copy = contentStudioCopy.insights

  async function refresh() {
    setIdeas(await marketingApi.listNextContent(brandId))
  }

  useEffect(() => {
    let active = true
    refresh()
      .catch((err) => { if (active) setError(toMessage(err)) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId])

  async function interpret() {
    setBusy(true)
    setError('')
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'interpret_owned_insights', {
        lookbackDays: 28,
      })
      await marketingApi.applyInsightsNextContent(brandId, result.output)
      await refresh()
      notify?.(copy.interpretDone, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function accept(ideaId: string) {
    setBusy(true)
    setError('')
    try {
      await marketingApi.patchNextContent(brandId, ideaId, 'accepted')
      await refresh()
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function toCalendar() {
    setBusy(true)
    setError('')
    try {
      const accepted = ideas.filter((idea) => idea.status === 'accepted').map((idea) => idea.id)
      await marketingApi.applyNextContentToCalendar(
        brandId,
        accepted.length ? accepted : undefined,
      )
      await refresh()
      notify?.(copy.calendarDone, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="insights-next-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="insights-next-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        {error ? <InlineError message={error} /> : null}
        <div className="mk-page-actions">
          <Button type="button" disabled={busy} onClick={() => void interpret()}>
            {busy ? copy.interpretBusy : copy.interpretCta}
          </Button>
          <Button type="button" variant="secondary" disabled={busy || ideas.length === 0} onClick={() => void toCalendar()}>
            {copy.toCalendarCta}
          </Button>
        </div>
        {ideas.length === 0 ? (
          <p className="mk-muted">{copy.empty}</p>
        ) : (
          <ul className="mk-stack--list">
            {ideas.map((idea) => (
              <li key={idea.id}>
                <div className="mk-page-actions" style={{ justifyContent: 'space-between' }}>
                  <span>
                    {idea.title}
                    <small className="mk-muted"> · {idea.mixPillar} · {idea.status}</small>
                  </span>
                  {idea.status === 'proposed' ? (
                    <Button type="button" variant="secondary" disabled={busy} onClick={() => void accept(idea.id)}>
                      {copy.acceptCta}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
