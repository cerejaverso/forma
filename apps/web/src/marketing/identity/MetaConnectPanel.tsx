import { useEffect, useState } from 'react'
import type { MetaConnection, MetaInsightSyncResult } from './types'
import type { IdentityMarketingClient } from './identityApi'
import { identityCopy } from './copy'
import { fixtureMetaConnection, fixtureOwnedInsights } from './fixtures'
import { marketingApi, toMessage } from '../api'
import { Button } from '../ui'
import {
  metaOAuthRedirectUri,
  saveMetaOAuthReturn,
  takeMetaEnrichmentNotice,
} from './metaOAuthSession'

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
 * Meta Connect SaaS — um botão para conectar; OAuth completa no callback.
 * Sem campos de state/token/page (isso era sandbox de engenharia).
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
  const [enriching, setEnriching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [applied, setApplied] = useState<string[]>([])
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
        const oauthNotice = takeMetaEnrichmentNotice(brandId)
        if (oauthNotice) {
          setApplied(oauthNotice.applied)
          setNotice(oauthNotice.llmUsed ? copy.enrichDoneLlm : copy.enrichDone)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha ao carregar Meta Connect.')
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId, client, copy.enrichDone, copy.enrichDoneLlm])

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
      const redirectUri = metaOAuthRedirectUri()
      const started = await client.startMetaOAuth(brandId, { redirectUri })
      saveMetaOAuthReturn({ brandId, state: started.state, redirectUri })
      setConnection(started.connection)
      window.location.assign(started.authorizationUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao iniciar OAuth Meta.')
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

  async function enrichFromMeta() {
    if (isMock) {
      setNotice('No mock, conecte no ambiente real para puxar a Meta.')
      return
    }
    setEnriching(true)
    setError(null)
    setNotice(null)
    try {
      const result = await marketingApi.enrichBrandFromMeta(brandId)
      setApplied(result.applied)
      setNotice(
        result.applied.length === 0
          ? copy.enrichEmpty
          : result.llmUsed
            ? copy.enrichDoneLlm
            : copy.enrichDone,
      )
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setEnriching(false)
    }
  }

  const row = insights?.rows[0]
  const warnings = insights?.warnings ?? []
  const isConnected = connection?.status === 'connected'
  const canDisconnect = isConnected || connection?.status === 'pending' || connection?.status === 'needs_reauth'
  const actionsBusy = busy || syncing || enriching
  const pageLabel = connection?.status === 'connected' && connection.assets.pageName
    ? [connection.assets.pageName, connection.assets.igUsername ? `@${connection.assets.igUsername}` : null]
        .filter(Boolean)
        .join(' · ')
    : null

  return (
    <section className="mk-identity-block" aria-labelledby="identity-meta-connect-title">
      <header className="mk-identity-block__header">
        <div>
          <h3 id="identity-meta-connect-title">{copy.title}</h3>
          <p className="mk-muted">
            {statusLabel(connection?.status, copy, isMock)}
            {pageLabel ? ` · ${pageLabel}` : null}
          </p>
        </div>
        <div className="mk-page-actions">
          {!isConnected ? (
            <Button type="button" onClick={() => void connect()} disabled={actionsBusy}>
              {isMock ? copy.connectCtaMock : copy.connectCta}
            </Button>
          ) : null}
          {canDisconnect && !isMock ? (
            <Button type="button" variant="quiet" onClick={() => void disconnect()} disabled={actionsBusy}>
              {copy.disconnectCta}
            </Button>
          ) : null}
          <Button type="button" variant="quiet" onClick={() => void refresh()} disabled={actionsBusy}>
            {copy.refreshCta}
          </Button>
        </div>
      </header>

      {isConnected ? (
        <div className="mk-page-actions">
          <Button type="button" onClick={() => void enrichFromMeta()} disabled={actionsBusy}>
            {enriching ? copy.enrichBusy : copy.enrichCta}
          </Button>
          <Button type="button" variant="secondary" onClick={() => void syncInsights()} disabled={actionsBusy}>
            {syncing ? copy.syncInsightsBusy : isMock ? copy.syncInsightsCtaMock : copy.syncInsightsCta}
          </Button>
          <Button type="button" variant="secondary" onClick={() => void syncIgInsights()} disabled={actionsBusy}>
            {syncing ? copy.syncIgInsightsBusy : isMock ? copy.syncIgInsightsCtaMock : copy.syncIgInsightsCta}
          </Button>
        </div>
      ) : null}

      {isConnected ? <p className="mk-muted">{copy.enrichHint}</p> : null}
      {notice ? <p role="status" className="mk-muted">{notice}</p> : null}
      {applied.length > 0 ? (
        <ul className="mk-muted" style={{ marginTop: 0 }}>
          {applied.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {isConnected || insights ? (
        <div className="mk-identity-metrics">
          <h4>{copy.insightsTitle}</h4>
          {insights?.syncedAt ? (
            <p className="mk-muted">
              {new Date(insights.syncedAt).toLocaleString('pt-BR')}
              {row?.dateStart && row?.dateStop ? ` · ${row.dateStart} → ${row.dateStop}` : null}
            </p>
          ) : null}
          {row ? (
            <dl className="mk-identity-metrics__grid">
              <div><dt>Impressões</dt><dd>{row.impressions?.toLocaleString('pt-BR') ?? '—'}</dd></div>
              <div><dt>Cliques</dt><dd>{row.clicks?.toLocaleString('pt-BR') ?? '—'}</dd></div>
              <div>
                <dt>Spend</dt>
                <dd>{row.spend?.toLocaleString('pt-BR', { style: 'currency', currency: row.currency ?? 'BRL' }) ?? '—'}</dd>
              </div>
              <div><dt>CTR</dt><dd>{row.ctr != null ? `${row.ctr}%` : '—'}</dd></div>
              <div><dt>Compras</dt><dd>{row.purchases ?? '—'}</dd></div>
            </dl>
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
      ) : null}
    </section>
  )
}
