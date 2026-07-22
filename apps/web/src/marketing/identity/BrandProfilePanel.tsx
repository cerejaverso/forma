import { useEffect, useState, type FormEvent } from 'react'
import type { BrandProfile } from './types'
import type { IdentityMarketingClient } from './identityApi'
import { identityCopy } from './copy'
import { fixtureBrandProfile } from './fixtures'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  initial?: BrandProfile | null
}

function provisionalBase(brandId: string, synthesis: string): BrandProfile {
  const now = new Date().toISOString()
  return {
    id: `bp_pending_${brandId}`,
    brandId,
    version: 1,
    status: 'provisional',
    synthesis: synthesis.trim() || 'Descreva a marca em uma síntese clara.',
    business: {
      offer: 'Oferta principal a detalhar',
      audience: 'Público prioritário a detalhar',
      stage: 'validação',
    },
    voice: {
      formality: 'próxima',
      rhythm: 'frases médias',
      contextLevel: 'assume contexto geral do mercado',
      vocabulary: [],
      colloquialisms: [],
    },
    preferredTerms: [],
    forbiddenTerms: [],
    exposureLimits: [],
    evidenceSamples: [],
    soundsLike: [],
    doesNotSoundLike: [],
    createdAt: now,
    updatedAt: now,
  }
}

/**
 * Perfil de marca (Wave 1) — HTTP via createHttpIdentityClient ou mock in-memory.
 */
export function BrandProfilePanel({ brandId, client, initial = null }: Props) {
  const [profile, setProfile] = useState<BrandProfile | null>(initial)
  const [synthesis, setSynthesis] = useState(initial?.synthesis ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const copy = identityCopy.brandProfile
  const isMock = client.mode === 'memory'

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      setError(null)
      try {
        const next = await client.getBrandProfile(brandId)
        if (cancelled) return
        setProfile(next)
        setSynthesis(next?.synthesis ?? '')
        if (!next) setMessage(isMock ? copy.emptyMock : copy.empty)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha ao carregar perfil.')
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId, client, copy.empty, copy.emptyMock, isMock])

  async function load() {
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const next = await client.getBrandProfile(brandId)
      setProfile(next)
      setSynthesis(next?.synthesis ?? '')
      if (!next) setMessage(isMock ? copy.emptyMock : copy.empty)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar perfil.')
    } finally {
      setBusy(false)
    }
  }

  async function onSave(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const base = profile ?? (isMock ? fixtureBrandProfile(brandId) : provisionalBase(brandId, synthesis))
      const saved = await client.saveBrandProfile({
        ...base,
        brandId,
        synthesis: synthesis.trim() || base.synthesis,
        status: 'provisional',
        updatedAt: new Date().toISOString(),
      })
      setProfile(saved)
      setMessage(`Perfil salvo (v${saved.version}) — ${saved.status === 'validated' ? 'validado' : 'rascunho'}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar perfil.')
    } finally {
      setBusy(false)
    }
  }

  async function onValidate() {
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      if (!profile) {
        setError('Salve o perfil antes de validar.')
        return
      }
      const saved = await client.validateBrandProfile(brandId)
      setProfile(saved)
      setSynthesis(saved.synthesis)
      setMessage(`Perfil validado (v${saved.version}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validação rejeitada — complete evidências e exemplos de voz.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="identity-brand-profile-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{isMock ? 'Workbench · Wave 1' : 'Identity · Wave 1'}</p>
          <h2 id="identity-brand-profile-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      {profile ? (
        <p className="mk-muted">
          {profile.status === 'validated' ? copy.statusValidated : copy.statusProvisional}
          {profile.version ? ` · v${profile.version}` : null}
        </p>
      ) : (
        <p className="mk-muted">{isMock ? copy.emptyMock : copy.empty}</p>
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
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void load()} disabled={busy}>
            {copy.loadCta}
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {isMock ? copy.saveCtaMock : copy.saveCta}
          </button>
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void onValidate()} disabled={busy || !profile}>
            {copy.validateCta}
          </button>
        </div>
      </form>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}
    </section>
  )
}
