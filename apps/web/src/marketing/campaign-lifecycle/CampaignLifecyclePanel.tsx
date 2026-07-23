import type { FormaCampaignLifecycle } from '@forma/contracts'
import { useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { campaignLifecycleCopy, campaignLifecycleLabel } from './copy'

const ORDER = ['draft', 'exported', 'published', 'measured'] as const satisfies readonly FormaCampaignLifecycle[]

type AdvanceTarget = Exclude<FormaCampaignLifecycle, 'draft'>

function nextLifecycle(current: FormaCampaignLifecycle): AdvanceTarget | null {
  const index = ORDER.indexOf(current)
  if (index < 0 || index >= ORDER.length - 1) return null
  return ORDER[index + 1] as AdvanceTarget
}

type Props = {
  campaignId: string
  lifecycle?: FormaCampaignLifecycle | null
  onAdvanced?: (lifecycle: FormaCampaignLifecycle) => void
  notify?: (message: string, tone?: 'success' | 'error') => void
}

/**
 * Bloco leve: mostra o lifecycle Forma e avança um passo com confirmação.
 */
export function CampaignLifecyclePanel({ campaignId, lifecycle, onAdvanced, notify }: Props) {
  const current = lifecycle ?? 'draft'
  const next = nextLifecycle(current)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = campaignLifecycleCopy

  async function advance() {
    if (!next || busy) return
    const fromLabel = campaignLifecycleLabel[current]
    const toLabel = campaignLifecycleLabel[next]
    if (!window.confirm(copy.confirm(fromLabel, toLabel))) return

    setBusy(true)
    setError(null)
    try {
      const result = await marketingApi.advanceCampaignLifecycle(campaignId, next)
      onAdvanced?.(result.lifecycle)
      notify?.(copy.advanced(campaignLifecycleLabel[result.lifecycle]))
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="campaign-lifecycle-title" data-campaign-lifecycle={campaignId}>
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="campaign-lifecycle-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <p role="status">
        <span className="mk-muted">{copy.currentLabel}: </span>
        <strong>{campaignLifecycleLabel[current]}</strong>
        <span className="mk-muted"> ({current})</span>
      </p>

      <ol className="mk-stack" style={{ listStyle: 'none', padding: 0, margin: '0.75rem 0 0', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {ORDER.map((step) => {
          const active = step === current
          return (
            <li
              key={step}
              aria-current={active ? 'step' : undefined}
              className="mk-muted"
              style={active ? { color: 'inherit', fontWeight: 600 } : undefined}
            >
              {campaignLifecycleLabel[step]}
            </li>
          )
        })}
      </ol>

      <div className="mk-page-actions" style={{ marginTop: '1rem' }}>
        {next ? (
          <button
            type="button"
            className="mk-button mk-button--secondary"
            disabled={busy}
            onClick={() => void advance()}
          >
            {busy ? 'Avançando…' : `${copy.advanceCta} ${campaignLifecycleLabel[next]}`}
          </button>
        ) : (
          <p className="mk-muted" role="status">{copy.terminal}</p>
        )}
      </div>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}
    </section>
  )
}
