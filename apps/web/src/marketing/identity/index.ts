export type {
  BrandProfile,
  BrandProfileDraft,
  CompetitorAdSnapshot,
  CompetitorAdSource,
  AdLibraryCoverage,
  MetaConnection,
  MetaInsightSyncResult,
  IdentityDataSourceBadge,
  IdentityDataSourceKind,
} from './types'

export {
  brandProfileSchema,
  brandProfileDraftSchema,
  competitorAdSnapshotSchema,
  metaConnectionSchema,
  metaInsightSyncResultSchema,
  META_CONNECT_V1_SCOPES,
} from './types'

export { identityCopy } from './copy'
export {
  fixtureBrandProfile,
  fixtureMetaConnection,
  fixtureOwnedInsights,
  fixturePublicCompetitorAd,
  fixtureAssistedCompetitorAd,
} from './fixtures'
export {
  createInMemoryIdentityClient,
  dataSourceBadge,
  competitorSourceBadge,
  type IdentityMarketingClient,
} from './identityApi'
export { DataSourceBadge } from './DataSourceBadge'
export { BrandProfilePanel } from './BrandProfilePanel'
export { MetaConnectPanel } from './MetaConnectPanel'
export { CompetitorIntelPanel } from './CompetitorIntelPanel'
export { IdentityWorkbench } from './IdentityWorkbench'

/** Módulos de UI de identidade — ainda não ligados em App.tsx. */
export const IDENTITY_UI_MODULES = [
  { id: 'brand-profile', module: 'BrandProfilePanel', wave: 1 },
  { id: 'meta-connect', module: 'MetaConnectPanel', wave: 'meta' },
  { id: 'competitor-intel', module: 'CompetitorIntelPanel', wave: 'intel' },
  { id: 'workbench', module: 'IdentityWorkbench', wave: 'all' },
] as const
