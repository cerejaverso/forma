import type {
  BrandProfile,
  CompetitorAdSnapshot,
  MetaConnection,
  MetaInsightSyncResult,
  IdentityDataSourceBadge,
  IdentityDataSourceKind,
} from './types'
import { identityCopy } from './copy'
import {
  fixtureAssistedCompetitorAd,
  fixtureBrandProfile,
  fixtureMetaConnection,
  fixtureOwnedInsights,
  fixturePublicCompetitorAd,
} from './fixtures'

/** Client stub for identity UI — no real HTTP. */
export type IdentityMarketingClient = {
  getBrandProfile(brandId: string): Promise<BrandProfile | null>
  saveBrandProfile(profile: BrandProfile): Promise<BrandProfile>
  getMetaConnection(brandId: string): Promise<MetaConnection | null>
  /** Mock-only: set connection status without OAuth. */
  setMetaConnection(connection: MetaConnection): Promise<MetaConnection>
  getOwnedInsights(brandId: string): Promise<MetaInsightSyncResult | null>
  /** Mock-only: store owned insights rows. */
  setOwnedInsights(result: MetaInsightSyncResult, brandId: string): Promise<MetaInsightSyncResult>
  importAssistedAd(snapshot: CompetitorAdSnapshot): Promise<CompetitorAdSnapshot>
  listCompetitorAds(brandId: string): Promise<CompetitorAdSnapshot[]>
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

export function createInMemoryIdentityClient(): IdentityMarketingClient {
  const profiles = new Map<string, BrandProfile>()
  const connections = new Map<string, MetaConnection>()
  const insights = new Map<string, MetaInsightSyncResult>()
  const ads = new Map<string, CompetitorAdSnapshot[]>()

  return {
    async getBrandProfile(brandId) {
      return profiles.get(brandId) ?? null
    },
    async saveBrandProfile(profile) {
      const stamped: BrandProfile = {
        ...profile,
        updatedAt: new Date().toISOString(),
      }
      profiles.set(stamped.brandId, stamped)
      return stamped
    },
    async getMetaConnection(brandId) {
      return connections.get(brandId) ?? null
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
    async importAssistedAd(snapshot) {
      assertNoCompetitorPerformanceClaims(snapshot)
      // source = how we got the data; coverage = market policy (BR/UE) — do not conflate.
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
