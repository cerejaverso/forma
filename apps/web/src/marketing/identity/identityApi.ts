import type { BrandProfileDraft, MetaConnectedAssets, MetaConnectScope } from '@forma/contracts'
import { marketingApi } from '../api'
import type {
  BrandProfile,
  CompetitorAdSnapshot,
  MetaConnection,
  MetaInsightSyncResult,
  IdentityCoverageBadge,
  IdentityDataSourceBadge,
  IdentityDataSourceKind,
  AdLibraryCoverage,
} from './types'
import { identityCopy } from './copy'
import {
  fixtureAssistedCompetitorAd,
  fixtureBrandProfile,
  fixtureMetaConnection,
  fixtureOwnedInsights,
  fixturePublicCompetitorAd,
} from './fixtures'

export type MetaOAuthStartResult = {
  state: string
  scopes: MetaConnectScope[]
  authorizationUrl: string
  connection: MetaConnection
  expiresAt?: string
}

export type MetaOAuthCompleteInput = {
  state: string
  code?: string
  accessToken?: string
  redirectUri?: string
  assets?: MetaConnectedAssets
  scopes?: MetaConnectScope[]
}

/** Client for identity UI — HTTP (produção) ou in-memory (workbench/demo). */
export type IdentityMarketingClient = {
  readonly mode: 'http' | 'memory'
  getBrandProfile(brandId: string): Promise<BrandProfile | null>
  saveBrandProfile(profile: BrandProfile): Promise<BrandProfile>
  validateBrandProfile(brandId: string): Promise<BrandProfile>
  getMetaConnection(brandId: string): Promise<MetaConnection | null>
  startMetaOAuth(brandId: string, input?: { redirectUri?: string }): Promise<MetaOAuthStartResult>
  completeMetaOAuth(brandId: string, input: MetaOAuthCompleteInput): Promise<MetaConnection>
  disconnectMeta(brandId: string): Promise<MetaConnection>
  /** Mock-only: set connection status without OAuth. */
  setMetaConnection(connection: MetaConnection): Promise<MetaConnection>
  getOwnedInsights(brandId: string): Promise<MetaInsightSyncResult | null>
  /** Mock-only: store owned insights rows. */
  setOwnedInsights(result: MetaInsightSyncResult, brandId: string): Promise<MetaInsightSyncResult>
  /** POST sync owned Meta insights for the connected account (date range YYYY-MM-DD). */
  syncOwnedInsights(
    brandId: string,
    input: { dateStart: string; dateStop: string; level?: 'account' | 'campaign' | 'adset' | 'ad' },
  ): Promise<MetaInsightSyncResult>
  syncIgInsights(
    brandId: string,
    input: { dateStart: string; dateStop: string },
  ): Promise<MetaInsightSyncResult>
  importAssistedAd(snapshot: CompetitorAdSnapshot): Promise<CompetitorAdSnapshot>
  listCompetitorAds(brandId: string): Promise<CompetitorAdSnapshot[]>
  searchAdsLibrary(
    brandId: string,
    input: { pageIds: string[]; countries: string[]; competitorName: string },
  ): Promise<{ ads: CompetitorAdSnapshot[]; imported: number }>
  /** Seed demo profile + connection + sample ads for manual checklist. */
  seedDemo(brandId: string): Promise<void>
}

function assertNoCompetitorPerformanceClaims(snapshot: CompetitorAdSnapshot) {
  const blob = [
    snapshot.notes ?? '',
    ...snapshot.bodies,
    snapshot.competitorName,
  ].join(' ').toLocaleLowerCase('pt-BR')

  if (/\broas\b/.test(blob) || /gasto exacto|gasto exato do concorrente/.test(blob)) {
    throw new Error(
      'Importação rejeitada: não invente ROAS ou gasto exato de concorrente. Use transparência pública ou importação assistida sem métricas de performance.',
    )
  }
}

export function dataSourceBadge(kind: IdentityDataSourceKind): IdentityDataSourceBadge {
  const base = identityCopy.badges[kind]
  switch (kind) {
    case 'owned_insights':
      return { kind, label: base.label, tone: 'owned', hint: base.hint }
    case 'ads_archive_api':
      return { kind, label: base.label, tone: 'public', hint: base.hint }
    case 'assisted_import':
      return { kind, label: base.label, tone: 'assisted', hint: base.hint }
  }
}

/** Map competitor ad source → honest badge (never owned_insights). */
export function competitorSourceBadge(
  source: CompetitorAdSnapshot['source'],
): IdentityDataSourceBadge {
  return dataSourceBadge(source === 'assisted_import' ? 'assisted_import' : 'ads_archive_api')
}

export function competitorCoverageBadge(coverage: AdLibraryCoverage): IdentityCoverageBadge {
  const copy = identityCopy.coverage[coverage]
  const tone: IdentityCoverageBadge['tone'] =
    coverage === 'eu_commercial' || coverage === 'political_issue'
      ? 'public'
      : coverage === 'assisted_recommended'
        ? 'assisted'
        : 'unsupported'
  return {
    coverage,
    label: copy.label,
    hint: copy.hint,
    tone,
  }
}

