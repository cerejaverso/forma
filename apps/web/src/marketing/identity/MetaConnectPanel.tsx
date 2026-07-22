import { useState } from 'react'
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

function statusLabel(status: MetaConnection['status'] | undefined, copy: typeof identityCopy.metaConnect) {
  switch (status) {
    case 'connected':
      return copy.connected
    case 'needs_reauth':
      return copy.reauth
    case 'revoked':
      return copy.revoked
    case 'pending':
    default:
      return copy.disconnected
  }
}

/**
 * Stub de UI — Meta Connect + insights da conta própria.
 * Badges owned ≠ transparência pública.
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
  const copy = identityCopy.metaConnect

  async function refresh() {
    setBusy(true)
    try {
      const [nextConn, nextInsights] = await Promise.all([
        client.getMetaConnection(brandId),
        client.getOwnedInsights(brandId),
      ])
      setConnection(nextConn)
      setInsights(nextInsights)
    } finally {
      setBusy(false)
    }
  }

  async function simulateConnect() {
    setBusy(true)
    try {
      const next = await client.setMetaConnection(fixtureMetaConnection(brandId, userId))
      const owned = await client.setOwnedInsights(fixtureOwnedInsights(brandId), brandId)
      setConnection(next)
      setInsights(owned)
    } finally {
      setBusy(false)
    }
  }

  const row = insights?.rows[0]

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="spike-meta-connect-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">Spike · Meta</p>
          <h2 id="spike-meta-connect-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
        <DataSourceBadge kind="owned_insights" />
      </header>

      <p className="mk-muted">{statusLabel(connection?.status, copy)}</p>
      <p className="mk-muted">{copy.noOAuth}</p>

      {connection?.status === 'connected' && connection.assets.pageName ? (
        <p>
          Página: <strong>{connection.assets.pageName}</strong>
          {connection.assets.igUsername ? ` · @${connection.assets.igUsername}` : null}
        </p>
      ) : null}

      <div className="mk-page-actions">
        <button type="button" className="mk-button mk-button--secondary" onClick={refresh} disabled={busy}>
          Atualizar status
        </button>
        <button type="button" className="mk-button mk-button--primary" onClick={simulateConnect} disabled={busy}>
          {copy.connectCta}
        </button>
      </div>

      <div className="mk-stack" style={{ marginTop: '1.5rem' }}>
        <h3>{copy.insightsEyebrow}</h3>
        {row ? (
          <ul>
            <li>Impressões: {row.impressions?.toLocaleString('pt-BR')}</li>
            <li>Cliques: {row.clicks?.toLocaleString('pt-BR')}</li>
            <li>Spend: {row.spend?.toLocaleString('pt-BR', { style: 'currency', currency: row.currency ?? 'BRL' })}</li>
            <li>CTR: {row.ctr != null ? `${row.ctr}%` : '—'}</li>
            <li>Compras: {row.purchases ?? '—'}</li>
          </ul>
        ) : (
          <p className="mk-muted">{copy.insightsEmpty}</p>
        )}
      </div>
    </section>
  )
}
