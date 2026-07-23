import type { BrandProfile, FormaCampaignLifecycle } from '@forma/contracts'
import { useState, type FormEvent } from 'react'
import {
  marketingApi,
  toMessage,
  type MeasuredProfileUpdateResult,
} from '../api'
import { measuredProfileProposalCopy } from './copy'

type Props = {
  campaignId: string
  brandId: string
  lifecycle: FormaCampaignLifecycle | string | undefined
  notify?: (message: string, tone?: 'success' | 'error') => void
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  const value = Number(trimmed)
  return Number.isFinite(value) && value >= 0 ? value : undefined
}

function observationsFromText(value: string): string[] | undefined {
  const items = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 20)
  return items.length ? items : undefined
}

function toUpsertBody(
  profile: BrandProfile,
  proposal: MeasuredProfileUpdateResult['proposal'],
) {
  return {
    synthesis: profile.synthesis,
    business: profile.business,
    positioning: profile.positioning,
    voice: profile.voice,
    preferredTerms: profile.preferredTerms,
    forbiddenTerms: profile.forbiddenTerms,
    repertoireNotes: proposal.draftPatch.repertoireNotes,
    exposureLimits: profile.exposureLimits,
    evidenceSamples: proposal.draftPatch.evidenceSamples,
    soundsLike: profile.soundsLike,
    doesNotSoundLike: profile.doesNotSoundLike,
    instructionsForAgents: profile.instructionsForAgents,
  }
}

/**
 * Painel de proposta Brand Profile a partir de campanha measured.
 * Só renderiza quando lifecycle === 'measured'. Nunca persiste sem ação explícita.
 */
