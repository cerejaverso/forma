import { useEffect, useState, type FormEvent } from 'react'
import type { MetaConnection, MetaInsightSyncResult } from './types'
import type { IdentityMarketingClient } from './identityApi'
import { identityCopy } from './copy'
import { fixtureMetaConnection, fixtureOwnedInsights } from './fixtures'
import { DataSourceBadge } from './DataSourceBadge'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  userId?: string
  initialConnection?: MetaConnection | null
  initialInsights?: MetaInsightSyncResult | null
}

/** Last N calendar days as YYYY-MM-DD (inclusive end = today UTC). */
function ownedInsightsDateRange(days = 30): { dateStart: string; dateStop: string } {
  const stop = new Date()
  const start = new Date(stop)
  start.setUTCDate(stop.getUTCDate() - (days - 1))
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  return { dateStart: iso(start), dateStop: iso(stop) }
}

function statusLabel(status: MetaConnection['status'] | undefined, copy: typeof identityCopy.metaConnect, isMock: boolean) {
  switch (status) {
    case 'connected':
      return isMock ? copy.connectedMock : copy.connected
    case 'needs_reauth':
      return copy.reauth
    case 'revoked':
      return copy.revoked
    case 'pending':
      return copy.pending
    default:
      return isMock ? copy.disconnectedMock : copy.disconnected
  }
}

/**
 * Meta Connect + insights da conta própria.
 * Badges owned ≠ transparência pública. OAuth read-only via API.
 */
