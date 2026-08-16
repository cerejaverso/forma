import { randomUUID } from 'node:crypto'
import type { InStatement, Row } from '@libsql/client'
import {
  brandResearchReportSchema,
  brandResearchReviewStatusSchema,
  brandResearchStatusSchema,
  formaCampaignLifecycleSchema,
  type BrandResearchReport,
  type BrandResearchSnapshot,
  type CampaignPlacement,
  type CampaignResourceRole,
  type FormaCampaignLifecycle,
  type GenerationAspectRatio,
} from '@forma/contracts'
import type { Database } from './database.js'
import { parseJson, rowNullableString, rowNumber, rowString } from './database.js'

export type BrandRecord = {
  id: string
  userId: string
  name: string
  website: string
  description: string
  socialLinks: string[]
  industry: string
  audience: string
  offer: string
  voice: string
  differentiators: string
  proofPoints: string
  visualStyle: string
  guardrails: string
  preferredTerms: string[]
  forbiddenTerms: string[]
  country: string
  language: string
  timezone: string
  channels: string[]
  defaultCta: string
  palette: string[]
  research: BrandResearchSnapshot
  createdAt: string
  updatedAt: string
}

export type BrandWrite = Omit<
  BrandRecord,
  'id' | 'userId' | 'research' | 'createdAt' | 'updatedAt'
>

export type CampaignRecord = {
  id: string
  userId: string
  brandId: string
  title: string
  theme: string
  objective: string
  offer: string
  channels: string[]
  startDate: string
  endDate: string
  timezone: string
  postsPerWeek: number
  frequency: string
  notes: string
  /** Structured social brief that seeds plan generation. */
  strategyBrief: Record<string, unknown> | null
  status: string
  /** Forma performance lifecycle — orthogonal to `status` (planning). */
  lifecycle: FormaCampaignLifecycle
  engine: string
  summary: string
  bigIdea: string
  audienceInsight: string
  conversionStrategy: string
  cadenceRationale: string
  creativeDirection: string
  contentPillars: string[]
  kpis: string[]
  createdAt: string
  updatedAt: string
}

export type CampaignWrite = Pick<
  CampaignRecord,
  | 'brandId'
  | 'title'
  | 'theme'
  | 'objective'
  | 'offer'
  | 'channels'
  | 'startDate'
  | 'endDate'
  | 'timezone'
  | 'postsPerWeek'
  | 'frequency'
  | 'notes'
> & {
  strategyBrief?: Record<string, unknown> | null
}

export type CampaignPostRecord = {
  id: string
  campaignId: string
  position: number
  publishAt: string
  channel: string
  format: string
  pillar: string
  title: string
  objective: string
  hook: string
  caption: string
  cta: string
  hashtags: string[]
  creativeBrief: string
  assetIds: string[]
  altText: string
  utm: Record<string, string>
  creativeAssetId: string | null
  contentPieceId: string | null
  creativeVariants: CampaignCreativeVariantRecord[]
  createdAt: string
  updatedAt: string
}

export type CampaignCreativeVariantRecord = {
  id: string
  campaignId: string
  postId: string
  placement: CampaignPlacement
  aspectRatio: GenerationAspectRatio
  assetId: string
  includeLogo: boolean
  createdAt: string
  updatedAt: string
}

export type CampaignPlanData = {
  summary: string
  bigIdea: string
  audienceInsight: string
  conversionStrategy: string
  cadenceRationale: string
  creativeDirection: string
  contentPillars: string[]
  kpis: string[]
  posts: Array<Omit<
    CampaignPostRecord,
    | 'id'
    | 'campaignId'
    | 'position'
    | 'creativeAssetId'
    | 'contentPieceId'
    | 'creativeVariants'
    | 'createdAt'
    | 'updatedAt'
  >>
}

export type CampaignBundle = {
  campaign: CampaignRecord
  assetIds: string[]
  resources: CampaignResourceRecord[]
  posts: CampaignPostRecord[]
}

