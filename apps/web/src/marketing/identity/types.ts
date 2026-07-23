/**
 * Reexports spike marketing types from `@forma/contracts`.
 * UI stubs must not redefine schemas — contracts are the source of truth.
 */
import type { AdLibraryCoverage } from '@forma/contracts'

export type {
  BrandProfile,
  BrandProfileDraft,
  BrandProfileEvidenceKind,
  BrandProfileEvidenceSample,
  BrandProfileExample,
  BrandProfileStatus,
  BrandProfileValidationIssue,
  CompetitorAdSnapshot,
  CompetitorAdSource,
  AdLibraryCoverage,
  MetaConnection,
  MetaConnectionStatus,
  MetaConnectedAssets,
  MetaConnectScope,
  MetaInsightRow,
  MetaInsightSyncResult,
  ScaleSignal,
  ScaleSignalKind,
} from '@forma/contracts'

export {
  brandProfileSchema,
  brandProfileDraftSchema,
  competitorAdSnapshotSchema,
  metaConnectionSchema,
  metaInsightSyncResultSchema,
  META_CONNECT_V1_SCOPES,
} from '@forma/contracts'

/** Badge kinds aligned with Meta data products (never mix owned vs public). */
export type IdentityDataSourceKind =
  | 'owned_insights'
  | 'ads_archive_api'
  | 'assisted_import'

/** Coverage badge — orthogonal to source (API vs assisted). */
export type IdentityCoverageBadge = {
  coverage: AdLibraryCoverage
  label: string
  hint: string
  tone: 'public' | 'assisted' | 'unsupported'
}

export type IdentityDataSourceBadge = {
  kind: IdentityDataSourceKind
  label: string
  tone: 'owned' | 'public' | 'assisted'
  /** Short honesty note for tooltips / secondary copy. */
  hint: string
}
