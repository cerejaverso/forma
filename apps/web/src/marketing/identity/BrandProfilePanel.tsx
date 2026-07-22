import { useState, type FormEvent } from 'react'
import type { BrandProfile } from './types'
import type { IdentityMarketingClient } from './identityApi'
import { identityCopy } from './copy'
import { fixtureBrandProfile } from './fixtures'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  initial?: BrandProfile | null
}

/**
 * Stub de UI — Perfil de marca (Wave 1).
 * Persistência só no mock in-memory; sem rota de produção.
 */
export function BrandProfilePanel({ brandId, client, initial = null }: Props) {
  const [profile, setProfile] = useState<BrandProfile | null>(initial)
  const [synthesis, setSynthesis] = useState(initial?.synthesis ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const copy = identityCopy.brandProfile

  async function load() {
    setBusy(true)
    setMessage(null)
    try {
      const next = await client.getBrandProfile(brandId)
      setProfile(next)
      setSynthesis(next?.synthesis ?? '')
      if (!next) setMessage(copy.empty)
    } finally {
      setBusy(false)
    }
  }

  async function onSave(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const base = profile ?? fixtureBrandProfile(brandId)
      const saved = await client.saveBrandProfile({
        ...base,
        brandId,
        synthesis: synthesis.trim() || base.synthesis,
        status: 'validated',
        updatedAt: new Date().toISOString(),
      })
      setProfile(saved)
      setMessage(`Perfil ${saved.status === 'validated' ? 'validado' : 'salvo'} (v${saved.version}).`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="spike-brand-profile-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">Spike · Wave 1</p>
          <h2 id="spike-brand-profile-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      {profile ? (
        <p className="mk-muted">
          {profile.status === 'validated' ? copy.statusValidated : copy.statusProvisional}
        </p>
      ) : (
        <p className="mk-muted">{copy.empty}</p>
      )}

      <form className="mk-stack" onSubmit={onSave}>
        <label className="mk-field">
          <span className="mk-field__label">Síntese</span>
          <textarea
            className="mk-input"
            rows={4}
            value={synthesis}
            onChange={(e) => setSynthesis(e.target.value)}
            placeholder="Como a marca fala e o que entrega…"
          />
        </label>
        <div className="mk-page-actions">
          <button type="button" className="mk-button mk-button--secondary" onClick={load} disabled={busy}>
            Carregar (mock)
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {copy.saveCta}
          </button>
        </div>
      </form>

      {message ? <p role="status">{message}</p> : null}
    </section>
  )
}