export type CampaignResourceRecord = {
  assetId: string
  role: CampaignResourceRole
  notes: string
}

function brandFromRow(row: Row): BrandRecord {
  const researchReportValue = rowNullableString(row, 'research_report_json')
  const parsedResearchReport = researchReportValue
    ? brandResearchReportSchema.safeParse(parseJson(researchReportValue, null))
    : null
  const parsedResearchStatus = brandResearchStatusSchema.safeParse(rowString(row, 'research_status'))
  const parsedReviewStatus = brandResearchReviewStatusSchema.safeParse(
    rowString(row, 'research_review_status'),
  )
  return {
    id: rowString(row, 'id'),
    userId: rowString(row, 'user_id'),
    name: rowString(row, 'name'),
    website: rowString(row, 'website'),
    description: rowString(row, 'description'),
    socialLinks: parseJson(rowString(row, 'social_links_json'), []),
    industry: rowString(row, 'industry'),
    audience: rowString(row, 'audience'),
    offer: rowString(row, 'offer'),
    voice: rowString(row, 'voice'),
    differentiators: rowString(row, 'differentiators'),
    proofPoints: rowString(row, 'proof_points'),
    visualStyle: rowString(row, 'visual_style'),
    guardrails: rowString(row, 'guardrails'),
    preferredTerms: parseJson(rowString(row, 'preferred_terms_json'), []),
    forbiddenTerms: parseJson(rowString(row, 'forbidden_terms_json'), []),
    country: rowString(row, 'country'),
    language: rowString(row, 'language'),
    timezone: rowString(row, 'timezone'),
    channels: parseJson(rowString(row, 'channels_json'), []),
    defaultCta: rowString(row, 'default_cta'),
    palette: parseJson(rowString(row, 'palette_json'), []),
    research: {
      status: parsedResearchStatus.success ? parsedResearchStatus.data : 'idle',
      report: parsedResearchReport?.success ? parsedResearchReport.data : null,
      error: rowNullableString(row, 'research_error'),
      startedAt: rowNullableString(row, 'research_started_at'),
      generatedAt: rowNullableString(row, 'research_generated_at'),
      revision: rowNumber(row, 'research_revision'),
      reviewStatus: parsedReviewStatus.success ? parsedReviewStatus.data : 'pending',
      reviewedAt: rowNullableString(row, 'research_reviewed_at'),
      editedAt: rowNullableString(row, 'research_edited_at'),
    },
    createdAt: rowString(row, 'created_at'),
    updatedAt: rowString(row, 'updated_at'),
  }
}

function campaignLifecycleFromRow(row: Row): FormaCampaignLifecycle {
  const parsed = formaCampaignLifecycleSchema.safeParse(rowString(row, 'lifecycle') || 'draft')
  return parsed.success ? parsed.data : 'draft'
}

function campaignFromRow(row: Row): CampaignRecord {
  return {
    id: rowString(row, 'id'),
    userId: rowString(row, 'user_id'),
    brandId: rowString(row, 'brand_id'),
    title: rowString(row, 'title'),
    theme: rowString(row, 'theme'),
    objective: rowString(row, 'objective'),
    offer: rowString(row, 'offer'),
    channels: parseJson(rowString(row, 'channels_json'), []),
    startDate: rowString(row, 'start_date'),
    endDate: rowString(row, 'end_date'),
    timezone: rowString(row, 'timezone'),
    postsPerWeek: rowNumber(row, 'posts_per_week'),
    frequency: rowString(row, 'frequency'),
    notes: rowString(row, 'notes'),
    strategyBrief: (() => {
      const raw = rowNullableString(row, 'strategy_brief_json')
      if (!raw) return null
      const parsed = parseJson(raw, null)
      return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
    })(),
    status: rowString(row, 'status'),
    lifecycle: campaignLifecycleFromRow(row),
    engine: rowString(row, 'engine'),
    summary: rowString(row, 'plan_summary'),
    bigIdea: rowString(row, 'big_idea'),
    audienceInsight: rowString(row, 'audience_insight'),
    conversionStrategy: rowString(row, 'conversion_strategy'),
    cadenceRationale: rowString(row, 'cadence_rationale'),
    creativeDirection: rowString(row, 'creative_direction'),
    contentPillars: parseJson(rowString(row, 'content_pillars_json'), []),
    kpis: parseJson(rowString(row, 'kpis_json'), []),
    createdAt: rowString(row, 'created_at'),
    updatedAt: rowString(row, 'updated_at'),
  }
}