export function MetaConnectPanel({
  brandId,
  client,
  userId = 'user_identity',
  initialConnection = null,
  initialInsights = null,
}: Props) {
  const [connection, setConnection] = useState<MetaConnection | null>(initialConnection)
  const [insights, setInsights] = useState<MetaInsightSyncResult | null>(initialInsights)
  const [busy, setBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [oauthState, setOauthState] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [oauthCode, setOauthCode] = useState('')
  const [redirectUri, setRedirectUri] = useState(
    () => (typeof window !== 'undefined' ? `${window.location.origin}/app/meta/oauth/callback` : ''),
  )
  const [pageId, setPageId] = useState('')
  const [pageName, setPageName] = useState('')
  const copy = identityCopy.metaConnect
  const isMock = client.mode === 'memory'

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      setError(null)
      try {
        const [nextConn, nextInsights] = await Promise.all([
          client.getMetaConnection(brandId),
          client.getOwnedInsights(brandId),
        ])
        if (cancelled) return
        setConnection(nextConn)
        setInsights(nextInsights)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha ao carregar Meta Connect.')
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
      const [nextConn, nextInsights] = await Promise.all([
        client.getMetaConnection(brandId),
        client.getOwnedInsights(brandId),
      ])
      setConnection(nextConn)
      setInsights(nextInsights)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar status.')
    } finally {
      setBusy(false)
    }
  }

  async function connect() {
    setBusy(true)
    setError(null)
    try {
      if (isMock) {
        const next = await client.setMetaConnection(fixtureMetaConnection(brandId, userId))
        const owned = await client.setOwnedInsights(fixtureOwnedInsights(brandId), brandId)
        setConnection(next)
        setInsights(owned)
        return
      }
      const started = await client.startMetaOAuth(brandId, {
        redirectUri: redirectUri.trim() || undefined,
      })
      setConnection(started.connection)
      setOauthState(started.state)
      window.open(started.authorizationUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao iniciar OAuth Meta.')
    } finally {
      setBusy(false)
    }
  }

  async function disconnect() {
    setBusy(true)
    setError(null)
    try {
      const next = await client.disconnectMeta(brandId)
      setConnection(next)
      setInsights(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao desconectar Meta.')
    } finally {
      setBusy(false)
    }
  }

  async function onCodeComplete(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const next = await client.completeMetaOAuth(brandId, {
        state: oauthState.trim(),
        code: oauthCode.trim(),
        redirectUri: redirectUri.trim(),
      })
      setConnection(next)
      setOauthCode('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao concluir OAuth com code.')
    } finally {
      setBusy(false)
    }
  }

  async function onSandboxComplete(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const next = await client.completeMetaOAuth(brandId, {
        state: oauthState.trim(),
        accessToken: accessToken.trim(),
        assets: {
          pageId: pageId.trim() || 'page_sandbox',
          pageName: pageName.trim() || undefined,
          adAccountIds: [],
        },
      })
      setConnection(next)
      setAccessToken('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao concluir OAuth.')
    } finally {
      setBusy(false)
    }
  }

  async function syncInsights() {
    setSyncing(true)
    setError(null)
    try {
      const range = ownedInsightsDateRange(30)
      const next = await client.syncOwnedInsights(brandId, { ...range, level: 'campaign' })
      setInsights(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao sincronizar insights da conta conectada.')
    } finally {
      setSyncing(false)
    }
  }

  async function syncIgInsights() {
    setSyncing(true)
    setError(null)
    try {
      const range = ownedInsightsDateRange(30)
      const next = await client.syncIgInsights(brandId, range)
      setInsights(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao sincronizar insights orgânicos do Instagram.')
    } finally {
      setSyncing(false)
    }
  }

  const row = insights?.rows[0]
  const warnings = insights?.warnings ?? []
  const isConnected = connection?.status === 'connected'
  const canDisconnect = isConnected || connection?.status === 'pending' || connection?.status === 'needs_reauth'
  const actionsBusy = busy || syncing

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="identity-meta-connect-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{isMock ? 'Workbench · Meta' : 'Identity · Meta'}</p>
          <h2 id="identity-meta-connect-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
        <DataSourceBadge kind="owned_insights" />
      </header>

      <p className="mk-muted">{statusLabel(connection?.status, copy, isMock)}</p>
      <p className="mk-muted">{isMock ? copy.oauthHintMock : copy.oauthHint}</p>

      {connection?.status === 'connected' && connection.assets.pageName ? (
        <p>
          Página: <strong>{connection.assets.pageName}</strong>
          {connection.assets.igUsername ? ` · @${connection.assets.igUsername}` : null}
        </p>
      ) : null}

      <div className="mk-page-actions">
        <button type="button" className="mk-button mk-button--secondary" onClick={() => void refresh()} disabled={actionsBusy}>
          Atualizar status
        </button>
        <button type="button" className="mk-button mk-button--primary" onClick={() => void connect()} disabled={actionsBusy}>
          {isMock ? copy.connectCtaMock : copy.connectCta}
        </button>
        {isConnected ? (
          <>
            <button
              type="button"
              className="mk-button mk-button--secondary"
              onClick={() => void syncInsights()}
              disabled={actionsBusy}
            >
              {syncing ? copy.syncInsightsBusy : isMock ? copy.syncInsightsCtaMock : copy.syncInsightsCta}
            </button>
            <button
              type="button"
              className="mk-button mk-button--secondary"
              onClick={() => void syncIgInsights()}
              disabled={actionsBusy}
            >
              {syncing ? copy.syncIgInsightsBusy : isMock ? copy.syncIgInsightsCtaMock : copy.syncIgInsightsCta}
            </button>
          </>
        ) : null}
        {canDisconnect && !isMock ? (
          <button type="button" className="mk-button mk-button--quiet" onClick={() => void disconnect()} disabled={actionsBusy}>
            {copy.disconnectCta}
          </button>
        ) : null}
      </div>

      {!isMock ? (
        <>
          <details className="mk-advanced-fields mk-brand-disclosure" style={{ marginTop: '1.25rem' }} open>
            <summary>
              <span>
                <strong>OAuth · completar com code</strong>
                <small>{copy.codeCompleteHint}</small>
              </span>
            </summary>
            <form className="mk-stack mk-brand-disclosure__content" onSubmit={(event) => void onCodeComplete(event)}>
              <label className="mk-field">
                <span className="mk-field__label">State</span>
                <input className="mk-input" value={oauthState} onChange={(e) => setOauthState(e.target.value)} required />
              </label>
              <label className="mk-field">
                <span className="mk-field__label">{copy.codeLabel}</span>
                <input
                  className="mk-input"
                  value={oauthCode}
                  onChange={(e) => setOauthCode(e.target.value)}
                  required
                  autoComplete="off"
                />
              </label>
              <label className="mk-field">
                <span className="mk-field__label">{copy.redirectUriLabel}</span>
                <input
                  className="mk-input"
                  value={redirectUri}
                  onChange={(e) => setRedirectUri(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="mk-button mk-button--primary" disabled={actionsBusy}>
                {copy.codeCompleteCta}
              </button>
            </form>
          </details>

          <details className="mk-advanced-fields mk-brand-disclosure" style={{ marginTop: '1rem' }}>
            <summary>
              <span>
                <strong>Sandbox · oauth/complete</strong>
                <small>{copy.sandboxCompleteHint}</small>
              </span>
            </summary>
            <form className="mk-stack mk-brand-disclosure__content" onSubmit={(event) => void onSandboxComplete(event)}>
              <label className="mk-field">
                <span className="mk-field__label">State</span>
                <input className="mk-input" value={oauthState} onChange={(e) => setOauthState(e.target.value)} required />
              </label>
              <label className="mk-field">
                <span className="mk-field__label">Access token (teste)</span>
                <input
                  className="mk-input"
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="off"
                />
              </label>
              <div className="mk-form-grid mk-form-grid--2">
                <label className="mk-field">
                  <span className="mk-field__label">Page ID</span>
                  <input className="mk-input" value={pageId} onChange={(e) => setPageId(e.target.value)} placeholder="page_1" />
                </label>
                <label className="mk-field">
                  <span className="mk-field__label">Nome da página</span>
                  <input className="mk-input" value={pageName} onChange={(e) => setPageName(e.target.value)} />
                </label>
              </div>
              <button type="submit" className="mk-button mk-button--secondary" disabled={actionsBusy}>
                {copy.completeCta}
              </button>
            </form>
          </details>
        </>
      ) : null}

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      <div className="mk-stack" style={{ marginTop: '1.5rem' }}>
        <h3>{copy.insightsEyebrow}</h3>
        <p className="mk-muted">{isMock ? copy.insightsHintMock : copy.insightsHint}</p>
        {insights?.syncedAt ? (
          <p className="mk-muted">
            Última sync: {new Date(insights.syncedAt).toLocaleString('pt-BR')}
            {row?.dateStart && row?.dateStop ? ` · ${row.dateStart} → ${row.dateStop}` : null}
          </p>
        ) : null}
        {row ? (
          <ul>
            <li>Impressões: {row.impressions?.toLocaleString('pt-BR')}</li>
            <li>Cliques: {row.clicks?.toLocaleString('pt-BR')}</li>
            <li>Spend: {row.spend?.toLocaleString('pt-BR', { style: 'currency', currency: row.currency ?? 'BRL' })}</li>
            <li>CTR: {row.ctr != null ? `${row.ctr}%` : '—'}</li>
            <li>Compras: {row.purchases ?? '—'}</li>
          </ul>
        ) : (
          <p className="mk-muted">{isMock ? copy.insightsEmptyMock : copy.insightsEmpty}</p>
        )}
        {warnings.length > 0 ? (
          <ul className="mk-field__error" role="status">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}