export function MeasuredProfileProposal({ campaignId, brandId, lifecycle, notify }: Props) {
  const copy = measuredProfileProposalCopy
  const [source, setSource] = useState<'manual' | 'meta_insights'>('manual')
  const [observations, setObservations] = useState('')
  const [impressions, setImpressions] = useState('')
  const [clicks, setClicks] = useState('')
  const [spend, setSpend] = useState('')
  const [ctr, setCtr] = useState('')
  const [conversions, setConversions] = useState('')
  const [response, setResponse] = useState<MeasuredProfileUpdateResult | null>(null)
  const [busy, setBusy] = useState<'idle' | 'propose' | 'apply'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [appliedVersion, setAppliedVersion] = useState<number | null>(null)

  if (lifecycle !== 'measured') return null

  const proposal = response?.proposal

  async function onPropose(event: FormEvent) {
    event.preventDefault()
    setBusy('propose')
    setError(null)
    setAppliedVersion(null)
    try {
      const metrics = {
        impressions: parseOptionalNumber(impressions),
        clicks: parseOptionalNumber(clicks),
        spend: parseOptionalNumber(spend),
        ctr: parseOptionalNumber(ctr),
        conversions: parseOptionalNumber(conversions),
      }
      const hasMetrics = Object.values(metrics).some((value) => value !== undefined)
      const next = await marketingApi.measuredProfileUpdate(campaignId, {
        source,
        observations: observationsFromText(observations),
        metrics: hasMetrics ? metrics : undefined,
      })
      setResponse(next)
    } catch (err) {
      setResponse(null)
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy('idle')
    }
  }

  async function onApply() {
    if (!proposal) return
    setBusy('apply')
    setError(null)
    try {
      const current = await marketingApi.brandProfile(brandId)
      if (!current) {
        setError(copy.missingProfile)
        notify?.(copy.missingProfile, 'error')
        return
      }
      const saved = await marketingApi.upsertBrandProfile(brandId, toUpsertBody(current, proposal))
      setAppliedVersion(saved.version)
      notify?.(copy.applied(saved.version), 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy('idle')
    }
  }

  return (
    <section
      className="mk-panel mk-reveal"
      aria-labelledby="measured-profile-proposal-title"
      data-campaign-lifecycle="measured-profile-proposal"
    >
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="measured-profile-proposal-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <p className="mk-muted" role="note">{copy.disclaimer}</p>

      <form className="mk-stack" onSubmit={(event) => void onPropose(event)}>
        <label className="mk-field">
          <span className="mk-field__label">{copy.sourceLabel}</span>
          <select
            className="mk-input"
            value={source}
            onChange={(event) => setSource(event.target.value as 'manual' | 'meta_insights')}
          >
            <option value="manual">{copy.sourceManual}</option>
            <option value="meta_insights">{copy.sourceMeta}</option>
          </select>
        </label>

        <label className="mk-field">
          <span className="mk-field__label">{copy.observationsLabel}</span>
          <span className="mk-field__hint">{copy.observationsHint}</span>
          <textarea
            className="mk-input"
            rows={4}
            value={observations}
            onChange={(event) => setObservations(event.target.value)}
            placeholder={copy.observationsPlaceholder}
          />
        </label>

        <fieldset className="mk-stack">
          <legend className="mk-field__label">{copy.metricsLabel}</legend>
          <div className="mk-inline-fields">
            <label className="mk-field">
              <span className="mk-field__label">{copy.impressions}</span>
              <input
                className="mk-input"
                inputMode="numeric"
                value={impressions}
                onChange={(event) => setImpressions(event.target.value)}
              />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">{copy.clicks}</span>
              <input
                className="mk-input"
                inputMode="numeric"
                value={clicks}
                onChange={(event) => setClicks(event.target.value)}
              />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">{copy.spend}</span>
              <input
                className="mk-input"
                inputMode="decimal"
                value={spend}
                onChange={(event) => setSpend(event.target.value)}
              />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">{copy.ctr}</span>
              <input
                className="mk-input"
                inputMode="decimal"
                value={ctr}
                onChange={(event) => setCtr(event.target.value)}
              />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">{copy.conversions}</span>
              <input
                className="mk-input"
                inputMode="numeric"
                value={conversions}
                onChange={(event) => setConversions(event.target.value)}
              />
            </label>
          </div>
        </fieldset>

        <div className="mk-page-actions">
          <button type="submit" className="mk-button mk-button--primary" disabled={busy !== 'idle'}>
            {busy === 'propose' ? copy.generating : copy.generateCta}
          </button>
        </div>
      </form>

      {error ? <p className="mk-inline-error" role="alert">{error}</p> : null}
      {appliedVersion != null ? (
        <p className="mk-muted" role="status">{copy.applied(appliedVersion)}</p>
      ) : null}

      {proposal ? (
        <div className="mk-stack" data-persisted={response?.persisted === true ? 'true' : 'false'}>
          <h3>{copy.proposalTitle}</h3>
          <p className="mk-muted">
            {copy.versionHint(proposal.previousVersion, proposal.nextVersion)}
            {response?.persisted === false ? ' · API não persistiu automaticamente.' : null}
          </p>

          <div>
            <h4>{copy.notesTitle}</h4>
            <ul>
              {proposal.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>

          <p className="mk-muted">
            {copy.diffAdded}: {proposal.evidenceDiff.addedIds.join(', ') || '—'}
            {' · '}
            {copy.diffUpdated}: {proposal.evidenceDiff.updatedIds.join(', ') || '—'}
            {' · '}
            {copy.diffPreserved}: {proposal.evidenceDiff.preservedIds.length}
          </p>

          <div>
            <h4>{copy.evidenceTitle}</h4>
            {proposal.proposedEvidence.length ? (
              <ul>
                {proposal.proposedEvidence.map((sample) => (
                  <li key={sample.id}>
                    <strong>{sample.id}</strong>
                    <pre className="mk-code-block">{sample.text}</pre>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mk-muted">{copy.emptyEvidence}</p>
            )}
          </div>

          <div>
            <h4>{copy.repertoireTitle}</h4>
            <pre className="mk-code-block">{proposal.repertoireNotesDraft}</pre>
          </div>

          <div className="mk-page-actions">
            <button
              type="button"
              className="mk-button mk-button--primary"
              disabled={busy !== 'idle'}
              onClick={() => void onApply()}
            >
              {busy === 'apply' ? copy.applying : copy.applyCta}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
