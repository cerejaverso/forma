import { z } from 'zod'

const identifierSchema = z.string().trim().min(1).max(128)
const isoDateTimeSchema = z.string().datetime({ offset: true })

/** Read-only scopes allowed in Forma Meta Connect v1. */
export const META_CONNECT_V1_SCOPES = [
  'ads_read',
  'instagram_basic',
  'instagram_manage_insights',
  'pages_show_list',
  'pages_read_engagement',
] as const

export const metaConnectScopeSchema = z.enum(META_CONNECT_V1_SCOPES)
export type MetaConnectScope = z.infer<typeof metaConnectScopeSchema>

/** Write / publish scopes rejected by Forma Meta Connect v1 (read-only). */
export const META_CONNECT_FORBIDDEN_SCOPES = [
  'ads_management',
  'instagram_content_publish',
  'instagram_business_content_publish',
  'pages_manage_posts',
  'publish_video',
] as const

export const metaForbiddenScopeSchema = z.enum(META_CONNECT_FORBIDDEN_SCOPES)
export type MetaForbiddenScope = z.infer<typeof metaForbiddenScopeSchema>

export const metaConnectionStatusSchema = z.enum([
  'pending',
  'connected',
  'needs_reauth',
  'revoked',
])
export type MetaConnectionStatus = z.infer<typeof metaConnectionStatusSchema>

export const metaConnectedAssetsSchema = z.object({
  pageId: z.string().trim().min(1).max(64).optional(),
  pageName: z.string().trim().max(200).optional(),
  igUserId: z.string().trim().min(1).max(64).optional(),
  igUsername: z.string().trim().max(120).optional(),
  adAccountIds: z.array(z.string().trim().min(1).max(64)).max(20),
}).strict()
export type MetaConnectedAssets = z.infer<typeof metaConnectedAssetsSchema>

export const metaConnectionSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  userId: identifierSchema,
  status: metaConnectionStatusSchema,
  scopes: z.array(metaConnectScopeSchema).min(1).max(12),
  assets: metaConnectedAssetsSchema,
  connectedAt: isoDateTimeSchema.nullable(),
  updatedAt: isoDateTimeSchema,
  lastError: z.string().trim().max(500).nullable(),
}).strict()
export type MetaConnection = z.infer<typeof metaConnectionSchema>

export const metaOAuthStateSchema = z.object({
  state: z.string().trim().min(16).max(128),
  brandId: identifierSchema,
  userId: identifierSchema,
  scopes: z.array(metaConnectScopeSchema).min(1).max(12),
  createdAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
  consumedAt: isoDateTimeSchema.nullable(),
}).strict()
export type MetaOAuthState = z.infer<typeof metaOAuthStateSchema>

export const metaAccountScopeSchema = z.enum(['owned', 'competitor_public'])
export type MetaAccountScope = z.infer<typeof metaAccountScopeSchema>

export const metaInsightRowSchema = z.object({
  id: identifierSchema,
  connectionId: identifierSchema,
  accountScope: z.literal('owned'),
  level: z.enum(['account', 'campaign', 'adset', 'ad', 'creative']),
  externalId: z.string().trim().min(1).max(128),
  formaCampaignId: identifierSchema.optional(),
  formaCreativeAssetId: identifierSchema.optional(),
  dateStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dateStop: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  impressions: z.number().nonnegative().optional(),
  reach: z.number().nonnegative().optional(),
  clicks: z.number().nonnegative().optional(),
  spend: z.number().nonnegative().optional(),
  cpc: z.number().nonnegative().optional(),
  cpm: z.number().nonnegative().optional(),
  ctr: z.number().nonnegative().optional(),
  purchases: z.number().nonnegative().optional(),
  currency: z.string().trim().min(3).max(8).optional(),
  rawMissing: z.array(z.string().trim().min(1).max(40)).max(20),
}).strict()
export type MetaInsightRow = z.infer<typeof metaInsightRowSchema>

export const metaInsightSyncResultSchema = z.object({
  connectionId: identifierSchema,
  syncedAt: isoDateTimeSchema,
  rows: z.array(metaInsightRowSchema).max(5_000),
  warnings: z.array(z.string().trim().min(1).max(400)).max(100),
}).strict()
export type MetaInsightSyncResult = z.infer<typeof metaInsightSyncResultSchema>

/**
 * Ad Library API coverage badge for a market.
 * Note (RECONCILE): META-CONNECT.md UI shorthand `assisted` / `unsupported_region`
 * maps to `assisted_recommended` / `unsupported` here — keep enums stable for Agents C/D/E/F.
 */
export const adLibraryCoverageSchema = z.enum([
  'eu_commercial',
  'political_issue',
  'assisted_recommended',
  'unsupported',
])
export type AdLibraryCoverage = z.infer<typeof adLibraryCoverageSchema>

/** Origin of competitor snapshot — assisted must never be tagged ads_archive_api. */
export const competitorAdSourceSchema = z.enum([
  'ads_archive_api',
  'assisted_import',
])
export type CompetitorAdSource = z.infer<typeof competitorAdSourceSchema>

export const competitorAdSnapshotSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  competitorName: z.string().trim().min(1).max(200),
  pageId: z.string().trim().max(64).optional(),
  source: competitorAdSourceSchema,
  coverage: adLibraryCoverageSchema,
  adArchiveId: z.string().trim().max(64).optional(),
  snapshotUrl: z.string().trim().url().max(2_048).optional(),
  bodies: z.array(z.string().trim().min(1).max(4_000)).max(10),
  platforms: z.array(z.string().trim().min(1).max(40)).max(10),
  deliveryStart: z.string().trim().max(40).optional(),
  deliveryStop: z.string().trim().max(40).nullable().optional(),
  euTotalReach: z.number().nonnegative().optional(),
  active: z.boolean(),
  importedAt: isoDateTimeSchema,
  notes: z.string().trim().max(1_000).optional(),
}).strict()
export type CompetitorAdSnapshot = z.infer<typeof competitorAdSnapshotSchema>

export const scaleSignalKindSchema = z.enum([
  'active_ad_count',
  'long_running',
  'creative_variants',
])
export type ScaleSignalKind = z.infer<typeof scaleSignalKindSchema>

/** Proxy-only confidence — never confirmed_spend; copy must not claim competitor ROAS. */
export const scaleSignalSchema = z.object({
  kind: scaleSignalKindSchema,
  label: z.string().trim().min(1).max(200),
  value: z.number(),
  confidence: z.enum(['proxy']),
  explanation: z.string().trim().min(1).max(500),
}).strict()
export type ScaleSignal = z.infer<typeof scaleSignalSchema>

/** Public @ benchmark via Business Discovery — followers/media only; never ads spend/ROAS. */
export const businessDiscoverySnapshotSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  connectionId: identifierSchema,
  username: z.string().trim().min(1).max(120),
  igUserId: z.string().trim().min(1).max(64).optional(),
  followersCount: z.number().int().nonnegative().optional(),
  mediaCount: z.number().int().nonnegative().optional(),
  recentMediaLikesAvg: z.number().nonnegative().optional(),
  recentMediaCommentsAvg: z.number().nonnegative().optional(),
  fetchedAt: isoDateTimeSchema,
  notes: z.string().trim().max(500).optional(),
}).strict()
export type BusinessDiscoverySnapshot = z.infer<typeof businessDiscoverySnapshotSchema>