function toUpsertBody(profile: BrandProfile): Omit<BrandProfileDraft, 'brandId'> {
  return {
    synthesis: profile.synthesis,
    business: profile.business,
    positioning: profile.positioning,
    voice: profile.voice,
    preferredTerms: profile.preferredTerms,
    forbiddenTerms: profile.forbiddenTerms,
    repertoireNotes: profile.repertoireNotes,
    exposureLimits: profile.exposureLimits,
    evidenceSamples: profile.evidenceSamples,
    soundsLike: profile.soundsLike,
    doesNotSoundLike: profile.doesNotSoundLike,
    instructionsForAgents: profile.instructionsForAgents,
  }
}

const unsupported = (feature: string) =>
  new Error(`${feature} só está disponível no client mock (workbench).`)

/** Competitor intel local até existir API HTTP — não inventa ROAS. */
const localCompetitorAds = new Map<string, CompetitorAdSnapshot[]>()

/**
 * Adapter HTTP contra APIs de Brand Profile + Meta Connect.
 * Competitor ads: local no browser até existir API HTTP.
 */
export function createHttpIdentityClient(): IdentityMarketingClient {
  return {
    mode: 'http',
    async getBrandProfile(brandId) {
      return marketingApi.brandProfile(brandId)
    },
    async saveBrandProfile(profile) {
      return marketingApi.upsertBrandProfile(profile.brandId, toUpsertBody(profile))
    },
    async validateBrandProfile(brandId) {
      return marketingApi.validateBrandProfile(brandId)
    },
    async getMetaConnection(brandId) {
      return marketingApi.metaConnection(brandId)
    },
    async startMetaOAuth(brandId, input = {}) {
      return marketingApi.startMetaOAuth(brandId, input)
    },
    async completeMetaOAuth(brandId, input) {
      const result = await marketingApi.completeMetaOAuth(brandId, input)
      return result.connection
    },
    async disconnectMeta(brandId) {
      return marketingApi.disconnectMeta(brandId)
    },
    async setMetaConnection() {
      throw unsupported('setMetaConnection')
    },
    async getOwnedInsights(brandId) {
      const listed = await marketingApi.metaInsights(brandId)
      if (!listed || listed.rows.length === 0) return null
      return {
        connectionId: listed.connectionId,
        syncedAt: new Date().toISOString(),
        rows: listed.rows,
        warnings: [],
      }
    },
    async setOwnedInsights() {
      throw unsupported('setOwnedInsights')
    },
    async syncOwnedInsights(brandId, input) {
      return marketingApi.syncMetaInsights(brandId, input)
    },
    async syncIgInsights(brandId, input) {
      return marketingApi.syncIgInsights(brandId, input)
    },
    async importAssistedAd(snapshot) {
      assertNoCompetitorPerformanceClaims(snapshot)
      return marketingApi.importCompetitorAd(snapshot.brandId, {
        competitorName: snapshot.competitorName,
        url: snapshot.snapshotUrl,
        snapshotUrl: snapshot.snapshotUrl,
        bodies: snapshot.bodies,
        platforms: snapshot.platforms,
        pageId: snapshot.pageId,
        adArchiveId: snapshot.adArchiveId,
        notes: snapshot.notes,
        active: snapshot.active,
        country: 'BR',
      })
    },
    async listCompetitorAds(brandId) {
      return marketingApi.listCompetitorAds(brandId)
    },
    async searchAdsLibrary(brandId, input) {
      return marketingApi.searchAdsLibrary(brandId, input)
    },
    async seedDemo() {
      throw unsupported('seedDemo')
    },
  }
}

