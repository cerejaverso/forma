import type {
  BastidorItem,
  BastidorStatus,
  BrandAestheticGuide,
  BrandAestheticGuideUpsert,
  BrandProfile,
  BrandProfileDraft,
  BrandProfileEvidenceSample,
  BrandProfileStatus,
  CampaignCreateRequest,
  ContentFormat,
  ContentFunction,
  ContentMixSnapshot,
  ContentPiece,
  CreativeTestCell,
  CreativeTestCellUpsert,
  EditorialSlot,
  EditorialSlotUpsert,
  FormaCampaignLifecycle,
  GridPreview,
  HookLibraryItem,
  HookLibraryUpsert,
  IgAudit,
  IgAuditDraft,
  IgAuditStatus,
  MarketingSkillId,
  MarketingSkillMeta,
  MarketingSkillRunResponse,
  MetaConnectedAssets,
  MetaConnectScope,
  MetaConnection,
  MetaInsightRow,
  MetaInsightSyncResult,
  CompetitorAdSnapshot,
  BusinessDiscoverySnapshot,
  NextContentIdea,
  PersonaClaim,
  PersonaMap,
  ReelScriptRecord,
  StoryScreen,
} from '@forma/contracts'
import type {
  ApiList,
  Asset,
  Brand,
  BrandInput,
  BrandResearchReport,
  BrandResearchSnapshot,
  BrandResearchStreamEvent,
  Campaign,
  CampaignPost,
  GenerationAspectRatio,
  User,
  UserRole,
  AdminOverview,
  AdminUserSummary,
} from './types'

export type ApiErrorDetail = {
  path: string
  message: string
}

type ApiErrorBody = {
  error?: string | { message?: string; details?: ApiErrorDetail[] }
  message?: string
  details?: ApiErrorDetail[]
}

export class ApiError extends Error {
  status: number
  details?: ApiErrorDetail[]

  constructor(message: string, status: number, details?: ApiErrorDetail[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export class StreamDisconnectedError extends Error {
  readonly code = 'STREAM_DISCONNECTED'

  constructor(message = 'A conexão ao vivo caiu, mas a pesquisa pode continuar em segundo plano.') {
    super(message)
    this.name = 'StreamDisconnectedError'
  }
}

/** Body for POST /api/campaigns/:id/lifecycle/measured-profile-update */
export type MeasuredProfileUpdateInput = {
  measuredAt?: string
  source?: 'manual' | 'meta_insights'
  metrics?: {
    impressions?: number
    reach?: number
    clicks?: number
    spend?: number
    ctr?: number
    conversions?: number
  }
  observations?: string[]
  patternsObserved?: string[]
  evidenceId?: string
  /** Persist as new provisional Brand Profile version (explicit apply). */
  persist?: boolean
}

/** Proposal response — `persisted` true when `persist:true` saved a provisional version. */
export type MeasuredProfileUpdateResult = {
  campaignId: string
  brandId: string
  lifecycle: FormaCampaignLifecycle
  persisted: boolean
  profile?: BrandProfile
  proposal: {
    proposedStatus: Extract<BrandProfileStatus, 'provisional'>
    previousVersion: number
    nextVersion: number
    previousProfileStatus: BrandProfileStatus
    proposedEvidence: BrandProfileEvidenceSample[]
    mergedEvidence: BrandProfileEvidenceSample[]
    repertoireNotesDraft: string
    notes: string[]
    evidenceDiff: {
      addedIds: string[]
      updatedIds: string[]
      preservedIds: string[]
    }
    draftPatch: {
      brandId: string
      evidenceSamples: BrandProfileEvidenceSample[]
      repertoireNotes: string
    }
  }
}

export function isStreamDisconnectedError(error: unknown): error is StreamDisconnectedError {
  return error instanceof StreamDisconnectedError
}

async function errorForResponse(response: Response) {
  let body: ApiErrorBody | undefined
  try {
    body = await response.json() as ApiErrorBody
  } catch {
    body = undefined
  }
  const nested = typeof body?.error === 'object' ? body.error : undefined
  const nestedMessage = nested?.message
  const flatMessage = typeof body?.error === 'string' ? body.error : undefined
  const details = nested?.details ?? body?.details
  return new ApiError(
    body?.message ?? nestedMessage ?? flatMessage ?? 'Não foi possível concluir esta ação.',
    response.status,
    details,
  )
}

async function request<T>(path: string, options: RequestInit = {}) {
  const method = options.method?.toUpperCase() ?? 'GET'
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (method !== 'GET' && method !== 'HEAD') headers.set('X-Forma-CSRF', '1')

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (!response.ok) {
    throw await errorForResponse(response)
  }

  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

function unwrap<T>(value: T | { data?: T; item?: T; brand?: T; asset?: T; campaign?: T }) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const wrapped = value as { data?: T; item?: T; brand?: T; asset?: T; campaign?: T }
    return wrapped.data ?? wrapped.item ?? wrapped.brand ?? wrapped.asset ?? wrapped.campaign ?? value as T
  }
  return value as T
}

function unwrapList<T>(value: ApiList<T> | { brands?: T[]; campaigns?: T[]; assets?: T[] }) {
  if (Array.isArray(value)) return value
  const wrapped = value as { items?: T[]; data?: T[]; brands?: T[]; campaigns?: T[]; assets?: T[] }
  return wrapped.items ?? wrapped.data ?? wrapped.brands ?? wrapped.campaigns ?? wrapped.assets ?? []
}

function asUser(user: User): User {
  return {
    ...user,
    role: user.role === 'admin' ? 'admin' : 'user',
  }
}

async function researchBrandStream(
  id: string,
  onEvent: (event: BrandResearchStreamEvent) => void,
  signal?: AbortSignal,
): Promise<BrandResearchSnapshot> {
  let response: Response
  try {
    response = await fetch(`/api/brands/${id}/research/stream`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'text/event-stream' },
      signal,
    })
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      throw new StreamDisconnectedError()
    }
    throw error
  }

  if (!response.ok) throw await errorForResponse(response)
  if (!response.body) {
    throw new ApiError('A conexão de pesquisa não retornou um stream.', 502)
  }

  const state: {
    completed: BrandResearchSnapshot | null
    streamError: string | null
  } = { completed: null, streamError: null }

  try {
    await readSseJsonStream(response.body, (event) => {
      onEvent(event)
      if (event.type === 'report.completed') state.completed = event.data.research
      if (event.type === 'research.failed') state.streamError = event.data.message
    })
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      throw new StreamDisconnectedError()
    }
    throw error
  }

  if (state.completed) return state.completed
  if (state.streamError) throw new ApiError(state.streamError, 502)
  // Client/tunnel drop without a terminal event: server may still finalize.
  throw new StreamDisconnectedError()
}

