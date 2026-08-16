import { useEffect, useState, type FormEvent } from 'react'
import type { BusinessDiscoverySnapshot } from '@forma/contracts'
import type { CompetitorAdSnapshot } from './types'
import type { IdentityMarketingClient } from './identityApi'
import { competitorSourceBadge } from './identityApi'
import { identityCopy } from './copy'
import { marketingApi, toMessage } from '../api'
import { Button, Field, Input, Textarea } from '../ui'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  initialAds?: CompetitorAdSnapshot[]
  /** When nested under Conexões details — skip duplicate title. */
  embedded?: boolean
}

function splitCsv(value: string): string[] {
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
}

/**
 * Competitor Intel — lista e importação, sem badges nem disclaimers empilhados.
 */
export function CompetitorIntelPanel({ brandId, client, initialAds = [], embedded = false }: Props) {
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
      setNotice(`@${snapshot.username}: ${snapshot.followersCount ?? '—'} seguidores`)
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
        bodies: body.trim() ? [body.trim()] : ['(sem texto)'],
        platforms: ['instagram'],
        active: true,
        importedAt: new Date().toISOString(),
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
    <section className="mk-identity-block" aria-labelledby={embedded ? undefined : 'identity-competitor-intel-title'}>
      <header className="mk-identity-block__header">
        {embedded ? null : (
          <div>
            <h3 id="identity-competitor-intel-title">{copy.title}</h3>
          </div>
        )}
        <Button type="button" variant="quiet" onClick={() => void refresh()} loading={actionsBusy}>
          {copy.listCta}
        </Button>
      </header>

      {!isMock ? (
        <form className="mk-wizard-fields" onSubmit={(event) => void onDiscovery(event)}>
          <h4>{copy.discoveryTitle}</h4>
          <Field label={copy.discoveryUsername}>
            <Input
              value={discoveryUsername}
              onChange={(e) => setDiscoveryUsername(e.target.value)}
              placeholder="marca_concorrente"
              required
            />
          </Field>
          <div className="mk-page-actions">
            <Button type="submit" variant="secondary" loading={actionsBusy}>
              {copy.discoveryCta}
            </Button>
          </div>
          {discovery.length > 0 ? (
            <ul className="mk-identity-plain-list mk-stack--list">
              {discovery.slice(0, 5).map((item) => (
                <li key={item.id}>
                  @{item.username}: {item.followersCount?.toLocaleString('pt-BR') ?? '—'} seguidores
                  {item.mediaCount != null ? ` · ${item.mediaCount} posts` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </form>
      ) : null}

      <details className="mk-advanced-fields mk-brand-disclosure">
        <summary>
          <span><strong>{copy.searchTitle}</strong></span>
        </summary>
        <form className="mk-brand-disclosure__content mk-wizard-fields" onSubmit={(event) => void onSearch(event)}>
          <Field label="Nome do concorrente">
            <Input value={searchName} onChange={(e) => setSearchName(e.target.value)} placeholder="Ex.: Rival" />
          </Field>
          <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
            <Field label={copy.pageIdsLabel}>
              <Input value={pageIds} onChange={(e) => setPageIds(e.target.value)} placeholder="123456789" required />
            </Field>
            <Field label={copy.countriesLabel}>
              <Input value={countries} onChange={(e) => setCountries(e.target.value)} placeholder="BR" required />
            </Field>
          </div>
          <div className="mk-page-actions">
            <Button type="submit" loading={actionsBusy}>
              {searching ? copy.searchBusy : isMock ? copy.searchCtaMock : copy.searchCta}
            </Button>
          </div>
        </form>
      </details>

      <form className="mk-wizard-fields" onSubmit={(event) => void onImport(event)}>
        <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
          <Field label="Nome do concorrente">
            <Input value={competitorName} onChange={(e) => setCompetitorName(e.target.value)} placeholder="Ex.: Rival BR" />
          </Field>
          <Field label="URL Ad Library">
            <Input
              type="url"
              value={snapshotUrl}
              onChange={(e) => setSnapshotUrl(e.target.value)}
              placeholder="https://www.facebook.com/ads/library/?id=…"
            />
          </Field>
        </div>
        <Field label="Texto do anúncio">
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Cole o copy público" />
        </Field>
        <div className="mk-page-actions">
          <Button type="submit" loading={actionsBusy}>
            {isMock ? copy.importCtaMock : copy.importCta}
          </Button>
        </div>
      </form>

      {notice ? <p className="mk-muted" role="status">{notice}</p> : null}
      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {ads.length === 0 ? (
        <p className="mk-muted">{isMock ? copy.emptyMock : copy.empty}</p>
      ) : (
        <ul className="mk-identity-ad-list">
          {ads.map((ad) => {
            const source = competitorSourceBadge(ad.source)
            return (
              <li key={ad.id}>
                <div className="mk-identity-ad-list__head">
                  <strong>{ad.competitorName}</strong>
                  <span className="mk-muted">{source.label}</span>
                </div>
                {ad.bodies[0] ? <p>{ad.bodies[0]}</p> : null}
                {ad.euTotalReach != null ? (
                  <p className="mk-muted">Reach UE: {ad.euTotalReach.toLocaleString('pt-BR')}</p>
                ) : null}
                {ad.snapshotUrl ? (
                  <a href={ad.snapshotUrl} target="_blank" rel="noreferrer">
                    Ad Library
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
