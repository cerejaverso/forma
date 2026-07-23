import { useEffect, useState, type FormEvent } from 'react'
import type { BusinessDiscoverySnapshot } from '@forma/contracts'
import type { CompetitorAdSnapshot } from './types'
import type { IdentityMarketingClient } from './identityApi'
import { competitorCoverageBadge, competitorSourceBadge } from './identityApi'
import { identityCopy } from './copy'
import { CoverageBadge, DataSourceBadge } from './DataSourceBadge'
import { marketingApi, toMessage } from '../api'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  initialAds?: CompetitorAdSnapshot[]
}

function splitCsv(value: string): string[] {
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
}

/**
 * Competitor Intel — transparência pública ≠ métricas da conta; sem ROAS de concorrente.
 */
export function CompetitorIntelPanel({ brandId, client, initialAds = [] }: Props) {
  const [ads, setAds] = useState<CompetitorAdSnapshot[]>(initialAds)
  const [discovery, setDiscovery] = useState<BusinessDiscoverySnapshot[]>([])
  const [competitorName, setCompetitorName] = useState('')
  const [snapshotUrl, setSnapshotUrl] = useState('')
  const [body, setBody] = useState('')
  const [pageIds, setPageIds] = useState('')
  const [countries, setCountries] = useState('BR')
  const [searchName, setSearchName] = useState('')
  const [discoveryUsername, setDiscoveryUsername] = useState('')
  const [busy, setBusy] = useState(false)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const copy = identityCopy.competitorIntel
  const isMock = client.mode === 'memory'

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      try {
        const nextAds = await client.listCompetitorAds(brandId)
        if (!cancelled) setAds(nextAds)
        if (!isMock) {
          const nextDiscovery = await marketingApi.listBusinessDiscovery(brandId)
          if (!cancelled) setDiscovery(nextDiscovery)
        }
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId, client, isMock])

  async function refresh() {
    setBusy(true)
    setError(null)
    try {
      setAds(await client.listCompetitorAds(brandId))
      if (!isMock) setDiscovery(await marketingApi.listBusinessDiscovery(brandId))
    } finally {
      setBusy(false)
    }
  }

  async function onDiscovery(event: FormEvent) {
    event.preventDefault()
    if (isMock) {
      setNotice('Business Discovery só na API HTTP.')
      return
    }
    setSearching(true)
    setError(null)
    setNotice(null)
    try {
      const snapshot = await marketingApi.fetchBusinessDiscovery(brandId, discoveryUsername)
      setDiscovery(await marketingApi.listBusinessDiscovery(brandId))
      setNotice(`Benchmark @${snapshot.username}: ${snapshot.followersCount ?? '—'} seguidores.`)
      setDiscoveryUsername('')
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setSearching(false)
    }
  }

  async function onSearch(event: FormEvent) {
    event.preventDefault()
    setSearching(true)
    setError(null)
    setNotice(null)
    try {
      const result = await client.searchAdsLibrary(brandId, {
        pageIds: splitCsv(pageIds),
        countries: splitCsv(countries),
        competitorName: searchName.trim() || competitorName.trim() || 'Concorrente',
      })
      setNotice(copy.importedCount(result.imported))
      setAds(await client.listCompetitorAds(brandId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na busca Ad Library.')
    } finally {
      setSearching(false)
    }
  }

  async function onImport(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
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

  const actionsBusy = busy || searching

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

      {!isMock ? (
        <form className="mk-stack" onSubmit={(event) => void onDiscovery(event)} style={{ marginTop: '1.25rem' }}>
          <p className="mk-eyebrow">{copy.discoveryTitle}</p>
          <p className="mk-muted">{copy.discoveryHint}</p>
          <label className="mk-field">
            <span className="mk-field__label">{copy.discoveryUsername}</span>
            <input
              className="mk-input"
              value={discoveryUsername}
              onChange={(e) => setDiscoveryUsername(e.target.value)}
              placeholder="marca_concorrente"
              required
            />
          </label>
          <button type="submit" className="mk-button mk-button--secondary" disabled={actionsBusy}>
            {copy.discoveryCta}
          </button>
          {discovery.length > 0 ? (
            <ul className="mk-stack" style={{ listStyle: 'none', padding: 0 }}>
              {discovery.slice(0, 5).map((item) => (
                <li key={item.id} className="mk-muted">
                  @{item.username}: {item.followersCount?.toLocaleString('pt-BR') ?? '—'} seguidores
                  {item.mediaCount != null ? ` · ${item.mediaCount} posts` : ''}
                  {' — benchmark público, sem ROAS.'}
                </li>
              ))}
            </ul>
          ) : null}
        </form>
      ) : null}

      <form className="mk-stack" onSubmit={(event) => void onSearch(event)} style={{ marginTop: '1.25rem' }}>
        <p className="mk-eyebrow">{copy.searchTitle}</p>
        <p className="mk-muted">{copy.searchHint}</p>
        <label className="mk-field">
          <span className="mk-field__label">Nome do concorrente</span>
          <input
            className="mk-input"
            value={searchName}
            onChange={(e) => setSearchName(e.target.value)}
            placeholder="Ex.: Rival UE"
          />
        </label>
        <div className="mk-form-grid mk-form-grid--2">
          <label className="mk-field">
            <span className="mk-field__label">{copy.pageIdsLabel}</span>
            <input
              className="mk-input"
              value={pageIds}
              onChange={(e) => setPageIds(e.target.value)}
              placeholder="123456789"
              required
            />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">{copy.countriesLabel}</span>
            <input
              className="mk-input"
              value={countries}
              onChange={(e) => setCountries(e.target.value)}
              placeholder="BR ou DE,FR"
              required
            />
          </label>
        </div>
        <div className="mk-page-actions">
          <button type="submit" className="mk-button mk-button--primary" disabled={actionsBusy}>
            {searching ? copy.searchBusy : isMock ? copy.searchCtaMock : copy.searchCta}
          </button>
        </div>
      </form>

      <form className="mk-stack" onSubmit={(event) => void onImport(event)} style={{ marginTop: '1.5rem' }}>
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
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void refresh()} disabled={actionsBusy}>
            Listar
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={actionsBusy}>
            {isMock ? copy.importCtaMock : copy.importCta}
          </button>
        </div>
      </form>

      {notice ? <p className="mk-muted" role="status">{notice}</p> : null}
      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {ads.length === 0 ? (
        <p className="mk-muted">{isMock ? copy.emptyMock : copy.empty}</p>
      ) : (
        <ul className="mk-stack" style={{ listStyle: 'none', padding: 0, marginTop: '1.5rem' }}>
          {ads.map((ad) => {
            const sourceBadge = competitorSourceBadge(ad.source)
            const coverageBadge = competitorCoverageBadge(ad.coverage)
            return (
              <li key={ad.id} className="mk-panel" style={{ padding: '1rem' }}>
                <div className="mk-page-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <strong>{ad.competitorName}</strong>
                  <span className="mk-page-actions" style={{ gap: '0.5rem' }}>
                    <DataSourceBadge badge={sourceBadge} />
                    <CoverageBadge badge={coverageBadge} />
                  </span>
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