async function readSseJsonStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: BrandResearchStreamEvent) => void,
) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let separator = buffer.indexOf('\n\n')
    while (separator >= 0) {
      const frame = buffer.slice(0, separator)
      buffer = buffer.slice(separator + 2)
      const data = frame
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).replace(/^ /, ''))
        .join('\n')
      if (data) {
        try {
          onEvent(JSON.parse(data) as BrandResearchStreamEvent)
        } catch {
          // ignore malformed frames
        }
      }
      separator = buffer.indexOf('\n\n')
    }
  }
}

export const marketingApi = {
  async me(): Promise<User | null> {
    const result = await request<User | { user?: User }>('/api/auth/me')
    if ('user' in result) return result.user ? asUser(result.user) : null
    return asUser(result as User)
  },

  async login(input: { email: string; password: string }) {
    const result = await request<User | { user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return asUser('user' in result ? result.user : result)
  },

  async register(input: { name: string; email: string; password: string }) {
    const result = await request<User | { user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return asUser('user' in result ? result.user : result)
  },

  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),

  async brands() {
    return unwrapList(await request<ApiList<Brand> | { brands?: Brand[] }>('/api/brands'))
  },

  async brand(id: string) {
    return unwrap(await request<Brand | { data?: Brand; item?: Brand; brand?: Brand }>(`/api/brands/${id}`))
  },

  async createBrand(input: BrandInput) {
    return unwrap(await request<Brand | { data?: Brand; item?: Brand; brand?: Brand }>('/api/brands', {
      method: 'POST',
      body: JSON.stringify(input),
    }))
  },

  async updateBrand(id: string, input: BrandInput) {
    return unwrap(await request<Brand | { data?: Brand; item?: Brand; brand?: Brand }>(`/api/brands/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }))
  },

  async brandResearch(id: string) {
    const value = await request<{ research: BrandResearchSnapshot }>(`/api/brands/${id}/research`)
    return value.research
  },

  async researchBrand(id: string) {
    const value = await request<{ research: BrandResearchSnapshot }>(`/api/brands/${id}/research`, {
      method: 'POST',
    })
    return value.research
  },

  researchBrandStream,

  async updateBrandResearch(id: string, expectedRevision: number, report: BrandResearchReport) {
    const value = await request<{ research: BrandResearchSnapshot }>(`/api/brands/${id}/research`, {
      method: 'PATCH',
      body: JSON.stringify({ expectedRevision, report }),
    })
    return value.research
  },

  async approveBrandResearch(id: string, expectedRevision: number, report?: BrandResearchReport) {
    const value = await request<{ research: BrandResearchSnapshot }>(`/api/brands/${id}/research/approve`, {
      method: 'POST',
      body: JSON.stringify({ expectedRevision, ...(report ? { report } : {}) }),
    })
    return value.research
  },

  async assets(brandId: string) {
    return unwrapList(await request<ApiList<Asset> | { assets?: Asset[] }>(`/api/brands/${brandId}/assets`))
  },

  async createAsset(brandId: string, input: Omit<Asset, 'id' | 'brandId' | 'createdAt'>) {
    return unwrap(await request<Asset | { data?: Asset; item?: Asset; asset?: Asset }>(`/api/brands/${brandId}/assets`, {
      method: 'POST',
      body: JSON.stringify(input),
    }))
  },

  async updateAsset(id: string, input: { name?: string; notes?: string; kind?: 'logo' | 'logo-variation' }) {
    return unwrap(await request<Asset | { data?: Asset; item?: Asset; asset?: Asset }>(`/api/assets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }))
  },

  async describeAssetImage(input: { dataUrl: string; brandName?: string }) {
    const value = await request<{ description: string }>('/api/assets/describe', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value.description
  },

  async describeAsset(id: string, brandName?: string) {
    const value = await request<{ description: string }>(`/api/assets/${id}/describe`, {
      method: 'POST',
      body: JSON.stringify(brandName ? { brandName } : {}),
    })
    return value.description
  },

  deleteAsset: (id: string) => request<void>(`/api/assets/${id}`, { method: 'DELETE' }),

  async campaigns() {
    return unwrapList(await request<ApiList<Campaign> | { campaigns?: Campaign[] }>('/api/campaigns'))
  },

  async campaign(id: string) {
    return unwrap<Campaign>(await request<Campaign | { data?: Campaign; item?: Campaign; campaign?: Campaign }>(`/api/campaigns/${id}`))
  },

  async createCampaign(input: CampaignCreateRequest) {
    return unwrap<Campaign>(await request<Campaign | { data?: Campaign; item?: Campaign; campaign?: Campaign }>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(input),
    }))
  },

  /** Avança um passo no ciclo Forma: draft → exported → published → measured. */
  async advanceCampaignLifecycle(id: string, to: Exclude<FormaCampaignLifecycle, 'draft'>) {
    return request<{
      campaignId: string
      from: FormaCampaignLifecycle
      to: FormaCampaignLifecycle
      lifecycle: FormaCampaignLifecycle
    }>(`/api/campaigns/${id}/lifecycle`, {
      method: 'PATCH',
      body: JSON.stringify({ to }),
    })
  },

  async generateCampaign(id: string) {
    const value = await request<Campaign | { campaign?: Campaign; data?: Campaign }>(`/api/campaigns/${id}/generate`, {
      method: 'POST',
    })
    if ('campaign' in value && value.campaign) return value.campaign
    return unwrap<Campaign>(value)
  },

  async createPostFromPiece(campaignId: string, pieceId: string, options?: {
    channel?: string
    publishAt?: string
  }) {
    return request<{
      post: CampaignPost
      campaign?: Campaign
      piece: ContentPiece
    }>(`/api/campaigns/${campaignId}/posts/from-piece`, {
      method: 'POST',
      body: JSON.stringify({ pieceId, ...options }),
    })
  },

  async measuredNextContent(campaignId: string, input: {
    source?: 'manual' | 'meta_insights'
    metrics?: {
      impressions?: number
      reach?: number
      clicks?: number
      ctr?: number
      conversions?: number
    }
    observations?: string[]
    patternsObserved?: string[]
  } = {}) {
    return request<{
      campaignId: string
      brandId: string
      ideas: NextContentIdea[]
    }>(`/api/campaigns/${campaignId}/lifecycle/measured-next-content`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  async generatePostCreative(campaignId: string, postId: string, input: {
    aspectRatio?: GenerationAspectRatio
    placement?: string
    includeLogo?: boolean
    instructions?: string
  } = {}) {
    const value = await request<{ campaign?: Campaign; data?: Campaign; asset?: Asset } | Campaign>(`/api/campaigns/${campaignId}/posts/${postId}/creative`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    const wrapped = value as { campaign?: Campaign; asset?: Asset }
    return {
      campaign: wrapped.campaign ?? unwrap<Campaign>(value),
      asset: wrapped.asset,
    }
  },

  async generateCampaignCreatives(campaignId: string, input: {
    postIds?: string[]
    skipExisting?: boolean
    includeLogo?: boolean
    instructions?: string
  } = {}) {
    const value = await request<{
      campaign?: Campaign
      data?: Campaign
      generated?: number | unknown[]
      skipped?: number | unknown[]
      failures?: Array<{ postId?: string; message?: string }>
    } | Campaign>(`/api/campaigns/${campaignId}/creatives`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    const wrapped = value as {
      campaign?: Campaign
      generated?: number | unknown[]
      skipped?: number | unknown[]
      failures?: Array<{ postId?: string; message?: string }>
    }
    return {
      campaign: wrapped.campaign ?? unwrap<Campaign>(value),
      generated: Array.isArray(wrapped.generated) ? wrapped.generated.length : wrapped.generated ?? 0,
      skipped: Array.isArray(wrapped.skipped) ? wrapped.skipped.length : wrapped.skipped ?? 0,
      failures: wrapped.failures ?? [],
    }
  },

  async adminOverview() {
    const value = await request<{ overview: AdminOverview }>('/api/admin/overview')
    return value.overview
  },

  async adminUsers() {
    const value = await request<{ users: AdminUserSummary[] }>('/api/admin/users')
    return value.users
  },

  async adminSetRole(userId: string, role: UserRole) {
    const value = await request<{ user: User }>(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    })
    return value.user
  },

  async brandProfile(brandId: string) {
    const value = await request<{ profile: BrandProfile | null }>(`/api/brands/${brandId}/profile`)
    return value.profile
  },

  async upsertBrandProfile(brandId: string, draft: Omit<BrandProfileDraft, 'brandId'>) {
    const value = await request<{ profile: BrandProfile }>(`/api/brands/${brandId}/profile`, {
      method: 'PUT',
      body: JSON.stringify(draft),
    })
    return value.profile
  },

  async validateBrandProfile(brandId: string) {
    const value = await request<{ profile: BrandProfile }>(`/api/brands/${brandId}/profile/validate`, {
      method: 'POST',
    })
    return value.profile
  },

  async listBrandProfileVersions(brandId: string) {
    const value = await request<{
      versions: Array<{
        brandId: string
        version: number
        status: BrandProfile['status']
        archivedAt: string
        current: boolean
      }>
    }>(`/api/brands/${brandId}/profile/versions`)
    return value.versions
  },

  async getBrandProfileVersion(brandId: string, version: number) {
    const value = await request<{ profile: BrandProfile }>(
      `/api/brands/${brandId}/profile/versions/${version}`,
    )
    return value.profile
  },

  async brandProfileDiff(brandId: string, from: number, to: number) {
    const params = new URLSearchParams({ from: String(from), to: String(to) })
    const value = await request<{
      diff: {
        fromVersion: number
        toVersion: number
        changes: Array<{ path: string; before: string | null; after: string | null }>
      }
    }>(`/api/brands/${brandId}/profile/diff?${params}`)
    return value.diff
  },

  async metaConnection(brandId: string) {
    try {
      const value = await request<{ connection: MetaConnection }>(`/api/brands/${brandId}/meta/connection`)
      return value.connection
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  },

  async startMetaOAuth(brandId: string, input: { scopes?: MetaConnectScope[]; redirectUri?: string } = {}) {
    return request<{
      state: string
      scopes: MetaConnectScope[]
      authorizationUrl: string
      connection: MetaConnection
      expiresAt?: string
    }>(`/api/brands/${brandId}/meta/oauth/start`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  async completeMetaOAuth(brandId: string, input: {
    state: string
    code?: string
    accessToken?: string
    redirectUri?: string
    assets?: MetaConnectedAssets
    scopes?: MetaConnectScope[]
  }) {
    const value = await request<{
      connection: MetaConnection
      enrichment?: {
        applied: string[]
        llmUsed: boolean
        auditId?: string
        profileId?: string
      } | null
    }>(`/api/brands/${brandId}/meta/oauth/complete`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value
  },

  async enrichBrandFromMeta(brandId: string) {
    return request<{
      brand: Brand
      profile: unknown
      audit: IgAudit | null
      applied: string[]
      llmUsed: boolean
      presence: {
        igUsername: string | null
        followersCount: number | null
        mediaCount: number | null
        pageName: string | null
        pageFans: number | null
        biography: string | null
        website: string | null
      }
    }>(`/api/brands/${brandId}/meta/enrich`, {
      method: 'POST',
    })
  },

  async disconnectMeta(brandId: string) {
    const value = await request<{ connection: MetaConnection }>(`/api/brands/${brandId}/meta/connection`, {
      method: 'DELETE',
    })
    return value.connection
  },

  async metaInsights(brandId: string, query: { dateStart?: string; dateStop?: string } = {}) {
    const params = new URLSearchParams()
    if (query.dateStart) params.set('dateStart', query.dateStart)
    if (query.dateStop) params.set('dateStop', query.dateStop)
    const qs = params.toString()
    try {
      const value = await request<{ connectionId: string; rows: MetaInsightRow[] }>(
        `/api/brands/${brandId}/meta/insights${qs ? `?${qs}` : ''}`,
      )
      return value
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  },

  async syncMetaInsights(
    brandId: string,
    input: { dateStart: string; dateStop: string; level?: 'account' | 'campaign' | 'adset' | 'ad' },
  ) {
    const value = await request<MetaInsightSyncResult>(`/api/brands/${brandId}/meta/insights/sync`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value
  },

  async syncIgInsights(
    brandId: string,
    input: { dateStart: string; dateStop: string },
  ) {
    const value = await request<MetaInsightSyncResult>(`/api/brands/${brandId}/meta/ig-insights/sync`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value
  },

  async fetchBusinessDiscovery(brandId: string, username: string) {
    const value = await request<{ snapshot: BusinessDiscoverySnapshot }>(
      `/api/brands/${brandId}/meta/business-discovery`,
      {
        method: 'POST',
        body: JSON.stringify({ username }),
      },
    )
    return value.snapshot
  },

  async listBusinessDiscovery(brandId: string) {
    const value = await request<{ snapshots: BusinessDiscoverySnapshot[] }>(
      `/api/brands/${brandId}/meta/business-discovery`,
    )
    return value.snapshots
  },

  async listCompetitorAds(brandId: string) {
    const value = await request<{ ads: CompetitorAdSnapshot[] }>(`/api/brands/${brandId}/meta/competitor-ads`)
    return value.ads
  },

  async importCompetitorAd(brandId: string, input: {
    competitorName: string
    url?: string
    snapshotUrl?: string
    bodies?: string[]
    platforms?: string[]
    pageId?: string
    adArchiveId?: string
    notes?: string
    country?: string
    active?: boolean
  }) {
    const value = await request<{ ad: CompetitorAdSnapshot }>(`/api/brands/${brandId}/meta/competitor-ads/import`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value.ad
  },

  async deleteCompetitorAd(brandId: string, adId: string) {
    await request<{ deleted: boolean; id: string }>(`/api/brands/${brandId}/meta/competitor-ads/${adId}`, {
      method: 'DELETE',
    })
  },

  async searchAdsLibrary(brandId: string, input: {
    pageIds: string[]
    countries: string[]
    competitorName: string
  }) {
    const value = await request<{ ads: CompetitorAdSnapshot[]; imported: number }>(
      `/api/brands/${brandId}/meta/competitor-ads/ads-library/search`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    )
    return value
  },

  async listPersonas(brandId: string) {
    const value = await request<{ personas: PersonaMap[] }>(`/api/brands/${brandId}/personas`)
    return value.personas
  },

  async createPersona(brandId: string, input: {
    name: string
    summary: string
    context?: PersonaClaim[]
    problems?: PersonaClaim[]
    desires?: PersonaClaim[]
    objections?: PersonaClaim[]
    buyingBehavior?: PersonaClaim[]
    languageNotes?: PersonaClaim[]
    researchSegmentIds?: string[]
    centralMessage?: string
  }) {
    const value = await request<{ persona: PersonaMap }>(`/api/brands/${brandId}/personas`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value.persona
  },

  async listBastidores(brandId: string, status?: BastidorStatus) {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    const qs = params.toString()
    const value = await request<{ bastidores: BastidorItem[] }>(
      `/api/brands/${brandId}/bastidores${qs ? `?${qs}` : ''}`,
    )
    return value.bastidores
  },

  async createBastidor(brandId: string, input: {
    category: BastidorItem['category']
    scene: string
    whyItMatters?: string
    detailsToCapture?: string[]
    exposureLimit?: string
  }) {
    const value = await request<{ bastidor: BastidorItem }>(`/api/brands/${brandId}/bastidores`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value.bastidor
  },

  async updateBastidorStatus(brandId: string, bastidorId: string, status: BastidorStatus) {
    const value = await request<{ bastidor: BastidorItem }>(
      `/api/brands/${brandId}/bastidores/${bastidorId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    )
    return value.bastidor
  },

  async listContentPieces(brandId: string, argumentId?: string) {
    const params = new URLSearchParams()
    if (argumentId) params.set('argumentId', argumentId)
    const qs = params.toString()
    const value = await request<{ pieces: ContentPiece[] }>(
      `/api/brands/${brandId}/content-pieces${qs ? `?${qs}` : ''}`,
    )
    return value.pieces
  },

  async createContentPiece(brandId: string, input: {
    argumentId: string
    format: ContentFormat
    function: ContentFunction
    title: string
    body: string
    screens?: StoryScreen[]
    cta?: string
    nextStepLegitimate?: boolean
    visualDirection?: string
    sourceBastidorId?: string
    sourcePersonaId?: string
  }) {
    const value = await request<{ piece: ContentPiece }>(`/api/brands/${brandId}/content-pieces`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value.piece
  },

  async adaptContentPieces(brandId: string, input: {
    argumentId: string
    argument: string
    function: ContentFunction
    sourceBastidorId?: string
    sourcePersonaId?: string
  }) {
    const value = await request<{ pieces: ContentPiece[] }>(
      `/api/brands/${brandId}/content-pieces/adapt`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    )
    return value.pieces
  },

  async listIgAudits(brandId: string, status?: IgAuditStatus) {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    const qs = params.toString()
    const value = await request<{ audits: IgAudit[] }>(
      `/api/brands/${brandId}/ig-audits${qs ? `?${qs}` : ''}`,
    )
    return value.audits
  },

  async createIgAudit(brandId: string, input: IgAuditDraft) {
    const value = await request<{ audit: IgAudit }>(`/api/brands/${brandId}/ig-audits`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return value.audit
  },

  async seedIgAuditFromGraph(brandId: string) {
    const value = await request<{ audit: IgAudit }>(`/api/brands/${brandId}/ig-audits/from-graph`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    return value.audit
  },

  async getIgAudit(brandId: string, auditId: string) {
    const value = await request<{ audit: IgAudit }>(`/api/brands/${brandId}/ig-audits/${auditId}`)
    return value.audit
  },

  async updateIgAudit(brandId: string, auditId: string, input: Omit<IgAuditDraft, 'id'>) {
    const value = await request<{ audit: IgAudit }>(`/api/brands/${brandId}/ig-audits/${auditId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    })
    return value.audit
  },

  async deleteIgAudit(brandId: string, auditId: string) {
    await request<{ ok: true }>(`/api/brands/${brandId}/ig-audits/${auditId}`, {
      method: 'DELETE',
    })
  },

  /** Proposal only — does not write Brand Profile until the client upserts after review. */
  async measuredProfileUpdate(campaignId: string, input: MeasuredProfileUpdateInput = {}) {
    return request<MeasuredProfileUpdateResult>(
      `/api/campaigns/${campaignId}/lifecycle/measured-profile-update`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    )
  },

  // --- Marketing skills + content surfaces ---------------------------------

  async listMarketingSkills(brandId: string) {
    const value = await request<{
      skills: Array<MarketingSkillMeta & { missingRequires: string[] }>
    }>(`/api/brands/${brandId}/marketing-skills`)
    return value.skills
  },

  async runMarketingSkill(
    brandId: string,
    skillId: MarketingSkillId,
    input: Record<string, unknown> = {},
    options?: { voiceIntent?: 'draft' | 'final'; allowProvisionalVoice?: boolean },
  ) {
    return request<MarketingSkillRunResponse>(`/api/brands/${brandId}/marketing-skills/${skillId}/run`, {
      method: 'POST',
      body: JSON.stringify({
        skillId,
        input,
        voiceIntent: options?.voiceIntent ?? 'draft',
        allowProvisionalVoice: options?.allowProvisionalVoice,
      }),
    })
  },

  async applyIgContentPlan(brandId: string, plan: unknown, startDate?: string) {
    return request<{ slots: EditorialSlot[] }>(
      `/api/brands/${brandId}/marketing-skills/apply/ig-content-plan`,
      {
        method: 'POST',
        body: JSON.stringify({ plan, startDate }),
      },
    )
  },

  async applyCreativeTestMatrix(brandId: string, cells: unknown[], campaignId?: string) {
    return request<{ cells: CreativeTestCell[] }>(
      `/api/brands/${brandId}/marketing-skills/apply/creative-test-matrix`,
      {
        method: 'POST',
        body: JSON.stringify({ cells, campaignId }),
      },
    )
  },

  async applyInsightsNextContent(brandId: string, output: unknown) {
    return request<{ ideas: NextContentIdea[] }>(
      `/api/brands/${brandId}/marketing-skills/apply/insights-next-content`,
      {
        method: 'POST',
        body: JSON.stringify({ output }),
      },
    )
  },

  async applyReelScript(
    brandId: string,
    output: unknown,
    options?: { exportToStudio?: boolean },
  ) {
    return request<{ script: ReelScriptRecord; pieceId?: string }>(
      `/api/brands/${brandId}/marketing-skills/apply/reel-script`,
      {
        method: 'POST',
        body: JSON.stringify({
          output,
          exportToStudio: options?.exportToStudio,
        }),
      },
    )
  },

  async applyCarouselNarrative(brandId: string, output: unknown) {
    return request<{ piece: ContentPiece }>(
      `/api/brands/${brandId}/marketing-skills/apply/carousel-narrative`,
      {
        method: 'POST',
        body: JSON.stringify({ output }),
      },
    )
  },

  async applyNextContentToCalendar(brandId: string, ideaIds?: string[], startDate?: string) {
    return request<{ slots: EditorialSlot[] }>(
      `/api/brands/${brandId}/marketing-skills/apply/next-content-to-calendar`,
      {
        method: 'POST',
        body: JSON.stringify({ ideaIds, startDate }),
      },
    )
  },

  async listEditorialSlots(brandId: string, from?: string, to?: string) {
    const params = new URLSearchParams()
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const qs = params.toString()
    const value = await request<{ slots: EditorialSlot[] }>(
      `/api/brands/${brandId}/editorial-calendar${qs ? `?${qs}` : ''}`,
    )
    return value.slots
  },

  async upsertEditorialSlot(brandId: string, input: EditorialSlotUpsert) {
    const value = await request<{ slot: EditorialSlot }>(
      `/api/brands/${brandId}/editorial-calendar/slots`,
      { method: 'PUT', body: JSON.stringify(input) },
    )
    return value.slot
  },

  async deleteEditorialSlot(brandId: string, slotId: string) {
    await request<{ ok: true }>(`/api/brands/${brandId}/editorial-calendar/slots/${slotId}`, {
      method: 'DELETE',
    })
  },

  async getContentMix(brandId: string, windowDays = 30) {
    const value = await request<{ mix: ContentMixSnapshot }>(
      `/api/brands/${brandId}/content-mix?windowDays=${windowDays}`,
    )
    return value.mix
  },

  async getAestheticGuide(brandId: string) {
    const value = await request<{ guide: BrandAestheticGuide | null }>(
      `/api/brands/${brandId}/aesthetic-guide`,
    )
    return value.guide
  },

  async upsertAestheticGuide(brandId: string, input: BrandAestheticGuideUpsert) {
    const value = await request<{ guide: BrandAestheticGuide }>(
      `/api/brands/${brandId}/aesthetic-guide`,
      { method: 'PUT', body: JSON.stringify(input) },
    )
    return value.guide
  },

  async getGridPreview(brandId: string) {
    const value = await request<{ grid: GridPreview }>(`/api/brands/${brandId}/grid-preview`)
    return value.grid
  },

  async listHooks(brandId: string) {
    const value = await request<{ hooks: HookLibraryItem[] }>(`/api/brands/${brandId}/hooks`)
    return value.hooks
  },

  async upsertHook(brandId: string, input: HookLibraryUpsert) {
    const value = await request<{ hook: HookLibraryItem }>(`/api/brands/${brandId}/hooks`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
    return value.hook
  },

  async deleteHook(brandId: string, hookId: string) {
    await request<{ ok: true }>(`/api/brands/${brandId}/hooks/${hookId}`, { method: 'DELETE' })
  },

  async listReelScripts(brandId: string) {
    const value = await request<{ scripts: ReelScriptRecord[] }>(
      `/api/brands/${brandId}/reel-scripts`,
    )
    return value.scripts
  },

  async listCreativeTests(brandId: string) {
    const value = await request<{ cells: CreativeTestCell[] }>(
      `/api/brands/${brandId}/creative-tests`,
    )
    return value.cells
  },

  async upsertCreativeTest(brandId: string, input: CreativeTestCellUpsert) {
    const value = await request<{ cell: CreativeTestCell }>(
      `/api/brands/${brandId}/creative-tests`,
      { method: 'PUT', body: JSON.stringify(input) },
    )
    return value.cell
  },

  async patchCreativeTest(brandId: string, cellId: string, patch: {
    status?: CreativeTestCell['status']
    learning?: string
    winnerCriteria?: string
    isWinner?: boolean
    postId?: string
    creativeAssetId?: string
    priority?: CreativeTestCell['priority']
  }) {
    const value = await request<{ cell: CreativeTestCell }>(
      `/api/brands/${brandId}/creative-tests/${cellId}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    )
    return value.cell
  },

  async listCarousels(brandId: string) {
    const value = await request<{ carousels: import('@forma/contracts').CarouselNarrativeRecord[] }>(
      `/api/brands/${brandId}/carousels`,
    )
    return value.carousels
  },

  async addCarouselLearning(brandId: string, carouselId: string, input: {
    note: string
    metricHint?: string
    source?: 'manual' | 'measured' | 'creative_test'
  }) {
    const value = await request<{ narrative: import('@forma/contracts').CarouselNarrativeRecord }>(
      `/api/brands/${brandId}/carousels/${carouselId}/learnings`,
      { method: 'POST', body: JSON.stringify(input) },
    )
    return value.narrative
  },

  async promptCoach(brandId: string, input: {
    briefing: string
    goal?: string
    constraints?: string[]
  }) {
    return request<{ coach: import('@forma/contracts').PromptCoachOutput }>(
      `/api/brands/${brandId}/prompt-coach`,
      { method: 'POST', body: JSON.stringify(input) },
    )
  },

  async craftImageBrief(brandId: string, input: {
    direction: string
    format?: ContentFormat
    aspectRatio?: string
  }) {
    return request<MarketingSkillRunResponse>(
      `/api/brands/${brandId}/craft-image-brief`,
      { method: 'POST', body: JSON.stringify(input) },
    )
  },

  async listNextContent(brandId: string) {
    const value = await request<{ ideas: NextContentIdea[] }>(
      `/api/brands/${brandId}/next-content`,
    )
    return value.ideas
  },

  async patchNextContent(brandId: string, ideaId: string, status: NextContentIdea['status']) {
    const value = await request<{ idea: NextContentIdea }>(
      `/api/brands/${brandId}/next-content/${ideaId}`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
    )
    return value.idea
  },
}

const GENERIC_VALIDATION = 'Revise os dados enviados.'

const FRIENDLY_ERRORS: Record<string, string> = {
  'Claim supported exige evidenceNote.': 'Não deu para montar as personas agora. Tente sugerir de novo ou adicione uma manualmente.',
  'Uma afirmação comprovada precisa da nota de evidência.': 'Não deu para montar as personas agora. Tente sugerir de novo ou adicione uma manualmente.',
}

export function toMessage(error: unknown) {
  if (error instanceof ApiError && error.details?.length) {
    const specific = error.details.map((detail) => detail.message?.trim()).filter(Boolean)
    if (specific.length === 1) return specific[0]
    if (specific.length > 1 && (!error.message || error.message === GENERIC_VALIDATION)) {
      return specific[0]
    }
  }
  const raw = error instanceof Error ? error.message : ''
  if (raw && FRIENDLY_ERRORS[raw]) return FRIENDLY_ERRORS[raw]
  return raw || 'Algo saiu do ritmo. Tente novamente.'
}