function postFromRow(row: Row): CampaignPostRecord {
  return {
    id: rowString(row, 'id'),
    campaignId: rowString(row, 'campaign_id'),
    position: rowNumber(row, 'position'),
    publishAt: rowString(row, 'publish_at'),
    channel: rowString(row, 'channel'),
    format: rowString(row, 'format'),
    pillar: rowString(row, 'pillar'),
    title: rowString(row, 'title'),
    objective: rowString(row, 'objective'),
    hook: rowString(row, 'hook'),
    caption: rowString(row, 'caption'),
    cta: rowString(row, 'cta'),
    hashtags: parseJson(rowString(row, 'hashtags_json'), []),
    creativeBrief: rowString(row, 'creative_brief'),
    assetIds: parseJson(rowString(row, 'asset_ids_json'), []),
    altText: rowString(row, 'alt_text'),
    utm: parseJson(rowString(row, 'utm_json'), {}),
    creativeAssetId: rowNullableString(row, 'creative_asset_id'),
    contentPieceId: rowNullableString(row, 'content_piece_id'),
    creativeVariants: [],
    createdAt: rowString(row, 'created_at'),
    updatedAt: rowString(row, 'updated_at'),
  }
}

function creativeVariantFromRow(row: Row): CampaignCreativeVariantRecord {
  return {
    id: rowString(row, 'id'),
    campaignId: rowString(row, 'campaign_id'),
    postId: rowString(row, 'post_id'),
    placement: rowString(row, 'placement') as CampaignPlacement,
    aspectRatio: rowString(row, 'aspect_ratio') as GenerationAspectRatio,
    assetId: rowString(row, 'asset_id'),
    includeLogo: rowNumber(row, 'include_logo') === 1,
    createdAt: rowString(row, 'created_at'),
    updatedAt: rowString(row, 'updated_at'),
  }
}

const campaignColumns = `id, user_id, brand_id, title, theme, objective, offer,
  channels_json, start_date, end_date, timezone, posts_per_week, frequency, notes,
  strategy_brief_json, status, lifecycle, engine, plan_summary, big_idea, audience_insight,
  conversion_strategy, cadence_rationale, creative_direction, content_pillars_json, kpis_json,
  created_at, updated_at`

const postColumns = `id, campaign_id, position, publish_at, channel, format, pillar,
  title, objective, hook, caption, cta, hashtags_json, creative_brief, asset_ids_json,
  alt_text, utm_json, creative_asset_id, content_piece_id, created_at, updated_at`

const creativeVariantColumns = `id, campaign_id, post_id, placement, aspect_ratio,
  asset_id, include_logo, created_at, updated_at`

