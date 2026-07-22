import { useEffect, useState, type FormEvent } from 'react'
import type { CompetitorAdSnapshot } from './types'
import type { IdentityMarketingClient } from './identityApi'
import { competitorSourceBadge } from './identityApi'
import { identityCopy } from './copy'
import { DataSourceBadge } from './DataSourceBadge'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  initialAds?: CompetitorAdSnapshot[]
}

/**
 * Competitor Intel — transparência pública ≠ métricas da conta; sem ROAS de concorrente.
 * Produção HTTP: GET/POST/DELETE `/api/brands/:id/meta/competitor-ads`.
 */
export function CompetitorIntelPanel({ brandId, client, initialAds = [] }: Props) {
  const [ads, setAds] = useState<CompetitorAdSnapshot[]>(initialAds)
  const [competitorName, setCompetitorName] = useState('')
  const [snapshotUrl, setSnapshotUrl] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = identityCopy.competitorIntel
  const isMock = client.mode === 'memory'

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      try {
        const next = await client.listCompetitorAds(brandId)
        if (!cancelled) setAds(next)
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId, client])

  async function refresh() {
    setBusy(true)
    setError(null)
    try {
      setAds(await client.listCompetitorAds(brandId))
    } finally {
      setBusy(false)
    }
  }

  async function onImport(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const snapshot: CompetitorAdSnapshot = {
        id: `ad_assisted_${Date.now()}`,
        brandId,
        competitorName: competitorName.trim() || 'Concorrente (assistido)',
        source: 'assisted_import',
        coverage: 'assisted_recommended',
        snapshotUrl: snapshotUrl.trim() || undefined,
        bodies: body.trim() ? [body.trim()] : ['(sem texto — importação assistida)'],
        platforms: ['instagram'],
        active: true,
        importedAt: new Date().toISOString(),
        notes: 'Importação assistida — cobertura BR via API limitada.',
      }
      await client.importAssistedAd(snapshot)
      setCompetitorName('')
      setSnapshotUrl('')
      setBody('')
      setAds(await client.listCompetitorAds(brandId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na importação assistida.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="identity-competitor-intel-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{isMock ? 'Workbench · Intel' : 'Identity · Intel'}</p>
          <h2 id="identity-competitor-intel-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <p className="mk-muted">{copy.coverageBr}</p>
      <p className="mk-muted">{copy.neverRoas}</p>
      <p className="mk-muted">{copy.scaleProxyNote}</p>
      {isMock ? <p className="mk-muted">{copy.localOnly}</p> : null}

      <form className="mk-stack" onSubmit={onImport}>
        <p className="mk-eyebrow">{copy.importHint}</p>
        <label className="mk-field">
          <span className="mk-field__label">Nome do concorrente</span>
          <input
            className="mk-input"
            value={competitorName}
            onChange={(e) => setCompetitorName(e.target.value)}
            placeholder="Ex.: Rival BR"
          />
        </label>
        <label className="mk-field">
          <span className="mk-field__label">URL Ad Library</span>
          <input
            className="mk-input"
            type="url"
            value={snapshotUrl}
            onChange={(e) => setSnapshotUrl(e.target.value)}
            placeholder="https://www.facebook.com/ads/library/?id=…"
          />
        </label>
        <label className="mk-field">
          <span className="mk-field__label">Texto do anúncio</span>
          <textarea
            className="mk-input"
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Cole o copy público — sem inventar ROAS."
          />
        </label>
        <div className="mk-page-actions">
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void refresh()} disabled={busy}>
            Listar
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {isMock ? copy.importCtaMock : copy.importCta}
          </button>
        </div>
      </form>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {ads.length === 0 ? (
        <p className="mk-muted">{isMock ? copy.emptyMock : copy.empty}</p>
      ) : (
        <ul className="mk-stack" style={{ listStyle: 'none', padding: 0, marginTop: '1.5rem' }}>
          {ads.map((ad) => {
            const badge = competitorSourceBadge(ad.source)
            return (
              <li key={ad.id} className="mk-panel" style={{ padding: '1rem' }}>
                <div className="mk-page-actions" style={{ justifyContent: 'space-between' }}>
                  <strong>{ad.competitorName}</strong>
                  <DataSourceBadge badge={badge} />
                </div>
                {ad.bodies[0] ? <p>{ad.bodies[0]}</p> : null}
                {ad.euTotalReach != null ? (
                  <p className="mk-muted">
                    Reach UE (transparência): {ad.euTotalReach.toLocaleString('pt-BR')} — não é ROAS.
                  </p>
                ) : null}
                {ad.notes ? <p className="mk-muted">{ad.notes}</p> : null}
                {ad.snapshotUrl ? (
                  <a href={ad.snapshotUrl} target="_blank" rel="noreferrer">
                    Abrir na Ad Library
                  </a>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
