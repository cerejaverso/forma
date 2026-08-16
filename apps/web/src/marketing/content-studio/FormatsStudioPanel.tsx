import type { CarouselNarrativeRecord, ReelScriptRecord } from '@forma/contracts'
import { useEffect, useState, type ReactNode } from 'react'
import { marketingApi, toMessage } from '../api'
import { Button, InlineError, Input, Textarea, type Notify } from '../ui'
import { contentStudioCopy } from './copy'

type Props = {
  brandId: string
  notify?: Notify
}

const ARC_LABEL: Record<string, string> = {
  hook: 'Hook',
  problem: 'Problema',
  agitation: 'Agitação',
  solution: 'Solução',
  feature: 'Feature',
  cta: 'CTA',
}

/**
 * Carrossel narrativo (arco fixo 6 slides) + roteiro de reel.
 */
export function FormatsStudioPanel({ brandId, notify }: Props) {
  const [scripts, setScripts] = useState<ReelScriptRecord[]>([])
  const [carousels, setCarousels] = useState<CarouselNarrativeRecord[]>([])
  const [reelAngle, setReelAngle] = useState('')
  const [carouselPromise, setCarouselPromise] = useState('')
  const [learningNote, setLearningNote] = useState('')
  const [busy, setBusy] = useState<'reel' | 'carousel' | 'learning' | null>(null)
  const [error, setError] = useState('')
  const copy = contentStudioCopy.formats

  async function refresh() {
    const [scriptList, carouselList] = await Promise.all([
      marketingApi.listReelScripts(brandId),
      marketingApi.listCarousels(brandId),
    ])
    setScripts(scriptList)
    setCarousels(carouselList)
  }

  useEffect(() => {
    let active = true
    refresh()
      .catch((err) => { if (active) setError(toMessage(err)) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId])

  async function generateReel() {
    const angle = reelAngle.trim()
    if (!angle) {
      setError(copy.reelNeedAngle)
      return
    }
    setBusy('reel')
    setError('')
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'reel_script', {
        angle,
        platform: 'reel',
        durationSeconds: 30,
      })
      await marketingApi.applyReelScript(brandId, result.output, { exportToStudio: true })
      await refresh()
      notify?.(copy.reelDone, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(null)
    }
  }

  async function generateCarousel() {
    const promise = carouselPromise.trim()
    if (!promise) {
      setError(copy.carouselNeedPromise)
      return
    }
    setBusy('carousel')
    setError('')
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'carousel_narrative', {
        promise,
        slideCount: 6,
      })
      await marketingApi.applyCarouselNarrative(brandId, result.output)
      await refresh()
      notify?.(copy.carouselDone, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(null)
    }
  }

  async function saveLearning() {
    const latest = carousels[0]
    if (!latest || !learningNote.trim()) return
    setBusy('learning')
    setError('')
    try {
      await marketingApi.addCarouselLearning(brandId, latest.id, {
        note: learningNote.trim(),
        source: 'manual',
      })
      setLearningNote('')
      await refresh()
      notify?.('Learning salvo no carrossel.', 'success')
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const latestCarousel = carousels[0]

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="formats-studio-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="formats-studio-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        {error ? <InlineError message={error} /> : null}

        <FieldBlock label={copy.reelAngleLabel}>
          <Input
            value={reelAngle}
            onChange={(e) => setReelAngle(e.target.value)}
            placeholder={copy.reelAnglePlaceholder}
          />
        </FieldBlock>
        <div className="mk-page-actions">
          <Button type="button" disabled={Boolean(busy)} onClick={() => void generateReel()}>
            {busy === 'reel' ? copy.reelBusy : copy.reelCta}
          </Button>
        </div>

        {scripts[0] ? (
          <p className="mk-muted">
            {copy.lastScript}: {scripts[0].title} — {scripts[0].hook}
          </p>
        ) : null}

        <FieldBlock label={copy.carouselPromiseLabel}>
          <Textarea
            rows={3}
            value={carouselPromise}
            onChange={(e) => setCarouselPromise(e.target.value)}
            placeholder={copy.carouselPromisePlaceholder}
          />
        </FieldBlock>
        <div className="mk-page-actions">
          <Button type="button" disabled={Boolean(busy)} onClick={() => void generateCarousel()}>
            {busy === 'carousel' ? copy.carouselBusy : copy.carouselCta}
          </Button>
        </div>

        {latestCarousel ? (
          <div className="mk-wizard-fields">
            <p className="mk-eyebrow">
              Carrossel v{latestCarousel.version} · arco Hook→Problem→Agitation→Solution→Feature→CTA
            </p>
            <ol className="mk-stack--list">
              {latestCarousel.slides.map((slide) => (
                <li key={slide.index}>
                  <strong>{ARC_LABEL[slide.role] ?? slide.role}</strong>
                  {' — '}
                  {slide.text}
                  <small className="mk-muted" style={{ display: 'block' }}>{slide.visual}</small>
                </li>
              ))}
            </ol>
            {latestCarousel.learnings.length ? (
              <ul className="mk-stack--list">
                {latestCarousel.learnings.map((item) => (
                  <li key={`${item.at}-${item.note}`} className="mk-muted">
                    Learning: {item.note}
                    {item.metricHint ? ` (${item.metricHint})` : ''}
                  </li>
                ))}
              </ul>
            ) : null}
            <FieldBlock label="Learning (o que funcionou / não)">
              <Input
                value={learningNote}
                onChange={(e) => setLearningNote(e.target.value)}
                placeholder="Ex.: hook forte, CTA fraco no slide 6"
              />
            </FieldBlock>
            <div className="mk-page-actions">
              <Button type="button" variant="secondary" disabled={Boolean(busy)} onClick={() => void saveLearning()}>
                Salvar learning
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}

function FieldBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mk-field">
      <span className="mk-field__label">{label}</span>
      {children}
    </label>
  )
}
