import { randomUUID } from 'node:crypto'
import {
  MAX_ASSET_DATA_URL_LENGTH,
  MAX_TOTAL_IMAGE_BYTES,
  apiErrorResponseSchema,
  assetCreateRequestSchema,
  assetDescribeRequestSchema,
  assetUpdateRequestSchema,
  brandProfileDraftSchema,
  brandResearchApproveRequestSchema,
  brandResearchPatchRequestSchema,
  brandResearchStreamEventSchema,
  brandCreateRequestSchema,
  brandUpdateRequestSchema,
  bulkCreativeRequestSchema,
  campaignCreateRequestSchema,
  creativeRequestSchema,
  imageGenerationRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  adminSetRoleRequestSchema,
  competitorAdSnapshotSchema,
  metaConnectedAssetsSchema,
  metaConnectScopeSchema,
  metaInsightSyncResultSchema,
  type BrandProfileDraft,
  type CampaignPlacementPreset,
  type CampaignResourceRole,
  type CompetitorAdSnapshot,
  type GenerationAspectRatio,
  type ImageGenerationRequest,
  type ImageGenerationResponse,
  type BrandResearchStreamEvent,
  type MetaConnection,
  type MetaInsightSyncResult,
} from '@forma/contracts'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { streamSSE } from 'hono/streaming'
import { z, type ZodType } from 'zod'
import { AdminRepository } from './admin-repository.js'
import {
  AssetValidationError,
  TursoBlobAssetStore,
  decodeAssetDataUrl,
  type AssetRecord,
  type AssetStore,
} from './asset-store.js'
import {
  AuthServiceError,
  SESSION_COOKIE,
  type AuthenticatedSession,
  type AuthService,
} from './auth.js'
import type { CampaignPlanningService } from './campaign-service.js'
import type {
  BrandResearchProgressEvent,
  BrandResearchRunResult,
  BrandResearchService,
} from './brand-research-service.js'
import {
  canValidateBrandProfile,
  collectBrandProfileValidationIssues,
  createBrandProfile,
} from './brand-profile/brand-profile-service.js'
import { diffBrandProfiles } from './brand-profile/brand-profile-diff.js'
import { BrandProfileRepository } from './brand-profile/brand-profile-repository.js'
import { assertCampaignVoiceAllowed } from './brand-profile/campaign-voice-gate.js'
import { ContentStudioRepository } from './content-studio/content-studio-repository.js'
import { registerContentStudioRoutes } from './content-studio/register-routes.js'
import { registerMarketingSkillsRoutes } from './marketing-skills/register-routes.js'
import { MarketingSkillsRepository } from './marketing-skills/repository.js'
import {
  createMarketingSkillRunner,
  type MarketingSkillRunner,
} from './marketing-skills/runner.js'
import type { AdsLibraryClient } from './meta/ads-library-client.js'
import { registerAdsLibraryRoutes } from './meta/register-ads-library-routes.js'
import { IgAuditRepository } from './ig-audit/ig-audit-repository.js'
import { registerIgAuditRoutes } from './ig-audit/register-routes.js'
import type { GraphIgProfileClient } from './ig-audit/graph-ig-profile-client.js'
import { enrichBrandFromMeta } from './meta/enrich-brand-from-meta.js'
import {
  createGraphPageClient,
  type GraphPageClient,
} from './meta/graph-page-client.js'
import { loadOwnedMetaPresence } from './meta/owned-meta-presence.js'
import type OpenAI from 'openai'
import { registerCampaignLifecycleRoutes } from './campaign-lifecycle-routes.js'
import {
  CreativeServiceError,
  MAX_BULK_CREATIVE_CALLS,
  composeCreative,
  createCampaignCreativeService,
  safeAreaInstruction,
  selectBrandLogo,
  suggestedPlacementsForChannel,
} from './creative-service.js'
import type { Database } from './database.js'
import {
  DomainRepository,
  type BrandRecord,
  type BrandWrite,
  type CampaignBundle,
  type CampaignPlanData,
  type CampaignPostRecord,
} from './domain-repository.js'
import { describeError } from './errors.js'
import type { ImageGenerationService } from './image-service.js'
import {
  dataUrlFromStoredAsset,
  type LogoDescribeService,
} from './logo-describe-service.js'
import { buildMetaAuthorizeUrl } from './meta/authorize-url.js'
import {
  completeConnection,
  createPendingConnection,
  disconnectConnection,
} from './meta/connection-service.js'
import {
  discoverMetaConnectedAssets,
  hasDiscoverableAssets,
} from './meta/graph-asset-discovery.js'
import {
  exchangeForLongLivedUserToken,
  exchangeMetaAuthorizationCode,
} from './meta/oauth-token-exchange.js'
import { importAssistedCompetitorAd } from './meta/assisted-import.js'
import { CompetitorAdsRepository } from './meta/competitor-ads-repository.js'
import { MetaConnectRepository } from './meta/meta-connect-repository.js'
import { MetaInsightsRepository } from './meta/meta-insights-repository.js'
import { BusinessDiscoveryRepository } from './meta/business-discovery-repository.js'
import {
  fetchBusinessDiscoverySnapshot,
  type BusinessDiscoveryClient,
} from './meta/business-discovery-client.js'
import {
  syncOwnedInsights,
  type InsightsClient,
} from './meta/insights-sync.js'
import {
  syncOwnedIgInsights,
  type IgInsightsClient,
} from './meta/ig-insights-client.js'
import { MetaOAuthSessionStore } from './meta/oauth-session-store.js'
import { consumeOAuthState, createOAuthState } from './meta/oauth-state.js'
import { META_CONNECT_DEFAULT_SCOPES, assertReadOnlyScopes } from './meta/scopes.js'

type Variables = {
  requestId: string
  authSession?: AuthenticatedSession
}

type AppContext = Context<{ Variables: Variables }>

export type CreateAppOptions = {
  imageService?: ImageGenerationService
  campaignService?: CampaignPlanningService
  brandResearchService?: BrandResearchService
  logoDescribeService?: LogoDescribeService
  database?: Database
  authService?: AuthService
  assetStore?: AssetStore
  repository?: DomainRepository
  brandProfileRepository?: BrandProfileRepository
  metaConnectRepository?: MetaConnectRepository
  /** AES key material for meta_tokens at rest (defaults to AUTH_SECRET / META_TOKEN_ENCRYPTION_KEY). */
  metaTokenEncryptionKey?: string
  metaInsightsRepository?: MetaInsightsRepository
  competitorAdsRepository?: CompetitorAdsRepository
  businessDiscoveryRepository?: BusinessDiscoveryRepository
  contentStudioRepository?: ContentStudioRepository
  marketingSkillsRepository?: MarketingSkillsRepository
  marketingSkillRunner?: MarketingSkillRunner
  /** Injectable Ad Library client — FakeAdsLibraryClient in tests; never scrape. */
  adsLibraryClient?: AdsLibraryClient
  igAuditRepository?: IgAuditRepository
  /** Injectable Insights client — use FakeInsightsClient in tests; never hit real Meta network. */
  insightsClient?: InsightsClient
  /** Injectable Instagram organic Insights client. */
  igInsightsClient?: IgInsightsClient
  /** Injectable Business Discovery client (public @ benchmark). */
  businessDiscoveryClient?: BusinessDiscoveryClient
  /** Injectable owned IG profile client for Graph-seeded audits. */
  igProfileClient?: GraphIgProfileClient
  /** Injectable Facebook Page client for brand enrichment. */
  pageClient?: GraphPageClient
  /** Optional OpenAI for Meta enrichment (voice + IG audit). */
  openAIClient?: OpenAI
  openAIMetaEnrichModel?: string
  openAIMarketingSkillsModel?: string
  metaOAuthSessionStore?: MetaOAuthSessionStore
  allowedOrigins?: string[] | '*'
  production?: boolean
  generationRateLimit?: false | {
    maxRequests: number
    windowMs: number
  }
}

const brandProfileUpsertBodySchema = brandProfileDraftSchema.omit({ brandId: true })

const metaOAuthStartRequestSchema = z.object({
  scopes: z.array(metaConnectScopeSchema).min(1).max(12).optional(),
  redirectUri: z.string().trim().url().max(2_048).optional(),
}).strict()

const metaOAuthCompleteRequestSchema = z.object({
  state: z.string().trim().min(16).max(128),
  /** Authorization code from Meta OAuth redirect (preferred). */
  code: z.string().trim().min(1).max(4_096).optional(),
  /** Sandbox/dev fallback: paste a user access token. */
  accessToken: z.string().trim().min(8).max(4_096).optional(),
  /** Required when exchanging `code`. */
  redirectUri: z.string().trim().url().max(2_048).optional(),
  /** Optional — when omitted/empty, server discovers Page/IG/Ad Accounts via Graph. */
  assets: metaConnectedAssetsSchema.optional(),
  scopes: z.array(metaConnectScopeSchema).min(1).max(12).optional(),
}).strict().superRefine((value, context) => {
  const hasCode = Boolean(value.code?.trim())
  const hasToken = Boolean(value.accessToken?.trim())
  if (hasCode === hasToken) {
    context.addIssue({
      code: 'custom',
      message: 'Informe exatamente um de: code (OAuth) ou accessToken (sandbox).',
      path: hasCode ? ['accessToken'] : ['code'],
    })
  }
  if (hasCode && !value.redirectUri?.trim()) {
    context.addIssue({
      code: 'custom',
      message: 'redirectUri é obrigatório ao concluir OAuth com code.',
      path: ['redirectUri'],
    })
  }
})

const metaInsightDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const metaInsightsSyncRequestSchema = z.object({
  dateStart: metaInsightDateSchema,
  dateStop: metaInsightDateSchema,
  level: z.enum(['account', 'campaign', 'adset', 'ad']).optional(),
}).strict().refine(
  (value) => value.dateStart <= value.dateStop,
  { message: 'dateStart deve ser anterior ou igual a dateStop.', path: ['dateStart'] },
)

const businessDiscoveryRequestSchema = z.object({
  username: z.string().trim().min(1).max(120),
}).strict()

const competitorAdImportRequestSchema = z.object({
  competitorName: z.string().trim().min(1).max(200),
  country: z.string().trim().min(2).max(8).optional(),
  url: z.string().trim().min(1).max(2_048).optional(),
  bodies: z.array(z.string().trim().min(1).max(4_000)).max(10).optional(),
  platforms: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  pageId: z.string().trim().max(64).optional(),
  adArchiveId: z.string().trim().max(64).optional(),
  deliveryStart: z.string().trim().max(40).optional(),
  deliveryStop: z.string().trim().max(40).nullable().optional(),
  active: z.boolean().optional(),
  notes: z.string().trim().max(1_000).optional(),
  snapshotUrl: z.string().trim().url().max(2_048).optional(),
}).strict().refine(
  (value) => Boolean(value.url) || Boolean(value.adArchiveId) || (value.bodies?.length ?? 0) > 0,
  {
    message: 'Informe uma URL da Ad Library ou campos mínimos (adArchiveId / bodies).',
    path: ['url'],
  },
)

function serializeCompetitorAd(snapshot: CompetitorAdSnapshot) {
  return competitorAdSnapshotSchema.parse(snapshot)
}

function serializeMetaInsightSyncResult(result: MetaInsightSyncResult) {
  return metaInsightSyncResultSchema.parse(result)
}

function serializeMetaConnection(connection: MetaConnection) {
  return {
    id: connection.id,
    brandId: connection.brandId,
    userId: connection.userId,
    status: connection.status,
    scopes: connection.scopes,
    assets: connection.assets,
    connectedAt: connection.connectedAt,
    updatedAt: connection.updatedAt,
    lastError: connection.lastError,
  }
}

type ApiStatus = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 426 | 429 | 500 | 502 | 503 | 504

class ApiRouteError extends Error {
  readonly status: ApiStatus
  readonly code: string
  readonly retryable: boolean
  readonly details?: Array<{ path: string; message: string }>

  constructor(
    status: ApiStatus,
    code: string,
    message: string,
    options: {
      retryable?: boolean
      details?: Array<{ path: string; message: string }>
    } = {},
  ) {
    super(message)
    this.name = 'ApiRouteError'
    this.status = status
    this.code = code
    this.retryable = options.retryable ?? false
    this.details = options.details
  }
}

const COMPETITOR_PERFORMANCE_CLAIM =
  /\b(roas|gasto\s+exato|gasto\s+exacto|escala\s+confirmada|confirmed[_\s-]?spend)\b/i

function assertNoCompetitorPerformanceClaims(input: {
  competitorName: string
  bodies?: string[]
  notes?: string
}) {
  const blob = [
    input.competitorName,
    input.notes ?? '',
    ...(input.bodies ?? []),
  ].join(' ')
  if (COMPETITOR_PERFORMANCE_CLAIM.test(blob)) {
    throw new ApiRouteError(
      422,
      'COMPETITOR_PERFORMANCE_CLAIM_FORBIDDEN',
      'Importação rejeitada: não invente ROAS ou gasto exato de concorrente. Use transparência pública ou importação assistida sem métricas de performance.',
    )
  }
}