export function createInMemoryIdentityClient(): IdentityMarketingClient {
  const profiles = new Map<string, BrandProfile>()
  const connections = new Map<string, MetaConnection>()
  const insights = new Map<string, MetaInsightSyncResult>()
  const ads = new Map<string, CompetitorAdSnapshot[]>()
  const oauthSessions = new Map<string, { brandId: string; connection: MetaConnection }>()

  return {
    mode: 'memory',
    async getBrandProfile(brandId) {
      return profiles.get(brandId) ?? null
    },
    async saveBrandProfile(profile) {
      const stamped: BrandProfile = {
        ...profile,
        status: profile.status === 'validated' ? 'validated' : 'provisional',
        updatedAt: new Date().toISOString(),
      }
      profiles.set(stamped.brandId, stamped)
      return stamped
    },
    async validateBrandProfile(brandId) {
      const current = profiles.get(brandId)
      if (!current) throw new Error('Perfil de marca não encontrado.')
      const validated: BrandProfile = {
        ...current,
        status: 'validated',
        version: current.version + 1,
        updatedAt: new Date().toISOString(),
      }
      profiles.set(brandId, validated)
      return validated
    },
    async getMetaConnection(brandId) {
      return connections.get(brandId) ?? null
    },
    async startMetaOAuth(brandId) {
      const connection = {
        ...fixtureMetaConnection(brandId),
        status: 'pending' as const,
        connectedAt: null,
        updatedAt: new Date().toISOString(),
      }
      connections.set(brandId, connection)
      const state = `mem_state_${brandId}_${Date.now()}`
      oauthSessions.set(state, { brandId, connection })
      return {
        state,
        scopes: connection.scopes,
        authorizationUrl: `https://www.facebook.com/v21.0/dialog/oauth?state=${encodeURIComponent(state)}&placeholder=1`,
        connection,
      }
    },
    async completeMetaOAuth(brandId, input) {
      const session = oauthSessions.get(input.state)
      if (!session || session.brandId !== brandId) {
        throw new Error('OAuth state inválido neste mock.')
      }
      oauthSessions.delete(input.state)
      const assets = input.assets ?? {
        pageId: 'page_mock',
        pageName: 'Mock Page',
        adAccountIds: ['act_mock'],
      }
      const connected: MetaConnection = {
        ...session.connection,
        status: 'connected',
        assets,
        scopes: input.scopes ?? session.connection.scopes,
        connectedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastError: null,
      }
      connections.set(brandId, connected)
      return connected
    },
    async disconnectMeta(brandId) {
      const current = connections.get(brandId)
      if (!current) throw new Error('Nenhuma conexão Meta para esta marca.')
      const revoked: MetaConnection = {
        ...current,
        status: 'revoked',
        connectedAt: null,
        updatedAt: new Date().toISOString(),
      }
      connections.set(brandId, revoked)
      return revoked
    },
    async setMetaConnection(connection) {
      connections.set(connection.brandId, connection)
      return connection
    },
    async getOwnedInsights(brandId) {
      return insights.get(brandId) ?? null
    },
    async setOwnedInsights(result, brandId) {
      insights.set(brandId, result)
      return result
    },
    /** Mock: regrava fixture owned com o intervalo pedido (sem chamada Meta). */
    async syncOwnedInsights(brandId, input) {
      const base = fixtureOwnedInsights(brandId)
      const next: MetaInsightSyncResult = {
        ...base,
        syncedAt: new Date().toISOString(),
        rows: base.rows.map((row) => ({
          ...row,
          dateStart: input.dateStart,
          dateStop: input.dateStop,
          level: input.level === 'account' || input.level === 'adset' || input.level === 'ad'
            ? input.level
            : row.level,
        })),
        warnings: [],
      }
      insights.set(brandId, next)
      return next
    },
    async syncIgInsights(brandId, input) {
      const base = fixtureOwnedInsights(brandId)
      const next: MetaInsightSyncResult = {
        ...base,
        syncedAt: new Date().toISOString(),
        rows: base.rows.map((row) => ({
          ...row,
          level: 'account' as const,
          externalId: `ig:mock:${input.dateStart}`,
          dateStart: input.dateStart,
          dateStop: input.dateStop,
          spend: undefined,
          clicks: undefined,
        })),
        warnings: ['Mock IG organic sync — sem chamada à Graph.'],
      }
      insights.set(brandId, next)
      return next
    },
    async importAssistedAd(snapshot) {
      assertNoCompetitorPerformanceClaims(snapshot)
      const normalized: CompetitorAdSnapshot = {
        ...snapshot,
        source: 'assisted_import',
        importedAt: snapshot.importedAt || new Date().toISOString(),
      }
      const list = ads.get(normalized.brandId) ?? []
      list.push(normalized)
      ads.set(normalized.brandId, list)
      return normalized
    },
    async listCompetitorAds(brandId) {
      return [...(ads.get(brandId) ?? [])]
    },
    async searchAdsLibrary(brandId, input) {
      const pageIds = input.pageIds.map((id) => id.trim()).filter(Boolean)
      const countries = input.countries.map((code) => code.trim().toUpperCase()).filter(Boolean)
      if (!pageIds.length || !countries.length) {
        throw new Error('Informe pageIds e countries para buscar na Ad Library.')
      }
      const coverage = countries[0] === 'BR' || countries[0] === 'US'
        ? 'assisted_recommended' as const
        : countries[0] === 'DE' || countries[0] === 'FR' || countries[0] === 'GB'
          ? 'eu_commercial' as const
          : 'political_issue' as const
      const snapshot: CompetitorAdSnapshot = {
        id: `ad_archive_mock_${Date.now()}`,
        brandId,
        competitorName: input.competitorName.trim() || 'Concorrente (API)',
        pageId: pageIds[0],
        source: 'ads_archive_api',
        coverage,
        bodies: ['(mock) anúncio via ads_archive — sem ROAS de concorrente.'],
        platforms: ['facebook', 'instagram'],
        active: true,
        importedAt: new Date().toISOString(),
        notes: `Mock Ad Library · países ${countries.join(', ')}.`,
      }
      const list = ads.get(brandId) ?? []
      list.unshift(snapshot)
      ads.set(brandId, list)
      return { ads: [snapshot], imported: 1 }
    },
    async seedDemo(brandId) {
      profiles.set(brandId, fixtureBrandProfile(brandId))
      connections.set(brandId, fixtureMetaConnection(brandId))
      insights.set(brandId, fixtureOwnedInsights(brandId))
      ads.set(brandId, [
        fixturePublicCompetitorAd(brandId),
        fixtureAssistedCompetitorAd(brandId),
      ])
    },
  }
}
