import type { ContentMixSnapshot, EditorialSlot } from '@forma/contracts'
import { useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { Button, InlineError, type Notify } from '../ui'
import { contentStudioCopy } from './copy'

type Props = {
  brandId: string
  notify?: Notify
}

/**
 * Mix 1/3 + calendário editorial da marca. O plano IG roda como skill no backend.
 */
export function EditorialPlanningPanel({ brandId, notify }: Props) {
  const [mix, setMix] = useState<ContentMixSnapshot | null>(null)
  const [slots, setSlots] = useState<EditorialSlot[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const copy = contentStudioCopy.editorial

  async function refresh() {
    const [mixSnap, calendar] = await Promise.all([
      marketingApi.getContentMix(brandId),
      marketingApi.listEditorialSlots(brandId),
    ])
    setMix(mixSnap)
    setSlots(calendar)
  }

  useEffect(() => {
    let active = true
    refresh()
      .catch((err) => { if (active) setError(toMessage(err)) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId])

  async function proposePlan() {
    setBusy(true)
    setError('')
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'ig_content_plan', {
        days: 14,
        postsPerWeek: 5,
      })
      await marketingApi.applyIgContentPlan(brandId, result.output)
      await refresh()
      notify?.(copy.planDone, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function fillGap(mixPillar: 'brand' | 'edu' | 'community', suggestion: string) {
    setBusy(true)
    setError('')
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'draft_content_piece', {
        argument: suggestion,
        format: 'feed_static',
        mixPillar,
      })
      const out = result.output as {
        title: string
        body: string
        format: 'feed_static' | 'carousel' | 'reel' | 'tiktok' | 'stories'
        function: 'connection' | 'education' | 'provocation' | 'authority' | 'promotion' | 'teaser'
        cta?: string
        nextStepLegitimate: boolean
        visualDirection?: string
      }
      await marketingApi.createContentPiece(brandId, {
        argumentId: `mix-${mixPillar}-${Date.now()}`,
        format: out.format,
        function: out.function,
        title: out.title,
        body: out.body,
        cta: out.cta,
        nextStepLegitimate: out.nextStepLegitimate,
        visualDirection: out.visualDirection,
      })
      await refresh()
      notify?.(copy.gapFilled, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="editorial-planning-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="editorial-planning-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        {error ? <InlineError message={error} /> : null}

        <div className="mk-page-actions">
          <Button type="button" disabled={busy} onClick={() => void proposePlan()}>
            {busy ? copy.planBusy : copy.planCta}
          </Button>
        </div>

        {mix ? (
          <p>
            {copy.mixLabel}: marca {mix.actual.brand}% · edu {mix.actual.edu}% · comunidade{' '}
            {mix.actual.community}% ({mix.actual.total} itens / {mix.windowDays}d)
          </p>
        ) : null}

        {mix?.gaps?.length ? (
          <ul className="mk-stack--list">
            {mix.gaps.map((gap) => (
              <li key={gap.mixPillar}>
                <div className="mk-page-actions" style={{ justifyContent: 'space-between' }}>
                  <span>{gap.suggestion}</span>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void fillGap(gap.mixPillar, gap.suggestion)}
                  >
                    {copy.fillGapCta}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mk-muted">{copy.mixBalanced}</p>
        )}

        <p className="mk-eyebrow">{copy.calendarTitle}</p>
        {slots.length === 0 ? (
          <p className="mk-muted">{copy.calendarEmpty}</p>
        ) : (
          <ul className="mk-stack--list">
            {slots.slice(0, 14).map((slot) => (
              <li key={slot.id}>
                <strong>{slot.date}</strong>
                {' · '}
                {slot.mixPillar}
                {' · '}
                {slot.format}
                {' — '}
                {slot.title}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