function mapMetaDomainError(error: unknown): ApiRouteError | null {
  if (!(error instanceof Error)) return null
  const message = error.message
  if (/proibidos|não suportados|Informe ao menos um escopo/i.test(message)) {
    return new ApiRouteError(400, 'META_SCOPES_INVALID', message)
  }
  if (/OAuth state/i.test(message)) {
    return new ApiRouteError(400, 'META_OAUTH_STATE_INVALID', message)
  }
  if (/META_APP_ID|META_APP_SECRET|trocar o código OAuth|Código OAuth Meta ausente|redirectUri é obrigatório/i.test(message)) {
    return new ApiRouteError(400, 'META_OAUTH_EXCHANGE_FAILED', message)
  }
  if (/Meta OAuth exchange/i.test(message)) {
    return new ApiRouteError(502, 'META_OAUTH_EXCHANGE_FAILED', message)
  }
  if (/access_token inválido|Selecione ao menos|Não é possível completar|Não é possível desconectar/i.test(message)) {
    return new ApiRouteError(400, 'META_CONNECTION_INVALID', message)
  }
  return null
}

function createRequestId(candidate?: string) {
  return candidate && /^[a-zA-Z0-9._:-]{1,128}$/.test(candidate)
    ? candidate
    : crypto.randomUUID()
}

function errorBody(
  requestId: string,
  error: {
    code: string
    message: string
    retryable: boolean
    details?: Array<{ path: string; message: string }>
  },
) {
  return apiErrorResponseSchema.parse({
    error: {
      ...error,
      requestId,
    },
  })
}

function requestIdFrom(c: AppContext) {
  return c.get('requestId') || crypto.randomUUID()
}

async function parseJson<T>(c: AppContext, schema: ZodType<T>): Promise<T> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw new ApiRouteError(400, 'INVALID_JSON', 'Envie um corpo JSON válido.')
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    throw new ApiRouteError(400, 'VALIDATION_ERROR', 'Revise os dados enviados.', {
      details: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    })
  }
  return parsed.data
}

function currentSession(c: AppContext) {
  const session = c.get('authSession')
  if (!session) throw new ApiRouteError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.')
  return session
}

function requireAdmin(c: AppContext) {
  const session = currentSession(c)
  if (session.user.role !== 'admin') {
    throw new ApiRouteError(403, 'FORBIDDEN', 'Acesso restrito a administradores.')
  }
  return session
}

function serializeBrand(brand: BrandRecord) {
  return {
    id: brand.id,
    name: brand.name,
    website: brand.website,
    description: brand.description,
    socialLinks: brand.socialLinks,
    industry: brand.industry,
    audience: brand.audience,
    offer: brand.offer,
    voice: brand.voice,
    differentiators: brand.differentiators,
    proofPoints: brand.proofPoints,
    visualStyle: brand.visualStyle,
    guardrails: brand.guardrails,
    preferredTerms: brand.preferredTerms,
    forbiddenTerms: brand.forbiddenTerms,
    country: brand.country,
    language: brand.language,
    timezone: brand.timezone,
    channels: brand.channels,
    defaultCta: brand.defaultCta,
    palette: brand.palette,
    research: brand.research,
    createdAt: brand.createdAt,
    updatedAt: brand.updatedAt,
  }
}

function completeBrand(input: Record<string, unknown>, current?: BrandRecord): BrandWrite {
  const stringValue = (key: keyof BrandWrite, fallback: string) => {
    const value = input[key]
    return typeof value === 'string' ? value.trim() : fallback
  }
  const arrayValue = (
    key: 'socialLinks' | 'preferredTerms' | 'forbiddenTerms' | 'channels' | 'palette',
    fallback: string[],
  ) => {
    const value = input[key]
    return Array.isArray(value) ? value.map(String) : fallback
  }
  return {
    name: stringValue('name', current?.name ?? ''),
    website: stringValue('website', current?.website ?? ''),
    description: stringValue('description', current?.description ?? ''),
    socialLinks: arrayValue('socialLinks', current?.socialLinks ?? []),
    industry: stringValue('industry', current?.industry ?? ''),
    audience: stringValue('audience', current?.audience ?? ''),
    offer: stringValue('offer', current?.offer ?? ''),
    voice: stringValue('voice', current?.voice ?? ''),
    differentiators: stringValue('differentiators', current?.differentiators ?? ''),
    proofPoints: stringValue('proofPoints', current?.proofPoints ?? ''),
    visualStyle: stringValue('visualStyle', current?.visualStyle ?? ''),
    guardrails: stringValue('guardrails', current?.guardrails ?? ''),
    preferredTerms: arrayValue('preferredTerms', current?.preferredTerms ?? []),
    forbiddenTerms: arrayValue('forbiddenTerms', current?.forbiddenTerms ?? []),
    country: stringValue('country', current?.country ?? 'BR') || current?.country || 'BR',
    language: stringValue('language', current?.language ?? 'pt-BR') || current?.language || 'pt-BR',
    timezone: stringValue('timezone', current?.timezone ?? 'America/Sao_Paulo') || current?.timezone || 'America/Sao_Paulo',
    channels: arrayValue('channels', current?.channels ?? []),
    defaultCta: stringValue('defaultCta', current?.defaultCta ?? ''),
    palette: arrayValue('palette', current?.palette ?? []),
  }
}

function serializeAsset(asset: AssetRecord) {
  const contentUrl = `/api/assets/${asset.id}/content`
  return {
    id: asset.id,
    brandId: asset.brandId,
    name: asset.name,
    kind: asset.kind,
    mimeType: asset.mimeType,
    sizeBytes: asset.byteSize,
    byteSize: asset.byteSize,
    notes: asset.notes,
    width: asset.width ?? undefined,
    height: asset.height ?? undefined,
    contentUrl,
    url: contentUrl,
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
  }
}

function resourceRoleForAsset(asset: AssetRecord): CampaignResourceRole {
  if (asset.kind === 'product') return 'product'
  if (asset.kind === 'logo' || asset.kind === 'logo-variation') return 'logo'
  if (asset.kind === 'generated' || asset.kind === 'campaign-creative') return 'creative'
  return 'reference'
}

function serializePost(
  post: CampaignPostRecord,
  creative: AssetRecord | undefined,
  assetMap: Map<string, AssetRecord>,
) {
  const creativeUrl = creative ? `/api/assets/${creative.id}/content` : undefined
  const creativeVariants = post.creativeVariants.flatMap((variant) => {
    const asset = assetMap.get(variant.assetId)
    if (!asset) return []
    return [{
      id: variant.id,
      placement: variant.placement,
      aspectRatio: variant.aspectRatio,
      assetId: variant.assetId,
      url: `/api/assets/${variant.assetId}/content`,
      width: asset.width ?? undefined,
      height: asset.height ?? undefined,
      includeLogo: variant.includeLogo,
      createdAt: variant.createdAt,
      updatedAt: variant.updatedAt,
    }]
  })
  return {
    id: post.id,
    title: post.title,
    channel: post.channel,
    publishAt: post.publishAt,
    scheduledAt: post.publishAt,
    format: post.format,
    pillar: post.pillar,
    objective: post.objective,
    hook: post.hook,
    headline: post.hook,
    caption: post.caption,
    copy: post.caption,
    cta: post.cta,
    hashtags: post.hashtags,
    creativeBrief: post.creativeBrief,
    assetIds: post.assetIds,
    altText: post.altText,
    utm: post.utm,
    status: creative || creativeVariants.length > 0 ? 'ready' : 'draft',
    creativeAssetId: creative?.id,
    creativeUrl,
    contentPieceId: post.contentPieceId ?? undefined,
    creativeVariants,
    suggestedPlacements: suggestedPlacementsForChannel(post.channel),
  }
}

async function serializeCampaign(
  bundle: CampaignBundle,
  assetStore: AssetStore,
  brand?: BrandRecord | null,
) {
  const allAssetIds = [...new Set([
    ...bundle.assetIds,
    ...bundle.posts.flatMap((post) => post.creativeAssetId ? [post.creativeAssetId] : []),
    ...bundle.posts.flatMap((post) => post.creativeVariants.map((variant) => variant.assetId)),
  ])]
  const assetChunks = Array.from(
    { length: Math.ceil(allAssetIds.length / 100) },
    (_, index) => allAssetIds.slice(index * 100, (index + 1) * 100),
  )
  const assets = (await Promise.all(assetChunks.map(
    (ids) => assetStore.getMany(bundle.campaign.userId, ids),
  ))).flat() as AssetRecord[]
  const assetMap = new Map(assets.map((asset) => [asset.id, asset]))
  const campaignAssets = bundle.assetIds
    .map((id) => assetMap.get(id))
    .filter((asset): asset is AssetRecord => Boolean(asset))
  const posts = bundle.posts.map((post) => serializePost(
    post,
    post.creativeAssetId ? assetMap.get(post.creativeAssetId) : undefined,
    assetMap,
  ))
  const campaign = bundle.campaign
  const plan = campaign.summary
    ? {
        summary: campaign.summary,
        strategy: campaign.conversionStrategy,
        rationale: campaign.cadenceRationale,
        bigIdea: campaign.bigIdea,
        audienceInsight: campaign.audienceInsight,
        conversionStrategy: campaign.conversionStrategy,
        cadenceRationale: campaign.cadenceRationale,
        creativeDirection: campaign.creativeDirection,
        contentPillars: campaign.contentPillars,
        pillars: campaign.contentPillars,
        cadence: {
          frequency: campaign.frequency,
          postsPerWeek: campaign.postsPerWeek,
          timezone: campaign.timezone,
          bestTimes: [],
          rationale: campaign.cadenceRationale,
        },
        kpis: campaign.kpis,
        conversionRecommendations: [campaign.conversionStrategy],
        posts,
        schedule: posts,
        generatedAt: campaign.updatedAt,
      }
    : null

  return {
    id: campaign.id,
    brandId: campaign.brandId,
    brand: brand ? serializeBrand(brand) : undefined,
    name: campaign.title,
    title: campaign.title,
    theme: campaign.theme,
    objective: campaign.objective,
    offer: campaign.offer,
    channels: campaign.channels,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    timezone: campaign.timezone,
    postsPerWeek: campaign.postsPerWeek,
    frequency: campaign.frequency,
    notes: campaign.notes,
    strategyBrief: campaign.strategyBrief ?? undefined,
    status: campaign.status,
    lifecycle: campaign.lifecycle,
    engine: campaign.engine,
    assetIds: bundle.assetIds,
    resources: bundle.resources.map((resource) => ({
      assetId: resource.assetId,
      role: resource.role,
      notes: resource.notes || undefined,
    })),
    assets: campaignAssets.map(serializeAsset),
    posts,
    plan,
    summary: campaign.summary,
    bigIdea: campaign.bigIdea,
    audienceInsight: campaign.audienceInsight,
    conversionStrategy: campaign.conversionStrategy,
    cadenceRationale: campaign.cadenceRationale,
    creativeDirection: campaign.creativeDirection,
    contentPillars: campaign.contentPillars,
    kpis: campaign.kpis,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
  }
}

function parsePostsPerWeek(postsPerWeek?: number, frequency?: string) {
  if (postsPerWeek) return postsPerWeek
  const normalized = frequency?.trim().toLowerCase() ?? ''
  const numeric = /\d+/.exec(normalized)?.[0]
  if (numeric) return Math.min(35, Math.max(1, Number(numeric)))
  if (/diari|todos os dias/.test(normalized)) return 7
  if (/quinzenal/.test(normalized)) return 1
  if (/semanal/.test(normalized)) return 1
  return 3
}

function studioCompositionPreset(request: ImageGenerationRequest): CampaignPlacementPreset {
  const [width = 1024, height = 1024] = request.size.split('x').map(Number)
  const ratios: Array<{ value: GenerationAspectRatio; numeric: number }> = [
    { value: '1:1', numeric: 1 },
    { value: '16:9', numeric: 16 / 9 },
    { value: '9:16', numeric: 9 / 16 },
    { value: '4:5', numeric: 4 / 5 },
    { value: '2:3', numeric: 2 / 3 },
    { value: '4:3', numeric: 4 / 3 },
    { value: '3:4', numeric: 3 / 4 },
  ]
  const actualRatio = width / height
  const aspectRatio = request.output.aspectRatio ?? ratios.reduce((closest, candidate) => (
    Math.abs(candidate.numeric - actualRatio) < Math.abs(closest.numeric - actualRatio)
      ? candidate
      : closest
  )).value
  return {
    placement: 'custom',
    label: 'Canvas do Studio',
    channel: 'Studio',
    aspectRatio,
    width,
    height,
  }
}