export class DomainRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async createBrand(userId: string, input: BrandWrite) {
    const id = randomUUID()
    const now = new Date().toISOString()
    await this.#database.execute({
      sql: `INSERT INTO brands(
        id, user_id, name, website, description, social_links_json, industry, audience, offer, voice,
        differentiators, proof_points, visual_style, guardrails,
        preferred_terms_json, forbidden_terms_json, country, language, timezone,
        channels_json, default_cta, palette_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, userId, input.name, input.website, input.description, JSON.stringify(input.socialLinks),
        input.industry, input.audience, input.offer, input.voice, input.differentiators, input.proofPoints,
        input.visualStyle, input.guardrails, JSON.stringify(input.preferredTerms),
        JSON.stringify(input.forbiddenTerms), input.country, input.language, input.timezone,
        JSON.stringify(input.channels), input.defaultCta, JSON.stringify(input.palette), now, now,
      ],
    })
    const brand = await this.getBrand(userId, id)
    if (!brand) throw new Error('A marca foi criada, mas não pôde ser carregada.')
    return brand
  }

  async listBrands(userId: string) {
    const result = await this.#database.execute({
      sql: 'SELECT * FROM brands WHERE user_id = ? ORDER BY updated_at DESC',
      args: [userId],
    })
    return result.rows.map(brandFromRow)
  }

  async getBrand(userId: string, brandId: string) {
    const result = await this.#database.execute({
      sql: 'SELECT * FROM brands WHERE id = ? AND user_id = ? LIMIT 1',
      args: [brandId, userId],
    })
    const row = result.rows[0]
    return row ? brandFromRow(row) : null
  }

  async updateBrand(userId: string, brandId: string, input: BrandWrite) {
    const now = new Date().toISOString()
    const result = await this.#database.execute({
      sql: `UPDATE brands SET
        name = ?, website = ?, description = ?, social_links_json = ?, industry = ?, audience = ?, offer = ?,
        voice = ?, differentiators = ?, proof_points = ?, visual_style = ?, guardrails = ?,
        preferred_terms_json = ?, forbidden_terms_json = ?, country = ?,
        language = ?, timezone = ?, channels_json = ?, default_cta = ?, palette_json = ?,
        updated_at = ?
        WHERE id = ? AND user_id = ?`,
      args: [
        input.name, input.website, input.description, JSON.stringify(input.socialLinks), input.industry, input.audience,
        input.offer, input.voice, input.differentiators, input.proofPoints,
        input.visualStyle, input.guardrails, JSON.stringify(input.preferredTerms),
        JSON.stringify(input.forbiddenTerms), input.country, input.language, input.timezone,
        JSON.stringify(input.channels), input.defaultCta, JSON.stringify(input.palette),
        now, brandId, userId,
      ],
    })
    if (result.rowsAffected === 0) return null
    return this.getBrand(userId, brandId)
  }

  async startBrandResearch(userId: string, brandId: string, startedAt: string) {
    const result = await this.#database.execute({
      sql: `UPDATE brands SET
        research_status = 'running', research_error = NULL,
        research_started_at = ?, research_provider_response_id = NULL,
        research_review_status = 'pending', research_reviewed_at = NULL,
        research_edited_at = NULL
        WHERE id = ? AND user_id = ? AND research_status <> 'running'`,
      args: [startedAt, brandId, userId],
    })
    return result.rowsAffected > 0
  }

  async setBrandResearchProviderResponse(
    userId: string,
    brandId: string,
    providerResponseId: string,
  ) {
    const result = await this.#database.execute({
      sql: `UPDATE brands SET research_provider_response_id = ?
        WHERE id = ? AND user_id = ? AND research_status = 'running'
          AND research_provider_response_id IS NULL`,
      args: [providerResponseId, brandId, userId],
    })
    return result.rowsAffected > 0
  }

  async getBrandResearchProviderResponse(userId: string, brandId: string) {
    const result = await this.#database.execute({
      sql: `SELECT research_provider_response_id FROM brands
        WHERE id = ? AND user_id = ? LIMIT 1`,
      args: [brandId, userId],
    })
    const row = result.rows[0]
    return row ? rowNullableString(row, 'research_provider_response_id') : null
  }

  async completeBrandResearch(
    userId: string,
    brandId: string,
    providerResponseId: string,
    report: BrandResearchReport,
    generatedAt: string,
  ) {
    const result = await this.#database.execute({
      sql: `UPDATE brands SET
        research_status = 'ready', research_report_json = ?, research_error = NULL,
        research_generated_at = ?, research_provider_response_id = NULL,
        research_revision = research_revision + 1,
        research_review_status = 'pending', research_reviewed_at = NULL,
        research_edited_at = NULL
        WHERE id = ? AND user_id = ? AND research_status = 'running'
          AND research_provider_response_id = ?`,
      args: [JSON.stringify(report), generatedAt, brandId, userId, providerResponseId],
    })
    if (result.rowsAffected === 0) return null
    return this.getBrand(userId, brandId)
  }

  async updateBrandResearchReport(
    userId: string,
    brandId: string,
    expectedRevision: number,
    report: BrandResearchReport,
    editedAt: string,
  ) {
    const result = await this.#database.execute({
      sql: `UPDATE brands SET
        research_report_json = ?, research_revision = research_revision + 1,
        research_review_status = 'pending', research_reviewed_at = NULL,
        research_edited_at = ?
        WHERE id = ? AND user_id = ? AND research_status = 'ready'
          AND research_revision = ?`,
      args: [JSON.stringify(report), editedAt, brandId, userId, expectedRevision],
    })
    if (result.rowsAffected === 0) return null
    return this.getBrand(userId, brandId)
  }

  async approveBrandResearch(
    userId: string,
    brandId: string,
    expectedRevision: number,
    reviewedAt: string,
    report?: BrandResearchReport,
  ) {
    const result = report
      ? await this.#database.execute({
          sql: `UPDATE brands SET
            research_report_json = ?, research_revision = research_revision + 1,
            research_review_status = 'approved', research_reviewed_at = ?,
            research_edited_at = ?
            WHERE id = ? AND user_id = ? AND research_status = 'ready'
              AND research_revision = ?`,
          args: [JSON.stringify(report), reviewedAt, reviewedAt, brandId, userId, expectedRevision],
        })
      : await this.#database.execute({
          sql: `UPDATE brands SET
            research_review_status = 'approved', research_reviewed_at = ?
            WHERE id = ? AND user_id = ? AND research_status = 'ready'
              AND research_revision = ?`,
          args: [reviewedAt, brandId, userId, expectedRevision],
        })
    if (result.rowsAffected === 0) return null
    return this.getBrand(userId, brandId)
  }

  async failBrandResearch(
    userId: string,
    brandId: string,
    error: string,
    providerResponseId?: string,
  ) {
    const providerCondition = providerResponseId
      ? 'research_provider_response_id = ?'
      : 'research_provider_response_id IS NULL'
    const result = await this.#database.execute({
      sql: `UPDATE brands SET
        research_status = 'failed', research_error = ?, research_provider_response_id = NULL
        WHERE id = ? AND user_id = ? AND research_status = 'running'
          AND ${providerCondition}`,
      args: providerResponseId
        ? [error, brandId, userId, providerResponseId]
        : [error, brandId, userId],
    })
    if (result.rowsAffected === 0) return null
    return this.getBrand(userId, brandId)
  }

  async createCampaign(
    userId: string,
    input: CampaignWrite,
    resources: CampaignResourceRecord[],
  ) {
    const id = randomUUID()
    const now = new Date().toISOString()
    const statements: InStatement[] = [{
      sql: `INSERT INTO campaigns(
        id, user_id, brand_id, title, theme, objective, offer, channels_json,
        start_date, end_date, timezone, posts_per_week, frequency, notes,
        strategy_brief_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, userId, input.brandId, input.title, input.theme, input.objective, input.offer,
        JSON.stringify(input.channels), input.startDate, input.endDate, input.timezone,
        input.postsPerWeek, input.frequency, input.notes,
        input.strategyBrief ? JSON.stringify(input.strategyBrief) : null,
        now, now,
      ],
    }]
    const uniqueResources = new Map(resources.map((resource) => [resource.assetId, resource]))
    for (const resource of uniqueResources.values()) {
      statements.push({
        sql: `INSERT OR IGNORE INTO campaign_assets(
          campaign_id, asset_id, created_at, role, notes
        ) SELECT ?, a.id, ?, ?, ? FROM assets a
          WHERE a.id = ? AND a.user_id = ?`,
        args: [id, now, resource.role, resource.notes, resource.assetId, userId],
      })
    }
    await this.#database.batch(statements, 'write')
    const campaign = await this.getCampaign(userId, id)
    if (!campaign) throw new Error('A campanha foi criada, mas não pôde ser carregada.')
    return campaign
  }

  async listCampaigns(userId: string) {
    const result = await this.#database.execute({
      sql: `SELECT ${campaignColumns} FROM campaigns
        WHERE user_id = ? ORDER BY updated_at DESC`,
      args: [userId],
    })
    return result.rows.map(campaignFromRow)
  }

  async getCampaign(userId: string, campaignId: string): Promise<CampaignBundle | null> {
    const campaignResult = await this.#database.execute({
      sql: `SELECT ${campaignColumns} FROM campaigns
        WHERE id = ? AND user_id = ? LIMIT 1`,
      args: [campaignId, userId],
    })
    const campaignRow = campaignResult.rows[0]
    if (!campaignRow) return null

    const [assetsResult, postsResult, creativesResult] = await Promise.all([
      this.#database.execute({
        sql: `SELECT ca.asset_id, ca.role, ca.notes FROM campaign_assets ca
          JOIN assets a ON a.id = ca.asset_id
          WHERE ca.campaign_id = ? AND a.user_id = ?
            AND NOT EXISTS (
              SELECT 1 FROM campaign_post_creatives pc
              WHERE pc.campaign_id = ca.campaign_id AND pc.asset_id = ca.asset_id
            )
          ORDER BY ca.created_at`,
        args: [campaignId, userId],
      }),
      this.#database.execute({
        sql: `SELECT ${postColumns} FROM campaign_posts
          WHERE campaign_id = ? ORDER BY position, publish_at`,
        args: [campaignId],
      }),
      this.#database.execute({
        sql: `SELECT ${creativeVariantColumns} FROM campaign_post_creatives
          WHERE campaign_id = ? ORDER BY created_at, placement`,
        args: [campaignId],
      }),
    ])
    const variantsByPost = new Map<string, CampaignCreativeVariantRecord[]>()
    for (const row of creativesResult.rows) {
      const variant = creativeVariantFromRow(row)
      const variants = variantsByPost.get(variant.postId) ?? []
      variants.push(variant)
      variantsByPost.set(variant.postId, variants)
    }
    const posts = postsResult.rows.map(postFromRow).map((post) => ({
      ...post,
      creativeVariants: variantsByPost.get(post.id) ?? [],
    }))
    return {
      campaign: campaignFromRow(campaignRow),
      assetIds: assetsResult.rows.map((row) => rowString(row, 'asset_id')),
      resources: assetsResult.rows.map((row) => ({
        assetId: rowString(row, 'asset_id'),
        role: rowString(row, 'role') as CampaignResourceRole,
        notes: rowString(row, 'notes'),
      })),
      posts,
    }
  }

  /**
   * Persists Forma performance lifecycle (`draft|exported|published|measured`).
   * Caller must validate the transition with `assertCampaignLifecycleTransition`.
   */
  async updateCampaignLifecycle(
    userId: string,
    campaignId: string,
    lifecycle: FormaCampaignLifecycle,
  ): Promise<CampaignBundle | null> {
    const existing = await this.getCampaign(userId, campaignId)
    if (!existing) return null
    const now = new Date().toISOString()
    await this.#database.execute({
      sql: `UPDATE campaigns SET lifecycle = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`,
      args: [lifecycle, now, campaignId, userId],
    })
    return this.getCampaign(userId, campaignId)
  }

  async attachCampaignAssets(userId: string, campaignId: string, assetIds: string[]) {
    const campaign = await this.getCampaign(userId, campaignId)
    if (!campaign) return null
    const now = new Date().toISOString()
    const statements: InStatement[] = [...new Set(assetIds)].map((assetId) => ({
      sql: `INSERT OR IGNORE INTO campaign_assets(
        campaign_id, asset_id, created_at, role, notes
      ) SELECT c.id, a.id, ?, CASE a.kind
          WHEN 'product' THEN 'product'
          WHEN 'logo' THEN 'logo'
          WHEN 'logo-variation' THEN 'logo'
          WHEN 'generated' THEN 'creative'
          WHEN 'campaign-creative' THEN 'creative'
          ELSE 'reference'
        END, '' FROM campaigns c, assets a
        WHERE c.id = ? AND c.user_id = ? AND a.id = ? AND a.user_id = ?`,
      args: [now, campaignId, userId, assetId, userId],
    }))
    if (statements.length > 0) await this.#database.batch(statements, 'write')
    return this.getCampaign(userId, campaignId)
  }

  async appendCampaignPost(
    userId: string,
    campaignId: string,
    post: {
      publishAt: string
      channel: string
      format: string
      pillar: string
      title: string
      objective: string
      hook: string
      caption: string
      cta: string
      hashtags: string[]
      creativeBrief: string
      assetIds: string[]
      altText: string
      utm: Record<string, string>
      contentPieceId?: string | null
    },
  ) {
    const bundle = await this.getCampaign(userId, campaignId)
    if (!bundle) return null
    const now = new Date().toISOString()
    const position = bundle.posts.length
    const id = randomUUID()
    await this.#database.execute({
      sql: `INSERT INTO campaign_posts(
        id, campaign_id, position, publish_at, channel, format, pillar, title,
        objective, hook, caption, cta, hashtags_json, creative_brief,
        asset_ids_json, alt_text, utm_json, content_piece_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, campaignId, position, post.publishAt, post.channel, post.format,
        post.pillar, post.title, post.objective, post.hook, post.caption, post.cta,
        JSON.stringify(post.hashtags), post.creativeBrief, JSON.stringify(post.assetIds),
        post.altText, JSON.stringify(post.utm), post.contentPieceId ?? null, now, now,
      ],
    })
    return this.getCampaignPost(userId, campaignId, id)
  }

  async replaceCampaignPlan(
    userId: string,
    campaignId: string,
    engine: string,
    plan: CampaignPlanData,
  ) {
    const campaign = await this.getCampaign(userId, campaignId)
    if (!campaign) return null
    const now = new Date().toISOString()
    const statements: InStatement[] = [
      {
        sql: `UPDATE campaigns SET
          status = 'ready', engine = ?, plan_summary = ?, big_idea = ?,
          audience_insight = ?, conversion_strategy = ?, cadence_rationale = ?,
          creative_direction = ?, content_pillars_json = ?, kpis_json = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`,
        args: [
          engine, plan.summary, plan.bigIdea, plan.audienceInsight,
          plan.conversionStrategy, plan.cadenceRationale, plan.creativeDirection,
          JSON.stringify(plan.contentPillars), JSON.stringify(plan.kpis), now,
          campaignId, userId,
        ],
      },
      { sql: 'DELETE FROM campaign_posts WHERE campaign_id = ?', args: [campaignId] },
    ]
    plan.posts.forEach((post, position) => {
      statements.push({
        sql: `INSERT INTO campaign_posts(
          id, campaign_id, position, publish_at, channel, format, pillar, title,
          objective, hook, caption, cta, hashtags_json, creative_brief,
          asset_ids_json, alt_text, utm_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          randomUUID(), campaignId, position, post.publishAt, post.channel, post.format,
          post.pillar, post.title, post.objective, post.hook, post.caption, post.cta,
          JSON.stringify(post.hashtags), post.creativeBrief, JSON.stringify(post.assetIds),
          post.altText, JSON.stringify(post.utm), now, now,
        ],
      })
    })
    await this.#database.batch(statements, 'write')
    return this.getCampaign(userId, campaignId)
  }

  async getCampaignPost(userId: string, campaignId: string, postId: string) {
    const [result, creativesResult] = await Promise.all([
      this.#database.execute({
        sql: `SELECT p.*
          FROM campaign_posts p
          JOIN campaigns c ON c.id = p.campaign_id
          WHERE p.id = ? AND p.campaign_id = ? AND c.user_id = ? LIMIT 1`,
        args: [postId, campaignId, userId],
      }),
      this.#database.execute({
        sql: `SELECT pc.* FROM campaign_post_creatives pc
          JOIN campaigns c ON c.id = pc.campaign_id
          WHERE pc.post_id = ? AND pc.campaign_id = ? AND c.user_id = ?
          ORDER BY pc.created_at, pc.placement`,
        args: [postId, campaignId, userId],
      }),
    ])
    const row = result.rows[0]
    if (!row) return null
    return {
      ...postFromRow(row),
      creativeVariants: creativesResult.rows.map(creativeVariantFromRow),
    }
  }

  async setPostCreativeVariant(
    userId: string,
    campaignId: string,
    postId: string,
    input: {
      assetId: string
      placement: CampaignPlacement
      aspectRatio: GenerationAspectRatio
      includeLogo: boolean
      setPrimary?: boolean
    },
  ) {
    const post = await this.getCampaignPost(userId, campaignId, postId)
    if (!post) return null
    const id = randomUUID()
    const now = new Date().toISOString()
    const statements: InStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO campaign_assets(
          campaign_id, asset_id, created_at, role, notes
        ) SELECT c.id, a.id, ?, 'creative', '' FROM campaigns c, assets a
          JOIN brands b ON b.id = c.brand_id
          WHERE c.id = ? AND c.user_id = ? AND a.id = ? AND a.user_id = ?
            AND a.brand_id = b.id`,
        args: [now, campaignId, userId, input.assetId, userId],
      },
      {
        sql: `INSERT INTO campaign_post_creatives(
          id, campaign_id, post_id, placement, aspect_ratio, asset_id,
          include_logo, created_at, updated_at
        ) SELECT ?, c.id, p.id, ?, ?, a.id, ?, ?, ?
          FROM campaigns c
          JOIN campaign_posts p ON p.campaign_id = c.id
          JOIN assets a ON a.id = ? AND a.user_id = c.user_id AND a.brand_id = c.brand_id
          WHERE c.id = ? AND c.user_id = ? AND p.id = ?
          ON CONFLICT(post_id, placement, aspect_ratio) DO UPDATE SET
            asset_id = excluded.asset_id,
            include_logo = excluded.include_logo,
            updated_at = excluded.updated_at`,
        args: [
          id, input.placement, input.aspectRatio, input.includeLogo ? 1 : 0, now, now,
          input.assetId, campaignId, userId, postId,
        ],
      },
    ]
    if (input.setPrimary || !post.creativeAssetId) {
      statements.push({
        sql: `UPDATE campaign_posts SET creative_asset_id = ?, updated_at = ?
          WHERE id = ? AND campaign_id = ?
            AND EXISTS (SELECT 1 FROM campaigns c WHERE c.id = ? AND c.user_id = ?)`,
        args: [input.assetId, now, postId, campaignId, campaignId, userId],
      })
    }
    await this.#database.batch(statements, 'write')
    return this.getCampaign(userId, campaignId)
  }

  async setPostCreative(
    userId: string,
    campaignId: string,
    postId: string,
    assetId: string,
  ) {
    return this.setPostCreativeVariant(userId, campaignId, postId, {
      assetId,
      placement: 'social-feed',
      aspectRatio: '1:1',
      includeLogo: false,
      setPrimary: true,
    })
  }
}