function outputFormatLabel(format: ImageGenerationRequest['output']['format']) {
  return format.toUpperCase() as ImageGenerationResponse['format']
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono<{ Variables: Variables }>()
  const allowedOrigins = options.allowedOrigins ?? '*'
  const repository = options.repository ?? (options.database ? new DomainRepository(options.database) : undefined)
  const brandProfileRepository = options.brandProfileRepository
    ?? (options.database ? new BrandProfileRepository(options.database) : undefined)
  const assetStore = options.assetStore ?? (options.database ? new TursoBlobAssetStore(options.database) : undefined)
  const metaConnectRepository = options.metaConnectRepository
    ?? (options.database
      ? new MetaConnectRepository(options.database, {
          encryptionKey: options.metaTokenEncryptionKey
            ?? process.env.META_TOKEN_ENCRYPTION_KEY
            ?? process.env.AUTH_SECRET
            ?? null,
        })
      : undefined)
  const metaInsightsRepository = options.metaInsightsRepository
    ?? (options.database ? new MetaInsightsRepository(options.database) : undefined)
  const competitorAdsRepository = options.competitorAdsRepository
    ?? (options.database ? new CompetitorAdsRepository(options.database) : undefined)
  const businessDiscoveryRepository = options.businessDiscoveryRepository
    ?? (options.database ? new BusinessDiscoveryRepository(options.database) : undefined)
  const contentStudioRepository = options.contentStudioRepository
    ?? (options.database ? new ContentStudioRepository(options.database) : undefined)
  const marketingSkillsRepository = options.marketingSkillsRepository
    ?? (options.database ? new MarketingSkillsRepository(options.database) : undefined)
  const adsLibraryClient = options.adsLibraryClient
  const igAuditRepository = options.igAuditRepository
    ?? (options.database ? new IgAuditRepository(options.database) : undefined)
  const insightsClient = options.insightsClient
  const igInsightsClient = options.igInsightsClient
  const businessDiscoveryClient = options.businessDiscoveryClient
  const igProfileClient = options.igProfileClient
  const pageClient = options.pageClient ?? createGraphPageClient()
  const openAIClient = options.openAIClient
  const marketingSkillRunner = options.marketingSkillRunner
    ?? createMarketingSkillRunner({
      client: openAIClient,
      model: options.openAIMarketingSkillsModel
        ?? options.openAIMetaEnrichModel
        ?? process.env.OPENAI_MARKETING_SKILLS_MODEL?.trim()
        ?? process.env.OPENAI_BRAND_RESEARCH_MODEL?.trim()
        ?? 'gpt-5.5',
    })
  const openAIMetaEnrichModel = options.openAIMetaEnrichModel
  const metaOAuthSessionStore = options.metaOAuthSessionStore ?? new MetaOAuthSessionStore()

  const runMetaBrandEnrichment = async (userId: string, brandId: string) => {
    if (!repository || !metaConnectRepository || !igProfileClient) {
      throw new ApiRouteError(
        503,
        'META_ENRICH_NOT_CONFIGURED',
        'Enriquecimento Meta não está configurado.',
      )
    }
    try {
      return await enrichBrandFromMeta(userId, brandId, {
        repository,
        metaConnectRepository,
        igProfileClient,
        pageClient,
        brandProfileRepository,
        igAuditRepository,
        openAI: openAIClient,
        openAIModel: openAIMetaEnrichModel,
      })
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: string }).code)
        : ''
      if (code === 'META_CONNECTION_NOT_READY') {
        throw new ApiRouteError(403, code, error instanceof Error ? error.message : 'Meta não conectada.')
      }
      if (code === 'META_TOKEN_MISSING' || code === 'FORBIDDEN') {
        throw new ApiRouteError(403, code, error instanceof Error ? error.message : 'Sem permissão Meta.')
      }
      if (code === 'META_ASSETS_EMPTY') {
        throw new ApiRouteError(400, code, error instanceof Error ? error.message : 'Assets Meta vazios.')
      }
      throw new ApiRouteError(
        502,
        'META_ENRICH_FAILED',
        error instanceof Error ? error.message : 'Falha ao enriquecer marca pela Meta.',
      )
    }
  }

  const loadOwnedMetaForResearch = async (userId: string, brandId: string) => {
    if (!metaConnectRepository || !igProfileClient) return null
    try {
      return await loadOwnedMetaPresence(userId, brandId, {
        metaConnectRepository,
        igProfileClient,
        pageClient,
      })
    } catch {
      return null
    }
  }
  const creativeService = options.imageService && repository && assetStore
    ? createCampaignCreativeService({
        imageService: options.imageService,
        repository,
        assetStore,
        getAestheticGuide: marketingSkillsRepository
          ? (brandId) => marketingSkillsRepository.getAestheticGuide(brandId)
          : undefined,
      })
    : undefined
  const authEnabled = Boolean(options.authService)
  const generationRateLimit = options.generationRateLimit === false
    ? undefined
    : options.generationRateLimit ?? { maxRequests: 30, windowMs: 60_000 }
  const generationUsage = new Map<string, { count: number; resetAt: number }>()
  const enforceGenerationRateLimit = (c: AppContext) => {
    const session = c.get('authSession')
    if (!session || !generationRateLimit) return
    const now = Date.now()
    const current = generationUsage.get(session.user.id)
    const usage = !current || current.resetAt <= now
      ? { count: 0, resetAt: now + generationRateLimit.windowMs }
      : current
    c.header('x-ratelimit-limit', String(generationRateLimit.maxRequests))
    c.header('x-ratelimit-reset', String(Math.ceil(usage.resetAt / 1_000)))
    if (usage.count >= generationRateLimit.maxRequests) {
      c.header('retry-after', String(Math.max(1, Math.ceil((usage.resetAt - now) / 1_000))))
      throw new ApiRouteError(
        429,
        'GENERATION_RATE_LIMITED',
        'Muitas gerações em pouco tempo. Aguarde um instante e tente novamente.',
        { retryable: true },
      )
    }
    usage.count += 1
    generationUsage.set(session.user.id, usage)
    c.header('x-ratelimit-remaining', String(generationRateLimit.maxRequests - usage.count))
  }
  const creativeLocks = new Set<string>()
  const acquireCreativeLocks = (keys: string[]) => {
    if (keys.some((key) => creativeLocks.has(key))) return null
    keys.forEach((key) => creativeLocks.add(key))
    return () => keys.forEach((key) => creativeLocks.delete(key))
  }
  const researchLocks = new Set<string>()

  const persistResearchResult = async (
    userId: string,
    brandId: string,
    result: BrandResearchRunResult,
  ) => {
    if (!repository) return null
    if (result.status === 'ready') {
      return repository.completeBrandResearch(
        userId,
        brandId,
        result.providerResponseId,
        result.report,
        new Date().toISOString(),
      )
    }
    if (result.status === 'failed') {
      return repository.failBrandResearch(
        userId,
        brandId,
        result.error,
        result.providerResponseId,
      )
    }
    return repository.getBrand(userId, brandId)
  }

  const pollBrandResearch = async (userId: string, brand: BrandRecord) => {
    if (!repository || brand.research.status !== 'running' || researchLocks.has(brand.id)) {
      return brand
    }
    const providerResponseId = await repository.getBrandResearchProviderResponse(userId, brand.id)
    if (!providerResponseId) {
      const startedAt = brand.research.startedAt ? Date.parse(brand.research.startedAt) : Number.NaN
      if (Number.isFinite(startedAt) && Date.now() - startedAt < 5 * 60_000) return brand
      return await repository.failBrandResearch(
        userId,
        brand.id,
        'A pesquisa anterior foi interrompida antes de iniciar. Faça uma nova rodada.',
      ) ?? brand
    }
    if (!options.brandResearchService) return brand

    researchLocks.add(brand.id)
    try {
      const result = await options.brandResearchService.poll(providerResponseId, { userId, brand })
      return await persistResearchResult(userId, brand.id, result) ?? brand
    } catch (error) {
      const descriptor = describeError(error)
      console.error('brand-research polling failed', {
        brandId: brand.id,
        providerRequestId: descriptor.providerRequestId,
        code: descriptor.code,
        status: descriptor.status,
      })
      if (!descriptor.retryable) {
        return await repository.failBrandResearch(
          userId,
          brand.id,
          'A pesquisa anterior não está mais disponível. Faça uma nova rodada.',
          providerResponseId,
        ) ?? brand
      }
      return brand
    } finally {
      researchLocks.delete(brand.id)
    }
  }

  app.use('*', secureHeaders())
  app.use('*', async (c, next) => {
    const requestId = createRequestId(c.req.header('x-request-id'))
    c.set('requestId', requestId)
    c.header('x-request-id', requestId)
    c.header('cache-control', 'no-store')
    await next()
  })

  const corsMiddleware = cors({
    origin: allowedOrigins === '*'
      ? authEnabled
        ? (origin) => origin || '*'
        : '*'
      : (origin) => allowedOrigins.includes(origin) ? origin : '',
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'X-Request-ID',
      'X-Forma-CSRF',
      'Idempotency-Key',
    ],
    exposeHeaders: ['X-Request-ID'],
    credentials: authEnabled,
    maxAge: 600,
  })
  app.use('/api/*', corsMiddleware)

  app.use('/api/*', async (c, next) => {
    if (!options.authService) return next()
    const path = new URL(c.req.url).pathname
    const publicAuth = c.req.method === 'POST' &&
      (path === '/api/auth/register' || path === '/api/auth/login')
    if (publicAuth) return next()

    const session = await options.authService.authenticate(getCookie(c, SESSION_COOKIE))
    if (!session) {
      return c.json(errorBody(requestIdFrom(c), {
        code: 'UNAUTHENTICATED',
        message: 'Entre na sua conta para continuar.',
        retryable: false,
      }), 401)
    }
    c.set('authSession', session)

    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(c.req.method) && c.req.header('x-forma-csrf') !== '1') {
      return c.json(errorBody(requestIdFrom(c), {
        code: 'CSRF_HEADER_REQUIRED',
        message: 'Recarregue a página e tente novamente.',
        retryable: false,
      }), 403)
    }
    return next()
  })

  app.get('/health', (c) => c.json({
    ok: true,
    service: 'forma-image-api',
    model: 'gpt-image-2',
    openaiConfigured: Boolean(options.imageService),
  }))

  app.post('/api/auth/register', async (c) => {
    if (!options.authService) {
      throw new ApiRouteError(503, 'AUTH_NOT_CONFIGURED', 'A autenticação não está configurada.')
    }
    const input = await parseJson(c, registerRequestSchema)
    const result = await options.authService.register(input)
    setCookie(c, SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      secure: options.production ?? false,
      maxAge: Math.max(1, result.expiresAt - Math.floor(Date.now() / 1000)),
    })
    return c.json({ user: result.user }, 201)
  })

  app.post('/api/auth/login', async (c) => {
    if (!options.authService) {
      throw new ApiRouteError(503, 'AUTH_NOT_CONFIGURED', 'A autenticação não está configurada.')
    }
    const input = await parseJson(c, loginRequestSchema)
    const result = await options.authService.login(input)
    setCookie(c, SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      secure: options.production ?? false,
      maxAge: Math.max(1, result.expiresAt - Math.floor(Date.now() / 1000)),
    })
    return c.json({ user: result.user })
  })

  app.get('/api/auth/me', (c) => c.json({ user: currentSession(c).user }))

  app.post('/api/auth/logout', async (c) => {
    if (!options.authService) {
      throw new ApiRouteError(503, 'AUTH_NOT_CONFIGURED', 'A autenticação não está configurada.')
    }
    const session = currentSession(c)
    await options.authService.revoke(session.sessionId, session.user.id)
    deleteCookie(c, SESSION_COOKIE, {
      path: '/',
      secure: options.production ?? false,
      sameSite: 'Lax',
    })
    return c.json({ ok: true })
  })

  app.get('/api/admin/overview', async (c) => {
    if (!options.database) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    requireAdmin(c)
    const overview = await new AdminRepository(options.database).getOverview()
    return c.json({ overview })
  })

  app.get('/api/admin/users', async (c) => {
    if (!options.database) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    requireAdmin(c)
    const users = await new AdminRepository(options.database).listUsers()
    return c.json({ users })
  })

  app.patch('/api/admin/users/:userId', async (c) => {
    if (!options.authService) {
      throw new ApiRouteError(503, 'AUTH_NOT_CONFIGURED', 'A autenticação não está configurada.')
    }
    requireAdmin(c)
    const input = await parseJson(c, adminSetRoleRequestSchema)
    const user = await options.authService.setRole(c.req.param('userId'), input.role)
    return c.json({ user })
  })

  app.get('/api/brands', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const session = currentSession(c)
    const brands = await repository.listBrands(session.user.id)
    return c.json({ brands: brands.map(serializeBrand) })
  })

  app.post('/api/brands', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const input = await parseJson(c, brandCreateRequestSchema)
    const brand = await repository.createBrand(currentSession(c).user.id, completeBrand(input))
    return c.json({ brand: serializeBrand(brand) }, 201)
  })

  app.get('/api/brands/:id', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const brand = await repository.getBrand(currentSession(c).user.id, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    return c.json({ brand: serializeBrand(brand) })
  })

  app.patch('/api/brands/:id', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const userId = currentSession(c).user.id
    const current = await repository.getBrand(userId, c.req.param('id'))
    if (!current) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const input = await parseJson(c, brandUpdateRequestSchema)
    const brand = await repository.updateBrand(userId, current.id, completeBrand(input, current))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    return c.json({ brand: serializeBrand(brand) })
  })

  const upsertBrandProfile = async (c: AppContext) => {
    if (!repository || !brandProfileRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brandId = c.req.param('id')
    if (!brandId) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const brand = await repository.getBrand(userId, brandId)
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const body = await parseJson(c, brandProfileUpsertBodySchema)
    const draft: BrandProfileDraft = { ...body, brandId: brand.id }
    const existing = await brandProfileRepository.getByBrandId(userId, brand.id)
    const now = new Date().toISOString()
    const next = createBrandProfile(draft, {
      id: existing?.id ?? crypto.randomUUID(),
      now,
      previousVersion: existing?.version ?? null,
      previousEvidence: existing?.evidenceSamples,
      validate: false,
    })
    const stamped = existing
      ? { ...next, createdAt: existing.createdAt, updatedAt: now }
      : next
    const profile = await brandProfileRepository.save(userId, stamped)
    return c.json({ profile }, existing ? 200 : 201)
  }

  app.get('/api/brands/:id/profile', async (c) => {
    if (!repository || !brandProfileRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brandId = c.req.param('id')
    if (!brandId) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const brand = await repository.getBrand(userId, brandId)
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const profile = await brandProfileRepository.getByBrandId(userId, brand.id)
    return c.json({ profile })
  })

  app.get('/api/brands/:id/profile/versions', async (c) => {
    if (!repository || !brandProfileRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const versions = await brandProfileRepository.listVersions(userId, brand.id)
    return c.json({ versions })
  })

  app.get('/api/brands/:id/profile/versions/:version', async (c) => {
    if (!repository || !brandProfileRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const version = Number(c.req.param('version'))
    if (!Number.isInteger(version) || version < 1) {
      throw new ApiRouteError(400, 'INVALID_VERSION', 'Versão inválida.')
    }
    const profile = await brandProfileRepository.getVersion(userId, brand.id, version)
    if (!profile) {
      throw new ApiRouteError(404, 'BRAND_PROFILE_VERSION_NOT_FOUND', 'Versão do perfil não encontrada.')
    }
    return c.json({ profile })
  })

  app.get('/api/brands/:id/profile/diff', async (c) => {
    if (!repository || !brandProfileRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const fromRaw = Number(c.req.query('from'))
    const toRaw = Number(c.req.query('to'))
    if (!Number.isInteger(fromRaw) || fromRaw < 1 || !Number.isInteger(toRaw) || toRaw < 1) {
      throw new ApiRouteError(
        400,
        'INVALID_VERSION_RANGE',
        'Informe from e to como versões inteiras >= 1.',
      )
    }
    const fromProfile = await brandProfileRepository.getVersion(userId, brand.id, fromRaw)
    const toProfile = await brandProfileRepository.getVersion(userId, brand.id, toRaw)
    if (!fromProfile || !toProfile) {
      throw new ApiRouteError(404, 'BRAND_PROFILE_VERSION_NOT_FOUND', 'Uma das versões do perfil não foi encontrada.')
    }
    return c.json({ diff: diffBrandProfiles(fromProfile, toProfile) })
  })

  app.put('/api/brands/:id/profile', upsertBrandProfile)
  app.patch('/api/brands/:id/profile', upsertBrandProfile)

  app.post('/api/brands/:id/profile/validate', async (c) => {
    if (!repository || !brandProfileRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brandId = c.req.param('id')
    if (!brandId) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const brand = await repository.getBrand(userId, brandId)
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const existing = await brandProfileRepository.getByBrandId(userId, brand.id)
    if (!existing) {
      throw new ApiRouteError(404, 'BRAND_PROFILE_NOT_FOUND', 'Perfil de marca não encontrado.')
    }
    if (!canValidateBrandProfile(existing)) {
      const issues = collectBrandProfileValidationIssues(existing)
      throw new ApiRouteError(
        403,
        'BRAND_PROFILE_INCOMPLETE',
        'Perfil incompleto para validação.',
        {
          details: issues.map((issue) => ({
            path: issue.code,
            message: issue.message,
          })),
        },
      )
    }

    const now = new Date().toISOString()
    const draft: BrandProfileDraft = {
      brandId: existing.brandId,
      synthesis: existing.synthesis,
      business: existing.business,
      positioning: existing.positioning,
      voice: existing.voice,
      preferredTerms: existing.preferredTerms,
      forbiddenTerms: existing.forbiddenTerms,
      repertoireNotes: existing.repertoireNotes,
      exposureLimits: existing.exposureLimits,
      evidenceSamples: existing.evidenceSamples,
      soundsLike: existing.soundsLike,
      doesNotSoundLike: existing.doesNotSoundLike,
    }
    const next = createBrandProfile(draft, {
      id: existing.id,
      now,
      previousVersion: existing.version,
      previousEvidence: existing.evidenceSamples,
      validate: true,
    })
    const profile = await brandProfileRepository.save(userId, {
      ...next,
      createdAt: existing.createdAt,
      updatedAt: now,
    })
    return c.json({ profile })
  })

  app.get('/api/brands/:id/research', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const current = await pollBrandResearch(userId, brand)
    return c.json({ research: current.research })
  })

  app.get('/api/brands/:id/research/stream', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    if (!options.brandResearchService?.stream) {
      throw new ApiRouteError(
        503,
        'BRAND_RESEARCH_STREAM_NOT_CONFIGURED',
        'A pesquisa ao vivo não está configurada.',
      )
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    if (brand.research.status === 'running' || researchLocks.has(brand.id)) {
      throw new ApiRouteError(
        409,
        'BRAND_RESEARCH_IN_PROGRESS',
        'Já existe uma pesquisa em andamento para esta marca.',
        { retryable: true },
      )
    }

    enforceGenerationRateLimit(c)
    const requestId = requestIdFrom(c)
    c.header('X-Accel-Buffering', 'no')
    c.header('Cache-Control', 'no-cache, no-transform')

    return streamSSE(c, async (stream) => {
      const runId = crypto.randomUUID()
      let sequence = 0
      let writeQueue = Promise.resolve()
      let providerResponseId: string | undefined
      // Do not abort the provider when the SSE client drops (Cloudflare/tunnel/
      // refresh). OpenAI streams are not resumable; finishing server-side and
      // persisting lets the UI recover via poll instead of losing the run.
      let clientDisconnected = false
      let lockHeld = false
      let heartbeat: ReturnType<typeof setInterval> | undefined

      stream.onAbort(() => {
        clientDisconnected = true
      })

      const sendEvent = (payload: { type: string; data: unknown }) => {
        const event = brandResearchStreamEventSchema.parse({
          runId,
          sequence: sequence++,
          occurredAt: new Date().toISOString(),
          ...payload,
        }) as BrandResearchStreamEvent
        writeQueue = writeQueue.then(async () => {
          if (clientDisconnected || stream.aborted || stream.closed) return
          try {
            await stream.writeSSE({
              id: String(event.sequence),
              event: event.type,
              data: JSON.stringify(event),
            })
          } catch {
            clientDisconnected = true
          }
        })
        return writeQueue
      }

      heartbeat = setInterval(() => {
        void sendEvent({ type: 'heartbeat', data: {} }).catch(() => undefined)
      }, 15_000)

      try {
        if (brand.research.status === 'running' || researchLocks.has(brand.id)) {
          await sendEvent({
            type: 'research.failed',
            data: {
              message: 'Já existe uma pesquisa em andamento para esta marca.',
              code: 'BRAND_RESEARCH_IN_PROGRESS',
              retryable: true,
            },
          }).catch(() => undefined)
          return
        }

        researchLocks.add(brand.id)
        lockHeld = true
        const startedAt = new Date().toISOString()
        const started = await repository.startBrandResearch(userId, brand.id, startedAt)
        if (!started) {
          researchLocks.delete(brand.id)
          lockHeld = false
          await sendEvent({
            type: 'research.failed',
            data: {
              message: 'Já existe uma pesquisa em andamento para esta marca.',
              code: 'BRAND_RESEARCH_IN_PROGRESS',
              retryable: true,
            },
          }).catch(() => undefined)
          return
        }

        await sendEvent({
          type: 'research.started',
          data: { startedAt, schemaVersion: 3 },
        })
        // Prefer latest brand fields (Meta enrich may have filled bio/site after connect).
        const freshBrand = await repository.getBrand(userId, brand.id) ?? brand
        const ownedMeta = await loadOwnedMetaForResearch(userId, brand.id)
        const result = await options.brandResearchService!.stream!(
          {
            userId,
            ownedMeta,
            brand: {
              ...freshBrand,
              research: {
                ...freshBrand.research,
                status: 'running',
                startedAt,
                reviewStatus: 'pending',
                reviewedAt: null,
              },
            },
          },
          async (event: BrandResearchProgressEvent) => {
            if (event.type === 'research.started') return
            await sendEvent(event)
          },
        )

        if (result.status === 'running') {
          throw new Error('A pesquisa ao vivo não produziu um resultado terminal.')
        }
        const resultProviderResponseId = result.providerResponseId
        const linked = await repository.setBrandResearchProviderResponse(
          userId,
          brand.id,
          resultProviderResponseId,
        )
        if (!linked) throw new Error('A pesquisa mudou de estado antes da conclusão.')
        providerResponseId = resultProviderResponseId

        const current = await persistResearchResult(userId, brand.id, result)
        if (!current) throw new Error('A pesquisa mudou de estado antes de ser persistida.')
        if (result.status === 'ready') {
          await sendEvent({ type: 'report.completed', data: { research: current.research } })
        } else {
          await sendEvent({
            type: 'research.failed',
            data: { message: result.error, retryable: true },
          })
        }
      } catch (error) {
        const descriptor = describeError(error)
        const message = 'Não foi possível concluir a pesquisa agora. Tente novamente em instantes.'
        const errorMessage = error instanceof Error ? error.message : String(error)
        console.error('brand-research sse failed', {
          requestId,
          brandId: brand.id,
          providerRequestId: descriptor.providerRequestId,
          code: descriptor.code,
          status: descriptor.status,
          message: errorMessage,
          clientDisconnected,
          error,
        })
        await repository.failBrandResearch(
          userId,
          brand.id,
          message,
          providerResponseId,
        )
        await sendEvent({
          type: 'research.failed',
          data: {
            message,
            code: descriptor.code,
            retryable: descriptor.retryable,
          },
        }).catch(() => undefined)
      } finally {
        if (heartbeat) clearInterval(heartbeat)
        await writeQueue.catch(() => undefined)
        if (lockHeld) researchLocks.delete(brand.id)
        if (!stream.closed && !stream.aborted) {
          await stream.close().catch(() => undefined)
        }
      }
    })
  })

  app.post('/api/brands/:id/research', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    if (!options.brandResearchService) {
      throw new ApiRouteError(
        503,
        'BRAND_RESEARCH_NOT_CONFIGURED',
        'A pesquisa de marca não está configurada.',
      )
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    if (brand.research.status === 'running' || researchLocks.has(brand.id)) {
      throw new ApiRouteError(
        409,
        'BRAND_RESEARCH_IN_PROGRESS',
        'Já existe uma pesquisa em andamento para esta marca.',
        { retryable: true },
      )
    }
    enforceGenerationRateLimit(c)
    researchLocks.add(brand.id)
    const startedAt = new Date().toISOString()
    try {
      const started = await repository.startBrandResearch(userId, brand.id, startedAt)
      if (!started) {
        throw new ApiRouteError(
          409,
          'BRAND_RESEARCH_IN_PROGRESS',
          'Já existe uma pesquisa em andamento para esta marca.',
          { retryable: true },
        )
      }

      let result: BrandResearchRunResult
      try {
        const freshBrand = await repository.getBrand(userId, brand.id) ?? brand
        const ownedMeta = await loadOwnedMetaForResearch(userId, brand.id)
        result = await options.brandResearchService.start({
          userId,
          ownedMeta,
          brand: {
            ...freshBrand,
            research: { ...freshBrand.research, status: 'running', startedAt },
          },
        })
      } catch (error) {
        await repository.failBrandResearch(
          userId,
          brand.id,
          'Não foi possível iniciar a pesquisa. Tente novamente em instantes.',
        )
        const descriptor = describeError(error)
        console.error('brand-research start failed', {
          requestId: requestIdFrom(c),
          brandId: brand.id,
          providerRequestId: descriptor.providerRequestId,
          code: descriptor.code,
          status: descriptor.status,
        })
        return c.json(errorBody(requestIdFrom(c), {
          code: descriptor.code === 'INTERNAL_ERROR' ? 'BRAND_RESEARCH_FAILED' : descriptor.code,
          message: 'Não foi possível iniciar a pesquisa de marca.',
          retryable: descriptor.retryable,
        }), descriptor.status)
      }

      const linked = await repository.setBrandResearchProviderResponse(
        userId,
        brand.id,
        result.providerResponseId,
      )
      if (!linked) {
        throw new ApiRouteError(409, 'BRAND_RESEARCH_CONFLICT', 'A pesquisa não pôde ser vinculada à marca.')
      }
      const current = await persistResearchResult(userId, brand.id, result)
      if (!current) {
        throw new ApiRouteError(409, 'BRAND_RESEARCH_CONFLICT', 'A pesquisa mudou de estado. Atualize a página.')
      }
      return result.status === 'running'
        ? c.json({ research: current.research }, 202)
        : c.json({ research: current.research })
    } finally {
      researchLocks.delete(brand.id)
    }
  })

  app.patch('/api/brands/:id/research', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    if (brand.research.status !== 'ready' || !brand.research.report) {
      throw new ApiRouteError(
        409,
        'BRAND_RESEARCH_NOT_READY',
        'Conclua a pesquisa antes de editar o relatório.',
      )
    }
    const input = await parseJson(c, brandResearchPatchRequestSchema)
    if (JSON.stringify(input.report.sources) !== JSON.stringify(brand.research.report.sources)) {
      throw new ApiRouteError(
        422,
        'BRAND_RESEARCH_EVIDENCE_LOCKED',
        'As fontes auditadas não podem ser alteradas no editor. Faça uma nova pesquisa para renovar as evidências.',
      )
    }
    const updated = await repository.updateBrandResearchReport(
      userId,
      brand.id,
      input.expectedRevision,
      input.report,
      new Date().toISOString(),
    )
    if (!updated) {
      throw new ApiRouteError(
        409,
        'BRAND_RESEARCH_REVISION_CONFLICT',
        'Este relatório foi alterado em outra sessão. Recarregue a página antes de continuar.',
        { retryable: true },
      )
    }
    return c.json({ research: updated.research })
  })

  app.post('/api/brands/:id/research/approve', async (c) => {
    if (!repository) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    if (brand.research.status !== 'ready' || !brand.research.report) {
      throw new ApiRouteError(
        409,
        'BRAND_RESEARCH_NOT_READY',
        'A pesquisa precisa terminar antes de você concluir a marca.',
      )
    }
    const input = await parseJson(c, brandResearchApproveRequestSchema)
    if (
      input.report &&
      JSON.stringify(input.report.sources) !== JSON.stringify(brand.research.report.sources)
    ) {
      throw new ApiRouteError(
        422,
        'BRAND_RESEARCH_EVIDENCE_LOCKED',
        'As fontes auditadas não podem ser alteradas no editor. Faça uma nova pesquisa para renovar as evidências.',
      )
    }
    const updated = await repository.approveBrandResearch(
      userId,
      brand.id,
      input.expectedRevision,
      new Date().toISOString(),
      input.report,
    )
    if (!updated) {
      throw new ApiRouteError(
        409,
        'BRAND_RESEARCH_REVISION_CONFLICT',
        'Este relatório foi alterado em outra sessão. Recarregue a página antes de aprovar.',
        { retryable: true },
      )
    }
    return c.json({ research: updated.research })
  })

  app.post('/api/brands/:id/meta/oauth/start', async (c) => {
    if (!repository || !metaConnectRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const body = await parseJson(c, metaOAuthStartRequestSchema)

    let scopes = META_CONNECT_DEFAULT_SCOPES
    try {
      if (body.scopes) scopes = assertReadOnlyScopes(body.scopes)
    } catch (error) {
      const mapped = mapMetaDomainError(error)
      if (mapped) throw mapped
      throw error
    }

    const nowDate = new Date()
    const now = nowDate.toISOString()
    const pending = createPendingConnection({
      id: randomUUID(),
      brandId: brand.id,
      userId,
      scopes,
      now,
    })

    let oauthState
    try {
      oauthState = await createOAuthState({
        brandId: brand.id,
        userId,
        scopes,
        now: nowDate,
        store: metaOAuthSessionStore,
      })
    } catch (error) {
      const mapped = mapMetaDomainError(error)
      if (mapped) throw mapped
      throw error
    }

    await metaConnectRepository.saveConnection(pending)
    metaOAuthSessionStore.linkConnection(oauthState.state, pending.id)

    const authorizationUrl = buildMetaAuthorizeUrl({
      state: oauthState.state,
      scopes,
      redirectUri: body.redirectUri,
    })

    return c.json({
      state: oauthState.state,
      scopes,
      authorizationUrl,
      connection: serializeMetaConnection(pending),
      expiresAt: oauthState.expiresAt,
    }, 201)
  })

  app.post('/api/brands/:id/meta/oauth/complete', async (c) => {
    if (!repository || !metaConnectRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const input = await parseJson(c, metaOAuthCompleteRequestSchema)
    const nowDate = new Date()

    let consumed
    try {
      consumed = await consumeOAuthState({
        state: input.state,
        now: nowDate,
        store: metaOAuthSessionStore,
      })
    } catch (error) {
      const mapped = mapMetaDomainError(error)
      if (mapped) throw mapped
      throw error
    }

    if (consumed.brandId !== brand.id || consumed.userId !== userId) {
      throw new ApiRouteError(
        400,
        'META_OAUTH_STATE_INVALID',
        'OAuth state não corresponde a esta marca.',
      )
    }

    const connectionId = metaOAuthSessionStore.takeConnectionId(consumed.state)
    const pending = connectionId
      ? await metaConnectRepository.getConnection(connectionId)
      : await metaConnectRepository.getConnectionForBrand(brand.id)
    if (!pending || pending.brandId !== brand.id || pending.userId !== userId) {
      throw new ApiRouteError(404, 'META_CONNECTION_NOT_FOUND', 'Conexão Meta pendente não encontrada.')
    }

    let accessToken = input.accessToken?.trim() ?? ''
    if (input.code?.trim()) {
      try {
        const exchanged = await exchangeMetaAuthorizationCode({
          code: input.code,
          redirectUri: input.redirectUri!,
        })
        accessToken = exchanged.accessToken
        try {
          const longLived = await exchangeForLongLivedUserToken({
            shortLivedToken: accessToken,
          })
          accessToken = longLived.accessToken
        } catch {
          // Keep short-lived token if long-lived exchange is unavailable.
        }
      } catch (error) {
        const mapped = mapMetaDomainError(error)
        if (mapped) throw mapped
        throw new ApiRouteError(
          502,
          'META_OAUTH_EXCHANGE_FAILED',
          error instanceof Error ? error.message : 'Falha ao trocar código OAuth Meta.',
        )
      }
    }

    let assets = input.assets
    if (!assets || !hasDiscoverableAssets(assets)) {
      try {
        assets = await discoverMetaConnectedAssets({ accessToken })
      } catch (error) {
        throw new ApiRouteError(
          502,
          'META_ASSET_DISCOVERY_FAILED',
          error instanceof Error ? error.message : 'Falha ao descobrir assets Meta.',
        )
      }
    }
    if (!hasDiscoverableAssets(assets)) {
      throw new ApiRouteError(
        400,
        'META_ASSETS_EMPTY',
        'Nenhuma Page, Instagram ou Ad Account encontrada. Selecione assets ou reconecte com permissões adequadas.',
      )
    }

    let connected
    try {
      connected = await completeConnection({
        connection: pending,
        assets,
        scopes: input.scopes ?? consumed.scopes,
        now: nowDate.toISOString(),
        tokenStore: metaConnectRepository,
        accessToken,
      })
    } catch (error) {
      const mapped = mapMetaDomainError(error)
      if (mapped) throw mapped
      throw error
    }

    await metaConnectRepository.saveConnection(connected)

    let enrichment: {
      applied: string[]
      llmUsed: boolean
      auditId?: string
      profileId?: string
    } | null = null
    if (igProfileClient && repository) {
      try {
        const result = await runMetaBrandEnrichment(userId, brand.id)
        enrichment = {
          applied: result.applied,
          llmUsed: result.llmUsed,
          auditId: result.audit?.id,
          profileId: result.profile?.id,
        }
      } catch {
        // OAuth succeeded — enrichment can be retried from Conexões.
      }
    }

    return c.json({
      connection: serializeMetaConnection(connected),
      enrichment,
    })
  })

  app.post('/api/brands/:id/meta/enrich', async (c) => {
    if (!repository || !metaConnectRepository || !igProfileClient) {
      throw new ApiRouteError(503, 'META_ENRICH_NOT_CONFIGURED', 'Enriquecimento Meta não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const result = await runMetaBrandEnrichment(userId, brand.id)
    return c.json({
      brand: serializeBrand(result.brand),
      profile: result.profile,
      audit: result.audit,
      applied: result.applied,
      llmUsed: result.llmUsed,
      presence: {
        igUsername: result.ig?.username ?? null,
        followersCount: result.ig?.followersCount ?? null,
        mediaCount: result.ig?.mediaCount ?? null,
        pageName: result.page?.name ?? null,
        pageFans: result.page?.fanCount ?? null,
        biography: result.ig?.biography ?? result.page?.about ?? null,
        website: result.ig?.website ?? result.page?.website ?? null,
      },
    })
  })

  app.get('/api/brands/:id/meta/connection', async (c) => {
    if (!repository || !metaConnectRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const connection = await metaConnectRepository.getConnectionForBrand(brand.id)
    if (!connection) {
      throw new ApiRouteError(404, 'META_CONNECTION_NOT_FOUND', 'Nenhuma conexão Meta para esta marca.')
    }
    return c.json({ connection: serializeMetaConnection(connection) })
  })

  app.delete('/api/brands/:id/meta/connection', async (c) => {
    if (!repository || !metaConnectRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const connection = await metaConnectRepository.getConnectionForBrand(brand.id)
    if (!connection) {
      throw new ApiRouteError(404, 'META_CONNECTION_NOT_FOUND', 'Nenhuma conexão Meta para esta marca.')
    }

    let revoked
    try {
      revoked = await disconnectConnection({
        connection,
        now: new Date().toISOString(),
        tokenStore: metaConnectRepository,
      })
    } catch (error) {
      const mapped = mapMetaDomainError(error)
      if (mapped) throw mapped
      throw error
    }

    await metaConnectRepository.saveConnection(revoked)
    return c.json({ connection: serializeMetaConnection(revoked) })
  })

  app.post('/api/brands/:id/meta/insights/sync', async (c) => {
    if (!repository || !metaConnectRepository || !metaInsightsRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    if (!insightsClient) {
      throw new ApiRouteError(
        503,
        'META_INSIGHTS_CLIENT_NOT_CONFIGURED',
        'Cliente de Insights Meta não está configurado.',
      )
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const body = await parseJson(c, metaInsightsSyncRequestSchema)

    const connection = await metaConnectRepository.getConnectionForBrand(brand.id)
    if (!connection || connection.brandId !== brand.id) {
      throw new ApiRouteError(404, 'META_CONNECTION_NOT_FOUND', 'Nenhuma conexão Meta para esta marca.')
    }
    if (connection.userId !== userId) {
      throw new ApiRouteError(403, 'FORBIDDEN', 'Conexão Meta não pertence a este usuário.')
    }
    if (connection.status !== 'connected') {
      throw new ApiRouteError(
        403,
        'META_CONNECTION_NOT_READY',
        'A conexão Meta precisa estar connected para sincronizar insights.',
      )
    }

    const token = await metaConnectRepository.get(connection.id)
    if (!token?.accessToken) {
      throw new ApiRouteError(
        403,
        'META_TOKEN_MISSING',
        'Token Meta ausente. Reconecte a conta.',
      )
    }

    const adAccountId = connection.assets.adAccountIds[0]
    if (!adAccountId) {
      throw new ApiRouteError(
        400,
        'META_AD_ACCOUNT_REQUIRED',
        'Selecione ao menos um Ad Account na conexão Meta para sincronizar Insights.',
      )
    }

    const syncedAt = new Date().toISOString()
    const result = await syncOwnedInsights({
      client: insightsClient,
      connectionId: connection.id,
      accessToken: token.accessToken,
      adAccountId,
      dateStart: body.dateStart,
      dateStop: body.dateStop,
      level: body.level,
      syncedAt,
      idFactory: (index) => `ins_${randomUUID().replaceAll('-', '').slice(0, 24)}_${index}`,
    })

    // Defense-in-depth: never persist competitor / non-owned scopes.
    const ownedRows = result.rows.filter((row) => row.accountScope === 'owned')
    await metaInsightsRepository.replaceForDateRange(
      connection.id,
      body.dateStart,
      body.dateStop,
      ownedRows,
    )

    return c.json(serializeMetaInsightSyncResult({
      ...result,
      rows: ownedRows,
    }))
  })

  app.post('/api/brands/:id/meta/ig-insights/sync', async (c) => {
    if (!repository || !metaConnectRepository || !metaInsightsRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    if (!igInsightsClient) {
      throw new ApiRouteError(
        503,
        'META_IG_INSIGHTS_CLIENT_NOT_CONFIGURED',
        'Cliente de Instagram Insights não está configurado.',
      )
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const body = await parseJson(c, metaInsightsSyncRequestSchema.pick({ dateStart: true, dateStop: true }))

    const connection = await metaConnectRepository.getConnectionForBrand(brand.id)
    if (!connection || connection.brandId !== brand.id) {
      throw new ApiRouteError(404, 'META_CONNECTION_NOT_FOUND', 'Nenhuma conexão Meta para esta marca.')
    }
    if (connection.userId !== userId) {
      throw new ApiRouteError(403, 'FORBIDDEN', 'Conexão Meta não pertence a este usuário.')
    }
    if (connection.status !== 'connected') {
      throw new ApiRouteError(
        403,
        'META_CONNECTION_NOT_READY',
        'A conexão Meta precisa estar connected para sincronizar insights do Instagram.',
      )
    }

    const igUserId = connection.assets.igUserId?.trim()
    if (!igUserId) {
      throw new ApiRouteError(
        400,
        'META_IG_USER_REQUIRED',
        'Conecte um Instagram Business na conexão Meta para sincronizar insights orgânicos.',
      )
    }

    const token = await metaConnectRepository.get(connection.id)
    if (!token?.accessToken) {
      throw new ApiRouteError(
        403,
        'META_TOKEN_MISSING',
        'Token Meta ausente. Reconecte a conta.',
      )
    }

    const syncedAt = new Date().toISOString()
    const result = await syncOwnedIgInsights({
      client: igInsightsClient,
      connectionId: connection.id,
      igUserId,
      accessToken: token.accessToken,
      dateStart: body.dateStart,
      dateStop: body.dateStop,
      syncedAt,
      idFactory: (index) => `ig_ins_${randomUUID().replaceAll('-', '').slice(0, 24)}_${index}`,
    })

    const ownedRows = result.rows.filter((row) => row.accountScope === 'owned')
    await metaInsightsRepository.replaceIgOrganicForDateRange(
      connection.id,
      body.dateStart,
      body.dateStop,
      ownedRows,
    )

    return c.json(serializeMetaInsightSyncResult({
      ...result,
      rows: ownedRows,
    }))
  })

  app.post('/api/brands/:id/meta/business-discovery', async (c) => {
    if (!repository || !metaConnectRepository || !businessDiscoveryRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    if (!businessDiscoveryClient) {
      throw new ApiRouteError(
        503,
        'META_BUSINESS_DISCOVERY_CLIENT_NOT_CONFIGURED',
        'Cliente Business Discovery não está configurado.',
      )
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const body = await parseJson(c, businessDiscoveryRequestSchema)

    const connection = await metaConnectRepository.getConnectionForBrand(brand.id)
    if (!connection || connection.status !== 'connected') {
      throw new ApiRouteError(
        403,
        'META_CONNECTION_NOT_READY',
        'Conecte a Meta (com Instagram) para usar Business Discovery.',
      )
    }
    if (connection.userId !== userId) {
      throw new ApiRouteError(403, 'FORBIDDEN', 'Conexão Meta não pertence a este usuário.')
    }
    const igUserId = connection.assets.igUserId?.trim()
    if (!igUserId) {
      throw new ApiRouteError(
        400,
        'META_IG_USER_REQUIRED',
        'Business Discovery exige um Instagram Business na conexão.',
      )
    }
    const token = await metaConnectRepository.get(connection.id)
    if (!token?.accessToken) {
      throw new ApiRouteError(403, 'META_TOKEN_MISSING', 'Token Meta ausente. Reconecte a conta.')
    }

    try {
      const snapshot = await fetchBusinessDiscoverySnapshot({
        client: businessDiscoveryClient,
        brandId: brand.id,
        connectionId: connection.id,
        igUserId,
        accessToken: token.accessToken,
        username: body.username,
        id: `bd_${randomUUID().replaceAll('-', '').slice(0, 24)}`,
        now: new Date().toISOString(),
      })
      const saved = await businessDiscoveryRepository.save(snapshot)
      return c.json({ snapshot: saved }, 201)
    } catch (error) {
      throw new ApiRouteError(
        502,
        'META_BUSINESS_DISCOVERY_FAILED',
        error instanceof Error ? error.message : 'Falha no Business Discovery.',
      )
    }
  })

  app.get('/api/brands/:id/meta/business-discovery', async (c) => {
    if (!repository || !businessDiscoveryRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const snapshots = await businessDiscoveryRepository.listForBrand(brand.id)
    return c.json({ snapshots })
  })

  app.get('/api/brands/:id/meta/insights', async (c) => {
    if (!repository || !metaConnectRepository || !metaInsightsRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const connection = await metaConnectRepository.getConnectionForBrand(brand.id)
    if (!connection || connection.brandId !== brand.id) {
      throw new ApiRouteError(404, 'META_CONNECTION_NOT_FOUND', 'Nenhuma conexão Meta para esta marca.')
    }
    if (connection.userId !== userId) {
      throw new ApiRouteError(403, 'FORBIDDEN', 'Conexão Meta não pertence a este usuário.')
    }

    const dateStartRaw = c.req.query('dateStart')
    const dateStopRaw = c.req.query('dateStop')
    let dateStart: string | undefined
    let dateStop: string | undefined
    if (dateStartRaw) {
      const parsed = metaInsightDateSchema.safeParse(dateStartRaw)
      if (!parsed.success) {
        throw new ApiRouteError(400, 'VALIDATION_ERROR', 'dateStart inválido (use YYYY-MM-DD).')
      }
      dateStart = parsed.data
    }
    if (dateStopRaw) {
      const parsed = metaInsightDateSchema.safeParse(dateStopRaw)
      if (!parsed.success) {
        throw new ApiRouteError(400, 'VALIDATION_ERROR', 'dateStop inválido (use YYYY-MM-DD).')
      }
      dateStop = parsed.data
    }
    if (dateStart && dateStop && dateStart > dateStop) {
      throw new ApiRouteError(400, 'VALIDATION_ERROR', 'dateStart deve ser anterior ou igual a dateStop.')
    }

    const rows = await metaInsightsRepository.listByConnection(connection.id, {
      dateStart,
      dateStop,
    })
    return c.json({
      connectionId: connection.id,
      rows: rows.filter((row) => row.accountScope === 'owned'),
    })
  })

  app.post('/api/brands/:id/meta/competitor-ads/import', async (c) => {
    if (!repository || !competitorAdsRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const body = await parseJson(c, competitorAdImportRequestSchema)
    assertNoCompetitorPerformanceClaims(body)

    const now = new Date().toISOString()
    let snapshot: CompetitorAdSnapshot
    try {
      snapshot = importAssistedCompetitorAd({
        brandId: brand.id,
        competitorName: body.competitorName,
        country: body.country ?? 'BR',
        now,
        id: `cad_${randomUUID().replaceAll('-', '').slice(0, 24)}`,
        url: body.url,
        json: {
          bodies: body.bodies,
          platforms: body.platforms,
          pageId: body.pageId,
          adArchiveId: body.adArchiveId,
          deliveryStart: body.deliveryStart,
          deliveryStop: body.deliveryStop,
          active: body.active,
          notes: body.notes,
          snapshotUrl: body.snapshotUrl,
        },
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha na importação assistida.'
      throw new ApiRouteError(422, 'ASSISTED_IMPORT_INVALID', message)
    }

    // Defense-in-depth: HTTP import is always assisted_import (never ads_archive_api).
    snapshot = competitorAdSnapshotSchema.parse({
      ...snapshot,
      source: 'assisted_import',
    })
    assertNoCompetitorPerformanceClaims({
      competitorName: snapshot.competitorName,
      bodies: snapshot.bodies,
      notes: snapshot.notes,
    })

    const saved = await competitorAdsRepository.save(snapshot)
    return c.json({ ad: serializeCompetitorAd(saved) }, 201)
  })

  app.get('/api/brands/:id/meta/competitor-ads', async (c) => {
    if (!repository || !competitorAdsRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const ads = await competitorAdsRepository.listByBrandId(brand.id)
    return c.json({ ads: ads.map(serializeCompetitorAd) })
  })

  app.delete('/api/brands/:id/meta/competitor-ads/:adId', async (c) => {
    if (!repository || !competitorAdsRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }

    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const adId = c.req.param('adId')
    const deleted = await competitorAdsRepository.deleteByBrandId(brand.id, adId)
    if (!deleted) {
      throw new ApiRouteError(404, 'COMPETITOR_AD_NOT_FOUND', 'Anúncio concorrente não encontrado.')
    }
    return c.json({ deleted: true, id: adId })
  })

  if (repository && contentStudioRepository) {
    registerContentStudioRoutes(app, {
      repository,
      contentStudio: contentStudioRepository,
      brandProfiles: brandProfileRepository,
      getUserId: (c) => currentSession(c).user.id,
    })
  }

  if (repository && marketingSkillsRepository) {
    registerMarketingSkillsRoutes(app, {
      repository,
      skills: marketingSkillsRepository,
      runner: marketingSkillRunner,
      brandProfiles: brandProfileRepository,
      contentStudio: contentStudioRepository,
      igAudits: igAuditRepository,
      metaConnect: metaConnectRepository,
      metaInsights: metaInsightsRepository,
      getUserId: (c) => currentSession(c).user.id,
    })
  }

  if (repository && competitorAdsRepository) {
    registerAdsLibraryRoutes(app, {
      adsLibraryClient,
      competitorAdsRepository,
      getUserId: (c) => {
        try {
          return currentSession(c).user.id
        } catch {
          return null
        }
      },
      getBrandForUser: async (userId, brandId) => {
        const brand = await repository.getBrand(userId, brandId)
        return brand ? { id: brand.id } : null
      },
      getAccessToken: async ({ brandId, userId }) => {
        if (!metaConnectRepository) return null
        const connection = await metaConnectRepository.getConnectionForBrand(brandId)
        if (!connection || connection.userId !== userId || connection.status !== 'connected') {
          return null
        }
        const token = await metaConnectRepository.get(connection.id)
        return token?.accessToken ?? null
      },
    })
  }

  if (repository && igAuditRepository) {
    registerIgAuditRoutes(app, {
      repository,
      igAudits: igAuditRepository,
      getUserId: (c) => currentSession(c).user.id,
      metaConnectRepository,
      igProfileClient,
    })
  }

  if (repository) {
    registerCampaignLifecycleRoutes(app, {
      repository,
      brandProfiles: brandProfileRepository,
      skills: marketingSkillsRepository,
      getUserId: (c) => currentSession(c).user.id,
    })
  }

  app.get('/api/brands/:id/assets', async (c) => {
    if (!repository || !assetStore) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const brand = await repository.getBrand(userId, c.req.param('id'))
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const assets = await assetStore.listForBrand(userId, brand.id)
    return c.json({ assets: assets.map(serializeAsset) })
  })

  app.post(
    '/api/brands/:id/assets',
    bodyLimit({
      maxSize: Math.ceil(MAX_ASSET_DATA_URL_LENGTH * 1.05) + 16_384,
      onError: (c) => c.json(errorBody(requestIdFrom(c), {
        code: 'ASSET_TOO_LARGE',
        message: 'O ativo excede o limite de 8 MiB.',
        retryable: false,
      }), 413),
    }),
    async (c) => {
      if (!repository || !assetStore) {
        throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
      }
      const userId = currentSession(c).user.id
      const brand = await repository.getBrand(userId, c.req.param('id'))
      if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
      const input = await parseJson(c, assetCreateRequestSchema)
      const decoded = decodeAssetDataUrl(input.dataUrl)
      const extension = decoded.mimeType === 'image/jpeg'
        ? 'jpg'
        : decoded.mimeType === 'image/svg+xml'
          ? 'svg'
          : decoded.mimeType.split('/')[1]
      const asset = await assetStore.put({
        userId,
        brandId: brand.id,
        kind: input.kind,
        name: input.name,
        filename: `${input.name}.${extension}`,
        notes: input.notes,
        mimeType: decoded.mimeType,
        content: decoded.content,
        width: input.width,
        height: input.height,
      })
      return c.json({ asset: serializeAsset(asset) }, 201)
    },
  )

  app.get('/api/assets/:id/content', async (c) => {
    if (!assetStore) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const asset = await assetStore.getContent(currentSession(c).user.id, c.req.param('id'))
    if (!asset) throw new ApiRouteError(404, 'ASSET_NOT_FOUND', 'Ativo não encontrado.')
    c.header('content-type', asset.mimeType)
    c.header('content-length', String(asset.byteSize))
    c.header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(asset.filename)}`)
    c.header('content-security-policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'")
    c.header('x-content-type-options', 'nosniff')
    return c.body(asset.content as Uint8Array<ArrayBuffer>)
  })

  app.delete('/api/assets/:id', async (c) => {
    if (!assetStore) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const deleted = await assetStore.delete(currentSession(c).user.id, c.req.param('id'))
    if (!deleted) throw new ApiRouteError(404, 'ASSET_NOT_FOUND', 'Ativo não encontrado.')
    return c.json({ deleted: true })
  })

  app.patch('/api/assets/:id', async (c) => {
    if (!assetStore) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    const userId = currentSession(c).user.id
    const assetId = c.req.param('id')
    const current = await assetStore.get(userId, assetId)
    if (!current) throw new ApiRouteError(404, 'ASSET_NOT_FOUND', 'Ativo não encontrado.')
    const input = await parseJson(c, assetUpdateRequestSchema)

    if (input.kind === 'logo') {
      if (current.kind !== 'logo' && current.kind !== 'logo-variation') {
        throw new ApiRouteError(
          400,
          'INVALID_ASSET_KIND',
          'Só é possível promover logos oficiais a assinatura principal.',
        )
      }
      if (!current.brandId) {
        throw new ApiRouteError(400, 'BRAND_REQUIRED', 'Esta logo não está vinculada a uma marca.')
      }
      const promoted = await assetStore.promoteLogo(userId, current.brandId, assetId)
      if (!promoted) throw new ApiRouteError(404, 'ASSET_NOT_FOUND', 'Ativo não encontrado.')
      const updated = await assetStore.update(userId, assetId, {
        name: input.name,
        notes: input.notes,
      })
      return c.json({ asset: serializeAsset(updated ?? promoted) })
    }

    if (input.kind === 'logo-variation' && current.kind !== 'logo' && current.kind !== 'logo-variation') {
      throw new ApiRouteError(
        400,
        'INVALID_ASSET_KIND',
        'Só logos oficiais podem virar variação.',
      )
    }

    const updated = await assetStore.update(userId, assetId, {
      name: input.name,
      notes: input.notes,
      kind: input.kind,
    })
    if (!updated) throw new ApiRouteError(404, 'ASSET_NOT_FOUND', 'Ativo não encontrado.')
    return c.json({ asset: serializeAsset(updated) })
  })

  app.post(
    '/api/assets/describe',
    bodyLimit({
      maxSize: Math.ceil(MAX_ASSET_DATA_URL_LENGTH * 1.05) + 16_384,
      onError: (c) => c.json(errorBody(requestIdFrom(c), {
        code: 'ASSET_TOO_LARGE',
        message: 'A imagem excede o limite de 8 MiB.',
        retryable: false,
      }), 413),
    }),
    async (c) => {
      if (!options.logoDescribeService) {
        throw new ApiRouteError(
          503,
          'OPENAI_NOT_CONFIGURED',
          'Configure OPENAI_API_KEY no servidor para descrever logos com IA.',
        )
      }
      const input = await parseJson(c, assetDescribeRequestSchema)
      if (!input.dataUrl) {
        throw new ApiRouteError(400, 'ASSET_IMAGE_REQUIRED', 'Envie a imagem da logo para descrever.')
      }
      decodeAssetDataUrl(input.dataUrl)
      try {
        const description = await options.logoDescribeService.describe({
          dataUrl: input.dataUrl,
          brandName: input.brandName,
        })
        return c.json({ description })
      } catch (error) {
        const descriptor = describeError(error)
        throw new ApiRouteError(
          descriptor.status,
          descriptor.code,
          descriptor.message,
          { retryable: descriptor.retryable },
        )
      }
    },
  )

  app.post('/api/assets/:id/describe', async (c) => {
    if (!assetStore) throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    if (!options.logoDescribeService) {
      throw new ApiRouteError(
        503,
        'OPENAI_NOT_CONFIGURED',
        'Configure OPENAI_API_KEY no servidor para descrever logos com IA.',
      )
    }
    const userId = currentSession(c).user.id
    const asset = await assetStore.getContent(userId, c.req.param('id'))
    if (!asset) throw new ApiRouteError(404, 'ASSET_NOT_FOUND', 'Ativo não encontrado.')
    if (asset.kind !== 'logo' && asset.kind !== 'logo-variation') {
      throw new ApiRouteError(400, 'INVALID_ASSET_KIND', 'Só é possível descrever logos oficiais.')
    }
    let brandName: string | undefined
    try {
      const raw = await c.req.text()
      if (raw.trim()) {
        const parsed = assetDescribeRequestSchema.safeParse(JSON.parse(raw))
        if (!parsed.success) {
          throw new ApiRouteError(400, 'VALIDATION_ERROR', 'Revise os dados enviados.', {
            details: parsed.error.issues.map((issue) => ({
              path: issue.path.join('.'),
              message: issue.message,
            })),
          })
        }
        brandName = parsed.data.brandName
      }
    } catch (error) {
      if (error instanceof ApiRouteError) throw error
      throw new ApiRouteError(400, 'INVALID_JSON', 'Envie um corpo JSON válido.')
    }
    if (!brandName && asset.brandId && repository) {
      const brand = await repository.getBrand(userId, asset.brandId)
      brandName = brand?.name
    }
    try {
      const description = await options.logoDescribeService.describe({
        dataUrl: dataUrlFromStoredAsset(asset),
        brandName,
      })
      return c.json({ description })
    } catch (error) {
      const descriptor = describeError(error)
      throw new ApiRouteError(
        descriptor.status,
        descriptor.code,
        descriptor.message,
        { retryable: descriptor.retryable },
      )
    }
  })

  app.get('/api/campaigns', async (c) => {
    if (!repository || !assetStore) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const records = await repository.listCampaigns(userId)
    const brands = await repository.listBrands(userId)
    const brandMap = new Map(brands.map((brand) => [brand.id, brand]))
    const bundles = await Promise.all(records.map((record) => repository.getCampaign(userId, record.id)))
    const campaigns = await Promise.all(
      bundles.filter((bundle): bundle is CampaignBundle => Boolean(bundle))
        .map((bundle) => serializeCampaign(bundle, assetStore, brandMap.get(bundle.campaign.brandId))),
    )
    return c.json({ campaigns })
  })

  app.post('/api/campaigns', async (c) => {
    if (!repository || !assetStore) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const input = await parseJson(c, campaignCreateRequestSchema)
    const brand = await repository.getBrand(userId, input.brandId)
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const profile = brandProfileRepository
      ? await brandProfileRepository.getByBrandId(userId, brand.id)
      : null
    const voiceGate = assertCampaignVoiceAllowed({
      profile,
      intent: input.voiceIntent ?? 'draft',
      allowProvisionalVoice: input.allowProvisionalVoice,
    })
    if (!voiceGate.ok) {
      throw new ApiRouteError(403, voiceGate.code.toUpperCase(), voiceGate.message)
    }
    const requestedAssetIds = [...new Set([
      ...(input.assetIds ?? []),
      ...(input.resources ?? []).map((resource) => resource.assetId),
    ])]
    const ownedAssets = await assetStore.getMany(userId, requestedAssetIds) as AssetRecord[]
    if (
      ownedAssets.length !== requestedAssetIds.length ||
      ownedAssets.some((asset) => asset.brandId !== brand.id)
    ) {
      throw new ApiRouteError(400, 'INVALID_CAMPAIGN_ASSETS', 'Use somente ativos desta marca na campanha.')
    }
    const postsPerWeek = parsePostsPerWeek(input.postsPerWeek, input.frequency)
    const frequency = input.frequency?.trim() || `${postsPerWeek} publicações por semana`
    const declaredResources = new Map(
      (input.resources ?? []).map((resource) => [resource.assetId, resource]),
    )
    const ownedAssetMap = new Map(ownedAssets.map((asset) => [asset.id, asset]))
    const resources = requestedAssetIds.map((assetId) => {
      const declared = declaredResources.get(assetId)
      const asset = ownedAssetMap.get(assetId)
      if (!asset) throw new ApiRouteError(400, 'INVALID_CAMPAIGN_ASSETS', 'Ativo inválido na campanha.')
      return {
        assetId,
        role: declared?.role ?? resourceRoleForAsset(asset),
        notes: declared?.notes ?? '',
      }
    })
    const bundle = await repository.createCampaign(userId, {
      brandId: brand.id,
      title: (input.title || input.name || '').trim(),
      theme: input.theme,
      objective: input.objective,
      offer: input.offer ?? '',
      channels: input.channels,
      startDate: input.startDate,
      endDate: input.endDate,
      timezone: input.timezone || brand.timezone,
      postsPerWeek,
      frequency,
      notes: input.notes ?? '',
      strategyBrief: input.strategyBrief ?? null,
    }, resources)
    return c.json({ campaign: await serializeCampaign(bundle, assetStore, brand) }, 201)
  })

  app.post('/api/campaigns/:id/posts/from-piece', async (c) => {
    if (!repository || !assetStore || !contentStudioRepository) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const userId = currentSession(c).user.id
    const campaignId = c.req.param('id')
    const input = await parseJson(c, z.object({
      pieceId: z.string().trim().min(1).max(128),
      channel: z.string().trim().min(1).max(40).optional(),
      publishAt: z.string().datetime({ offset: true }).optional(),
    }).strict())
    const bundle = await repository.getCampaign(userId, campaignId)
    if (!bundle) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    const pieces = await contentStudioRepository.listContentPieces(bundle.campaign.brandId)
    const piece = pieces.find((item) => item.id === input.pieceId)
    if (!piece) throw new ApiRouteError(404, 'CONTENT_PIECE_NOT_FOUND', 'Peça não encontrada nesta marca.')

    const channel = input.channel
      || bundle.campaign.channels[0]
      || 'instagram'
    const publishAt = input.publishAt
      || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    const formatMap: Record<string, string> = {
      feed_static: 'Feed estático',
      carousel: 'Carrossel',
      reel: 'Reel',
      tiktok: 'TikTok',
      stories: 'Stories',
    }
    const post = await repository.appendCampaignPost(userId, campaignId, {
      publishAt,
      channel,
      format: formatMap[piece.format] ?? piece.format,
      pillar: piece.mixPillar ?? piece.function,
      title: piece.title,
      objective: bundle.campaign.objective,
      hook: piece.title,
      caption: piece.body,
      cta: piece.cta || bundle.campaign.offer || 'Saiba mais',
      hashtags: [],
      creativeBrief: piece.visualDirection
        || `Criativo a partir da peça “${piece.title}” do Content Studio.`,
      assetIds: [],
      altText: `Publicação a partir da peça ${piece.title}`,
      utm: {
        source: channel,
        medium: 'social',
        campaign: bundle.campaign.title.slice(0, 160),
        content: `piece-${piece.id.slice(0, 40)}`,
      },
      contentPieceId: piece.id,
    })
    if (!post) throw new ApiRouteError(500, 'POST_CREATE_FAILED', 'Não foi possível criar o post.')

    const linked = {
      ...piece,
      campaignPostId: post.id,
      campaignId,
    }
    await contentStudioRepository.saveContentPiece(linked)

    const brand = await repository.getBrand(userId, bundle.campaign.brandId)
    const updated = await repository.getCampaign(userId, campaignId)
    return c.json({
      post: serializePost(post, undefined, new Map()),
      campaign: updated
        ? await serializeCampaign(updated, assetStore, brand)
        : undefined,
      piece: linked,
    }, 201)
  })

  app.get('/api/campaigns/:id', async (c) => {
    if (!repository || !assetStore) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const bundle = await repository.getCampaign(currentSession(c).user.id, c.req.param('id'))
    if (!bundle) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    const brand = await repository.getBrand(bundle.campaign.userId, bundle.campaign.brandId)
    return c.json({ campaign: await serializeCampaign(bundle, assetStore, brand) })
  })

  app.post('/api/campaigns/:id/assets', async (c) => {
    if (!repository || !assetStore) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    const input = await parseJson(c, z.object({
      assetIds: z.array(z.string().trim().min(1).max(128)).max(64),
    }).strict())
    const userId = currentSession(c).user.id
    const campaign = await repository.getCampaign(userId, c.req.param('id'))
    if (!campaign) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    const uniqueIds = [...new Set(input.assetIds)]
    const ownedAssets = await assetStore.getMany(userId, uniqueIds) as AssetRecord[]
    if (
      ownedAssets.length !== uniqueIds.length ||
      ownedAssets.some((asset) => asset.brandId !== campaign.campaign.brandId)
    ) {
      throw new ApiRouteError(400, 'INVALID_CAMPAIGN_ASSETS', 'Use somente ativos desta marca na campanha.')
    }
    const updated = await repository.attachCampaignAssets(userId, campaign.campaign.id, uniqueIds)
    if (!updated) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    const brand = await repository.getBrand(userId, updated.campaign.brandId)
    return c.json({ campaign: await serializeCampaign(updated, assetStore, brand) })
  })

  app.post('/api/campaigns/:id/generate', async (c) => {
    if (!repository || !assetStore || !options.campaignService) {
      throw new ApiRouteError(503, 'CAMPAIGN_PLANNER_NOT_CONFIGURED', 'O planejador de campanhas não está configurado.')
    }
    const session = currentSession(c)
    const bundle = await repository.getCampaign(session.user.id, c.req.param('id'))
    if (!bundle) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    const brand = await repository.getBrand(session.user.id, bundle.campaign.brandId)
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    const assets = await assetStore.getMany(session.user.id, bundle.assetIds) as AssetRecord[]
    enforceGenerationRateLimit(c)

    let generated
    try {
      generated = await options.campaignService.generate({
        userId: session.user.id,
        brand,
        campaign: bundle.campaign,
        assets,
      })
    } catch (error) {
      console.error('campaign-generation failed', {
        requestId: requestIdFrom(c),
        campaignId: bundle.campaign.id,
        error,
      })
      throw new ApiRouteError(502, 'CAMPAIGN_GENERATION_FAILED', 'Não foi possível montar o plano agora. Tente novamente.', {
        retryable: true,
      })
    }

    const allowedAssets = new Set(bundle.assetIds)
    const allowedChannels = new Set(bundle.campaign.channels.map((channel) => channel.toLocaleLowerCase('pt-BR')))
    const plan: CampaignPlanData = {
      ...generated.plan,
      posts: generated.plan.posts.map((post) => ({
        ...post,
        channel: allowedChannels.has(post.channel.toLocaleLowerCase('pt-BR'))
          ? post.channel
          : bundle.campaign.channels[0] ?? post.channel,
        assetIds: post.assetIds.filter((assetId) => allowedAssets.has(assetId)),
      })),
    }
    const updated = await repository.replaceCampaignPlan(
      session.user.id,
      bundle.campaign.id,
      generated.engine,
      plan,
    )
    if (!updated) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    return c.json({ campaign: await serializeCampaign(updated, assetStore, brand) })
  })

  const creativeBodySchema = creativeRequestSchema.omit({
    campaignId: true,
    postId: true,
  })

  app.post('/api/campaigns/:id/posts/:postId/creative', async (c) => {
    if (!repository || !assetStore) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    if (!creativeService) {
      throw new ApiRouteError(503, 'OPENAI_NOT_CONFIGURED', 'Configure OPENAI_API_KEY para gerar o criativo.')
    }
    const input = await parseJson(c, creativeBodySchema)
    const session = currentSession(c)
    const bundle = await repository.getCampaign(session.user.id, c.req.param('id'))
    if (!bundle) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    const post = await repository.getCampaignPost(session.user.id, bundle.campaign.id, c.req.param('postId'))
    if (!post) throw new ApiRouteError(404, 'CAMPAIGN_POST_NOT_FOUND', 'Publicação não encontrada.')
    const brand = await repository.getBrand(session.user.id, bundle.campaign.brandId)
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    enforceGenerationRateLimit(c)

    const releaseLock = acquireCreativeLocks([
      `${session.user.id}:${bundle.campaign.id}:${post.id}`,
    ])
    if (!releaseLock) {
      throw new ApiRouteError(
        409,
        'CREATIVE_GENERATION_IN_PROGRESS',
        'Já existe uma geração em andamento para esta publicação.',
        { retryable: true },
      )
    }
    try {
      let result
      try {
        result = await creativeService.generatePost({
          requestId: requestIdFrom(c),
          userId: session.user.id,
          brand,
          bundle,
          post,
          input,
        })
      } catch (error) {
        if (error instanceof CreativeServiceError) {
          throw new ApiRouteError(error.status, error.code, error.message, {
            retryable: error.retryable,
          })
        }
        throw error
      }
      const firstAsset = result.generated[0]?.asset
      if (!firstAsset) {
        const firstFailure = result.failures[0]
        throw new ApiRouteError(
          502,
          firstFailure?.code ?? 'CREATIVE_GENERATION_FAILED',
          firstFailure?.message ?? 'Não foi possível gerar o criativo.',
          { retryable: firstFailure?.retryable ?? true },
        )
      }
      return c.json({
        asset: serializeAsset(firstAsset),
        assets: result.generated.map((item) => serializeAsset(item.asset)),
        results: result.generated.map((item) => ({
          postId: item.postId,
          placement: item.placement,
          aspectRatio: item.aspectRatio,
          includeLogo: item.includeLogo,
          asset: serializeAsset(item.asset),
        })),
        failures: result.failures,
        campaign: await serializeCampaign(result.campaign, assetStore, brand),
      })
    } finally {
      releaseLock()
    }
  })

  app.post('/api/campaigns/:id/creatives', async (c) => {
    if (!repository || !assetStore) {
      throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
    }
    if (!creativeService) {
      throw new ApiRouteError(503, 'OPENAI_NOT_CONFIGURED', 'Configure OPENAI_API_KEY para gerar os criativos.')
    }
    const input = await parseJson(c, bulkCreativeRequestSchema)
    const session = currentSession(c)
    let bundle = await repository.getCampaign(session.user.id, c.req.param('id'))
    if (!bundle) throw new ApiRouteError(404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    const brand = await repository.getBrand(session.user.id, bundle.campaign.brandId)
    if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')

    const requestedPostIds = input.postIds ? new Set(input.postIds) : undefined
    const posts = requestedPostIds
      ? bundle.posts.filter((post) => requestedPostIds.has(post.id))
      : bundle.posts
    if (requestedPostIds && posts.length !== requestedPostIds.size) {
      throw new ApiRouteError(
        404,
        'CAMPAIGN_POST_NOT_FOUND',
        'Uma ou mais publicações não existem nesta campanha.',
      )
    }
    if (posts.length === 0) {
      throw new ApiRouteError(422, 'CAMPAIGN_HAS_NO_POSTS', 'Gere o plano da campanha antes dos criativos.')
    }
    enforceGenerationRateLimit(c)
    const campaignId = bundle.campaign.id
    const originalCampaignAssetIds = [...bundle.assetIds]
    const releaseLocks = acquireCreativeLocks(posts.map(
      (post) => `${session.user.id}:${campaignId}:${post.id}`,
    ))
    if (!releaseLocks) {
      throw new ApiRouteError(
        409,
        'CREATIVE_GENERATION_IN_PROGRESS',
        'Uma das publicações selecionadas já possui geração em andamento.',
        { retryable: true },
      )
    }
    try {
      const generated = [] as Array<{
        postId: string
        placement: string
        aspectRatio: string
        includeLogo: boolean
        asset: ReturnType<typeof serializeAsset>
      }>
      const failures = [] as Array<{
        postId: string
        placement: string
        aspectRatio: string
        code: string
        message: string
        retryable: boolean
      }>
      let skipped = 0
      let remainingCalls = MAX_BULK_CREATIVE_CALLS
      for (const initialPost of posts) {
        const post = bundle.posts.find((candidate) => candidate.id === initialPost.id) ?? initialPost
        let postResult
        try {
          postResult = await creativeService.generatePost({
            requestId: `${requestIdFrom(c)}:${post.id}`,
            userId: session.user.id,
            brand,
            bundle: { ...bundle, assetIds: originalCampaignAssetIds },
            post,
            input: {
              instructions: input.instructions,
              includeLogo: input.includeLogo,
              quality: input.quality,
              format: input.format,
              skipExisting: input.skipExisting ?? true,
            },
            maxCalls: remainingCalls,
          })
        } catch (error) {
          if (error instanceof CreativeServiceError) {
            throw new ApiRouteError(error.status, error.code, error.message, {
              retryable: error.retryable,
            })
          }
          throw error
        }
        remainingCalls = Math.max(0, remainingCalls - postResult.callsAttempted)
        skipped += postResult.skipped
        failures.push(...postResult.failures)
        generated.push(...postResult.generated.map((item) => ({
          postId: item.postId,
          placement: item.placement,
          aspectRatio: item.aspectRatio,
          includeLogo: item.includeLogo,
          asset: serializeAsset(item.asset),
        })))
        bundle = postResult.campaign
      }

      return c.json({
        campaign: await serializeCampaign(bundle, assetStore, brand),
        generated: generated.length,
        skipped,
        failures,
        results: generated,
        callLimit: MAX_BULK_CREATIVE_CALLS,
      })
    } finally {
      releaseLocks()
    }
  })

  app.post(
    '/api/image-generation',
    bodyLimit({
      maxSize: Math.ceil(MAX_TOTAL_IMAGE_BYTES * 1.5),
      onError: (c) => c.json(errorBody(requestIdFrom(c), {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'O envio excede o limite de 72 MB.',
        retryable: false,
      }), 413),
    }),
    async (c) => {
      const requestId = requestIdFrom(c)
      let body: unknown

      try {
        body = await c.req.json()
      } catch {
        return c.json(errorBody(requestId, {
          code: 'INVALID_JSON',
          message: 'Envie um corpo JSON válido.',
          retryable: false,
        }), 400)
      }

      const parsed = imageGenerationRequestSchema.safeParse(body)
      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }))
        const isTooLarge = details.some((issue) => issue.message.includes('limite'))

        return c.json(errorBody(requestId, {
          code: isTooLarge ? 'PAYLOAD_TOO_LARGE' : 'VALIDATION_ERROR',
          message: isTooLarge ? 'As imagens excedem os limites permitidos.' : 'Revise os dados enviados.',
          retryable: false,
          details,
        }), isTooLarge ? 413 : 400)
      }

      if (!options.imageService) {
        return c.json(errorBody(requestId, {
          code: 'OPENAI_NOT_CONFIGURED',
          message: 'Configure OPENAI_API_KEY no servidor para gerar imagens.',
          retryable: false,
        }), 503)
      }

      try {
        const exactLogoRequested = c.req.query('includeLogo') === '1'
        const brandId = c.req.query('brandId')?.trim()
        let generationRequest = parsed.data
        let composition: {
          logo: NonNullable<Awaited<ReturnType<typeof selectBrandLogo>>>
          preset: CampaignPlacementPreset
        } | undefined

        if (exactLogoRequested) {
          if (!brandId || brandId.length > 128) {
            throw new ApiRouteError(
              400,
              'BRAND_ID_REQUIRED',
              'Informe uma marca válida para aplicar a logo oficial.',
            )
          }
          if (!repository || !assetStore) {
            throw new ApiRouteError(503, 'DATABASE_NOT_CONFIGURED', 'O banco não está configurado.')
          }
          const session = currentSession(c)
          const brand = await repository.getBrand(session.user.id, brandId)
          if (!brand) throw new ApiRouteError(404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
          const logo = await selectBrandLogo(assetStore, session.user.id, brand.id)
          if (logo) {
            const preset = studioCompositionPreset(parsed.data)
            generationRequest = {
              ...parsed.data,
              prompt: [
                parsed.data.prompt,
                'A logo oficial será aplicada pixel a pixel pelo servidor depois da geração.',
                'NÃO desenhe, simule, escreva, reconstrua, estilize nem invente logo, símbolo da marca ou marca d’água.',
                safeAreaInstruction(preset),
              ].join('\n\n'),
            }
            delete generationRequest.compiledPrompt
            composition = { logo, preset }
          }
        }

        enforceGenerationRateLimit(c)
        const result = await options.imageService.generate(generationRequest, requestId)
        if (!composition) return c.json(result)
        const generatedContent = Buffer.from(result.imageBase64, 'base64')
        const composed = await composeCreative({
          generatedContent,
          logo: composition.logo,
          preset: composition.preset,
          outputFormat: generationRequest.output.format,
        })
        return c.json({
          ...result,
          imageBase64: Buffer.from(composed.content).toString('base64'),
          width: composed.width,
          height: composed.height,
          format: outputFormatLabel(generationRequest.output.format),
        })
      } catch (error) {
        if (error instanceof ApiRouteError) throw error
        const descriptor = describeError(error)
        console.error('image-generation failed', {
          requestId,
          providerRequestId: descriptor.providerRequestId,
          code: descriptor.code,
          status: descriptor.status,
        })
        return c.json(errorBody(requestId, descriptor), descriptor.status)
      }
    },
  )

  app.notFound((c) => c.json(errorBody(requestIdFrom(c), {
    code: 'NOT_FOUND',
    message: 'Rota não encontrada.',
    retryable: false,
  }), 404))

  app.onError((error, c) => {
    const requestId = requestIdFrom(c)
    if (error instanceof ApiRouteError) {
      return c.json(errorBody(requestId, {
        code: error.code,
        message: error.message,
        retryable: error.retryable,
        details: error.details,
      }), error.status)
    }
    if (error instanceof AuthServiceError) {
      return c.json(errorBody(requestId, {
        code: error.code,
        message: error.message,
        retryable: false,
      }), error.status)
    }
    if (error instanceof AssetValidationError) {
      const status = error.code === 'ASSET_TOO_LARGE' ? 413 : 415
      return c.json(errorBody(requestId, {
        code: error.code,
        message: error.message,
        retryable: false,
      }), status)
    }
    console.error('unhandled api error', { requestId, error })
    return c.json(errorBody(requestId, {
      code: 'INTERNAL_ERROR',
      message: 'Erro interno no servidor.',
      retryable: false,
    }), 500)
  })

  return app
}
