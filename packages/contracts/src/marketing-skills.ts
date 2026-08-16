import { z } from 'zod'
import { contentFormatSchema, contentFunctionSchema, storyScreenSchema } from './content-studio.js'

const identifierSchema = z.string().trim().min(1).max(128)
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const isoDateTimeSchema = z.string().datetime({ offset: true })

export const contentMixPillarSchema = z.enum(['brand', 'edu', 'community'])
export type ContentMixPillar = z.infer<typeof contentMixPillarSchema>

export const evidenceKindSchema = z.enum(['fact', 'signal', 'inference'])
export type EvidenceKind = z.infer<typeof evidenceKindSchema>

export const marketingSkillIdSchema = z.enum([
  'brand_consistency_check',
  'draft_content_piece',
  'ig_content_plan',
  'craft_image_brief',
  'creative_test_matrix',
  'interpret_owned_insights',
  'persona_walkthrough',
  'social_campaign_brief',
  'trend_timed_angles',
  'carousel_narrative',
  'reel_script',
])
export type MarketingSkillId = z.infer<typeof marketingSkillIdSchema>

export const marketingSkillRequirementSchema = z.enum([
  'brandProfile',
  'personas',
  'igAudit',
  'metaInsights',
  'campaign',
  'contentPieces',
])
export type MarketingSkillRequirement = z.infer<typeof marketingSkillRequirementSchema>

export const marketingSkillToolSchema = z.enum(['web_search'])
export type MarketingSkillTool = z.infer<typeof marketingSkillToolSchema>

export const marketingSkillMetaSchema = z.object({
  id: marketingSkillIdSchema,
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(500),
  when: z.array(z.string().trim().min(1).max(160)).min(1).max(12),
  requires: z.array(marketingSkillRequirementSchema).max(8),
  tools: z.array(marketingSkillToolSchema).max(4).default([]),
}).strict()
export type MarketingSkillMeta = z.infer<typeof marketingSkillMetaSchema>

export const marketingSkillRunRequestSchema = z.object({
  skillId: marketingSkillIdSchema,
  input: z.record(z.string(), z.unknown()).default({}),
  /** When true, treat generated copy as final (voice gate). */
  voiceIntent: z.enum(['draft', 'final']).default('draft'),
  allowProvisionalVoice: z.boolean().optional(),
}).strict()
export type MarketingSkillRunRequest = z.infer<typeof marketingSkillRunRequestSchema>

export const marketingSkillRunResponseSchema = z.object({
  skillId: marketingSkillIdSchema,
  proposal: z.literal(true),
  engine: z.string().trim().min(1).max(120),
  output: z.unknown(),
  generatedAt: isoDateTimeSchema,
}).strict()
export type MarketingSkillRunResponse = z.infer<typeof marketingSkillRunResponseSchema>

// --- Skill I/O schemas -------------------------------------------------------

export const brandConsistencyCheckInputSchema = z.object({
  texts: z.array(z.string().trim().min(1).max(4_000)).min(1).max(20),
  labels: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
}).strict()

export const brandConsistencyCheckOutputSchema = z.object({
  score: z.number().min(0).max(100),
  summary: z.string().trim().min(1).max(1_200),
  violations: z.array(z.object({
    severity: z.enum(['error', 'warning', 'info']),
    message: z.string().trim().min(1).max(400),
    excerpt: z.string().trim().max(200).optional(),
    fix: z.string().trim().max(400).optional(),
  }).strict()).max(40),
  strengths: z.array(z.string().trim().min(1).max(300)).max(12),
}).strict()
export type BrandConsistencyCheckOutput = z.infer<typeof brandConsistencyCheckOutputSchema>

export const draftContentPieceInputSchema = z.object({
  argument: z.string().trim().min(1).max(4_000),
  format: contentFormatSchema,
  function: contentFunctionSchema.optional(),
  mixPillar: contentMixPillarSchema.optional(),
  personaId: identifierSchema.optional(),
  bastidorId: identifierSchema.optional(),
  hookId: identifierSchema.optional(),
}).strict()

export const draftContentPieceOutputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(8_000),
  format: contentFormatSchema,
  function: contentFunctionSchema,
  mixPillar: contentMixPillarSchema,
  cta: z.string().trim().max(400).optional(),
  nextStepLegitimate: z.boolean(),
  visualDirection: z.string().trim().max(2_000).optional(),
  screens: z.array(storyScreenSchema).max(30).optional(),
  variants: z.array(z.object({
    format: contentFormatSchema,
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(8_000),
    cta: z.string().trim().max(400).optional(),
  }).strict()).max(5).optional(),
}).strict()
export type DraftContentPieceOutput = z.infer<typeof draftContentPieceOutputSchema>

export const igContentPlanInputSchema = z.object({
  days: z.number().int().min(7).max(30).default(14),
  postsPerWeek: z.number().int().min(1).max(21).default(5),
  focus: z.string().trim().max(800).optional(),
}).strict()

export const igContentPlanOutputSchema = z.object({
  summary: z.string().trim().min(1).max(1_500),
  mixTargets: z.object({
    brand: z.number().min(0).max(100),
    edu: z.number().min(0).max(100),
    community: z.number().min(0).max(100),
  }).strict(),
  aestheticNotes: z.string().trim().min(1).max(1_500),
  slots: z.array(z.object({
    dayOffset: z.number().int().min(0).max(60),
    format: contentFormatSchema,
    mixPillar: contentMixPillarSchema,
    title: z.string().trim().min(1).max(200),
    angle: z.string().trim().min(1).max(800),
    ctaHint: z.string().trim().max(300).optional(),
  }).strict()).min(1).max(60),
}).strict()
export type IgContentPlanOutput = z.infer<typeof igContentPlanOutputSchema>

export const craftImageBriefInputSchema = z.object({
  direction: z.string().trim().min(1).max(2_000),
  format: contentFormatSchema.optional(),
  aspectRatio: z.string().trim().max(20).optional(),
  useAestheticGuide: z.boolean().default(true),
}).strict()

export const craftImageBriefOutputSchema = z.object({
  subject: z.string().trim().min(1).max(800),
  environment: z.string().trim().min(1).max(800),
  lighting: z.string().trim().min(1).max(600),
  camera: z.string().trim().min(1).max(600),
  style: z.string().trim().min(1).max(600),
  brandConstraints: z.array(z.string().trim().min(1).max(300)).max(12),
  negatives: z.array(z.string().trim().min(1).max(200)).max(20),
  compiledPrompt: z.string().trim().min(1).max(4_000),
}).strict()
export type CraftImageBriefOutput = z.infer<typeof craftImageBriefOutputSchema>

export const creativeTestMatrixInputSchema = z.object({
  campaignId: identifierSchema.optional(),
  objective: z.string().trim().max(1_000).optional(),
  hooks: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
  formats: z.array(contentFormatSchema).max(6).optional(),
}).strict()

export const creativeTestMatrixOutputSchema = z.object({
  summary: z.string().trim().min(1).max(1_200),
  cells: z.array(z.object({
    hook: z.string().trim().min(1).max(300),
    format: contentFormatSchema,
    cta: z.string().trim().min(1).max(300),
    hypothesis: z.string().trim().min(1).max(600),
    priority: z.enum(['now', 'next', 'later']),
  }).strict()).min(1).max(36),
}).strict()
export type CreativeTestMatrixOutput = z.infer<typeof creativeTestMatrixOutputSchema>

export const interpretOwnedInsightsInputSchema = z.object({
  lookbackDays: z.number().int().min(7).max(90).default(28),
  focus: z.string().trim().max(800).optional(),
}).strict()

export const interpretOwnedInsightsOutputSchema = z.object({
  summary: z.string().trim().min(1).max(1_500),
  honestyNote: z.string().trim().min(1).max(400),
  findings: z.array(z.object({
    topic: z.enum(['frequency', 'fatigue', 'funnel', 'format', 'timing', 'other']),
    statement: z.string().trim().min(1).max(600),
    evidence: evidenceKindSchema,
    implication: z.string().trim().min(1).max(600),
  }).strict()).max(20),
  nextContentIdeas: z.array(z.object({
    title: z.string().trim().min(1).max(200),
    mixPillar: contentMixPillarSchema,
    format: contentFormatSchema,
    angle: z.string().trim().min(1).max(800),
  }).strict()).max(12),
}).strict()
export type InterpretOwnedInsightsOutput = z.infer<typeof interpretOwnedInsightsOutputSchema>

export const personaWalkthroughInputSchema = z.object({
  personaId: identifierSchema,
  pieceId: identifierSchema.optional(),
  title: z.string().trim().max(200).optional(),
  body: z.string().trim().max(8_000).optional(),
  screens: z.array(storyScreenSchema).max(30).optional(),
}).strict()

export const personaWalkthroughOutputSchema = z.object({
  summary: z.string().trim().min(1).max(1_200),
  frictions: z.array(z.object({
    screenIndex: z.number().int().min(0).max(30).optional(),
    issue: z.string().trim().min(1).max(400),
    rewrite: z.string().trim().max(800).optional(),
  }).strict()).max(24),
  keep: z.array(z.string().trim().min(1).max(300)).max(12),
}).strict()
export type PersonaWalkthroughOutput = z.infer<typeof personaWalkthroughOutputSchema>

export const socialCampaignBriefInputSchema = z.object({
  objective: z.string().trim().min(1).max(1_000),
  theme: z.string().trim().max(1_000).optional(),
  channels: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  durationDays: z.number().int().min(7).max(90).default(28),
}).strict()

export const socialCampaignBriefOutputSchema = z.object({
  bigIdea: z.string().trim().min(1).max(1_200),
  audienceInsight: z.string().trim().min(1).max(1_200),
  messagingFramework: z.array(z.string().trim().min(1).max(400)).min(1).max(8),
  channelPlan: z.array(z.object({
    channel: z.string().trim().min(1).max(40),
    role: z.string().trim().min(1).max(400),
    formats: z.array(z.string().trim().min(1).max(80)).max(8),
  }).strict()).min(1).max(12),
  kpis: z.array(z.string().trim().min(1).max(160)).min(1).max(12),
  contentPillars: z.array(z.string().trim().min(1).max(160)).min(1).max(8),
  watchouts: z.array(z.string().trim().min(1).max(300)).max(8),
}).strict()
export type SocialCampaignBriefOutput = z.infer<typeof socialCampaignBriefOutputSchema>

export const trendTimedAnglesInputSchema = z.object({
  topic: z.string().trim().max(400).optional(),
  count: z.number().int().min(3).max(12).default(6),
}).strict()

export const trendTimedAnglesOutputSchema = z.object({
  summary: z.string().trim().min(1).max(1_200),
  angles: z.array(z.object({
    title: z.string().trim().min(1).max(200),
    timing: z.string().trim().min(1).max(300),
    evidence: evidenceKindSchema,
    whyNow: z.string().trim().min(1).max(600),
    formatHint: contentFormatSchema,
    mixPillar: contentMixPillarSchema,
  }).strict()).min(1).max(12),
}).strict()
export type TrendTimedAnglesOutput = z.infer<typeof trendTimedAnglesOutputSchema>

/** Fixed Carousel Growth Engine arc (6 slides). */
export const carouselSlideRoleSchema = z.enum([
  'hook',
  'problem',
  'agitation',
  'solution',
  'feature',
  'cta',
])
export type CarouselSlideRole = z.infer<typeof carouselSlideRoleSchema>

export const CAROUSEL_ARC_ROLES = [
  'hook',
  'problem',
  'agitation',
  'solution',
  'feature',
  'cta',
] as const satisfies readonly CarouselSlideRole[]

export const carouselNarrativeInputSchema = z.object({
  promise: z.string().trim().min(1).max(800),
  /** Always 6 for the fixed arc; kept for backward compat (clamped server-side). */
  slideCount: z.number().int().min(6).max(6).default(6),
  personaId: identifierSchema.optional(),
  hookId: identifierSchema.optional(),
}).strict()

export const carouselSlideSchema = z.object({
  index: z.number().int().min(1).max(6),
  role: carouselSlideRoleSchema,
  text: z.string().trim().min(1).max(600),
  visual: z.string().trim().min(1).max(600),
  retentionNote: z.string().trim().max(300).optional(),
}).strict()
export type CarouselSlide = z.infer<typeof carouselSlideSchema>

export const carouselNarrativeOutputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  promise: z.string().trim().min(1).max(800),
  caption: z.string().trim().min(1).max(5_000),
  cta: z.string().trim().min(1).max(400),
  mixPillar: contentMixPillarSchema,
  slides: z.array(carouselSlideSchema).length(6),
}).strict()
export type CarouselNarrativeOutput = z.infer<typeof carouselNarrativeOutputSchema>

export const carouselLearningSchema = z.object({
  at: isoDateTimeSchema,
  note: z.string().trim().min(1).max(800),
  metricHint: z.string().trim().max(200).optional(),
  source: z.enum(['manual', 'measured', 'creative_test']).default('manual'),
}).strict()
export type CarouselLearning = z.infer<typeof carouselLearningSchema>

export const carouselNarrativeRecordSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  version: z.number().int().positive(),
  title: z.string().trim().min(1).max(200),
  promise: z.string().trim().min(1).max(800),
  caption: z.string().trim().min(1).max(5_000),
  cta: z.string().trim().min(1).max(400),
  mixPillar: contentMixPillarSchema,
  slides: z.array(carouselSlideSchema).length(6),
  pieceId: identifierSchema.optional(),
  learnings: z.array(carouselLearningSchema).max(40).default([]),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type CarouselNarrativeRecord = z.infer<typeof carouselNarrativeRecordSchema>

export const reelScriptInputSchema = z.object({
  angle: z.string().trim().min(1).max(800),
  durationSeconds: z.number().int().min(5).max(90).default(30),
  personaId: identifierSchema.optional(),
  hookId: identifierSchema.optional(),
  platform: z.enum(['reel', 'tiktok']).default('reel'),
}).strict()

export const reelScriptOutputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  hook: z.string().trim().min(1).max(400),
  beats: z.array(z.object({
    atSeconds: z.number().int().min(0).max(90),
    spokenOrOnScreen: z.string().trim().min(1).max(400),
    visual: z.string().trim().min(1).max(400),
  }).strict()).min(2).max(20),
  cta: z.string().trim().min(1).max(300),
  audioTrendNotes: z.string().trim().max(600).optional(),
  caption: z.string().trim().min(1).max(5_000),
  mixPillar: contentMixPillarSchema,
  platform: z.enum(['reel', 'tiktok']),
}).strict()
export type ReelScriptOutput = z.infer<typeof reelScriptOutputSchema>

// --- Product feature entities ------------------------------------------------

export const editorialSlotStatusSchema = z.enum([
  'idea',
  'planned',
  'drafted',
  'ready',
  'published',
  'skipped',
])
export type EditorialSlotStatus = z.infer<typeof editorialSlotStatusSchema>

export const editorialSlotSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  date: isoDateSchema,
  format: contentFormatSchema,
  mixPillar: contentMixPillarSchema,
  title: z.string().trim().min(1).max(200),
  angle: z.string().trim().max(800).optional(),
  status: editorialSlotStatusSchema,
  pieceId: identifierSchema.optional(),
  campaignPostId: identifierSchema.optional(),
  campaignId: identifierSchema.optional(),
  hookId: identifierSchema.optional(),
  sourceSkillId: marketingSkillIdSchema.optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type EditorialSlot = z.infer<typeof editorialSlotSchema>

export const editorialSlotUpsertSchema = z.object({
  id: identifierSchema.optional(),
  date: isoDateSchema,
  format: contentFormatSchema,
  mixPillar: contentMixPillarSchema,
  title: z.string().trim().min(1).max(200),
  angle: z.string().trim().max(800).optional(),
  status: editorialSlotStatusSchema.optional(),
  pieceId: identifierSchema.optional(),
  campaignPostId: identifierSchema.optional(),
  campaignId: identifierSchema.optional(),
  hookId: identifierSchema.optional(),
}).strict()
export type EditorialSlotUpsert = z.infer<typeof editorialSlotUpsertSchema>

export const contentMixSnapshotSchema = z.object({
  brandId: identifierSchema,
  windowDays: z.number().int().positive(),
  targets: z.object({
    brand: z.number().min(0).max(100),
    edu: z.number().min(0).max(100),
    community: z.number().min(0).max(100),
  }).strict(),
  actual: z.object({
    brand: z.number().min(0).max(100),
    edu: z.number().min(0).max(100),
    community: z.number().min(0).max(100),
    total: z.number().int().nonnegative(),
  }).strict(),
  gaps: z.array(z.object({
    mixPillar: contentMixPillarSchema,
    deltaPercent: z.number(),
    suggestion: z.string().trim().min(1).max(400),
  }).strict()).max(6),
}).strict()
export type ContentMixSnapshot = z.infer<typeof contentMixSnapshotSchema>

export const brandAestheticGuideSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  version: z.number().int().positive(),
  palette: z.array(z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/)).max(12),
  photographyStyle: z.string().trim().min(1).max(1_500),
  typographyNotes: z.string().trim().max(800).optional(),
  gridDo: z.array(z.string().trim().min(1).max(300)).max(12),
  gridDont: z.array(z.string().trim().min(1).max(300)).max(12),
  moodKeywords: z.array(z.string().trim().min(1).max(80)).max(16),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type BrandAestheticGuide = z.infer<typeof brandAestheticGuideSchema>

export const brandAestheticGuideUpsertSchema = z.object({
  palette: z.array(z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/)).max(12).optional(),
  photographyStyle: z.string().trim().min(1).max(1_500).optional(),
  typographyNotes: z.string().trim().max(800).optional(),
  gridDo: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
  gridDont: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
  moodKeywords: z.array(z.string().trim().min(1).max(80)).max(16).optional(),
}).strict()
export type BrandAestheticGuideUpsert = z.infer<typeof brandAestheticGuideUpsertSchema>

export const gridPreviewItemSchema = z.object({
  slotId: identifierSchema.optional(),
  pieceId: identifierSchema.optional(),
  title: z.string().trim().min(1).max(200),
  mixPillar: contentMixPillarSchema,
  format: contentFormatSchema,
  visualHint: z.string().trim().max(400).optional(),
}).strict()
export type GridPreviewItem = z.infer<typeof gridPreviewItemSchema>

export const gridPreviewSchema = z.object({
  brandId: identifierSchema,
  items: z.array(gridPreviewItemSchema).max(9),
  notes: z.string().trim().max(1_200).optional(),
}).strict()
export type GridPreview = z.infer<typeof gridPreviewSchema>

export const hookLibraryStatusSchema = z.enum(['raw', 'usable', 'used'])
export type HookLibraryStatus = z.infer<typeof hookLibraryStatusSchema>

export const hookLibraryItemSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  hook: z.string().trim().min(1).max(400),
  angle: z.string().trim().max(800).optional(),
  source: z.enum(['manual', 'bastidor', 'measured', 'ad_library_assisted', 'skill']),
  status: hookLibraryStatusSchema,
  mixPillar: contentMixPillarSchema.optional(),
  notes: z.string().trim().max(800).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type HookLibraryItem = z.infer<typeof hookLibraryItemSchema>

export const hookLibraryUpsertSchema = z.object({
  id: identifierSchema.optional(),
  hook: z.string().trim().min(1).max(400),
  angle: z.string().trim().max(800).optional(),
  source: z.enum(['manual', 'bastidor', 'measured', 'ad_library_assisted', 'skill']).default('manual'),
  status: hookLibraryStatusSchema.optional(),
  mixPillar: contentMixPillarSchema.optional(),
  notes: z.string().trim().max(800).optional(),
}).strict()
export type HookLibraryUpsert = z.infer<typeof hookLibraryUpsertSchema>

export const reelScriptRecordSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  title: z.string().trim().min(1).max(200),
  platform: z.enum(['reel', 'tiktok']),
  hook: z.string().trim().min(1).max(400),
  beats: z.array(z.object({
    atSeconds: z.number().int().min(0).max(90),
    spokenOrOnScreen: z.string().trim().min(1).max(400),
    visual: z.string().trim().min(1).max(400),
  }).strict()).min(2).max(20),
  cta: z.string().trim().min(1).max(300),
  audioTrendNotes: z.string().trim().max(600).optional(),
  caption: z.string().trim().min(1).max(5_000),
  mixPillar: contentMixPillarSchema,
  pieceId: identifierSchema.optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type ReelScriptRecord = z.infer<typeof reelScriptRecordSchema>

export const creativeTestStatusSchema = z.enum([
  'hypothesis',
  'creative_ready',
  'exported',
  'published',
  'measured',
])
export type CreativeTestStatus = z.infer<typeof creativeTestStatusSchema>

export const creativeTestCellSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  campaignId: identifierSchema.optional(),
  postId: identifierSchema.optional(),
  creativeAssetId: identifierSchema.optional(),
  hook: z.string().trim().min(1).max(300),
  format: contentFormatSchema,
  cta: z.string().trim().min(1).max(300),
  hypothesis: z.string().trim().min(1).max(600),
  winnerCriteria: z.string().trim().max(600).optional(),
  isWinner: z.boolean().optional(),
  priority: z.enum(['now', 'next', 'later']),
  status: creativeTestStatusSchema,
  learning: z.string().trim().max(1_200).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type CreativeTestCell = z.infer<typeof creativeTestCellSchema>

export const creativeTestCellUpsertSchema = z.object({
  id: identifierSchema.optional(),
  campaignId: identifierSchema.optional(),
  postId: identifierSchema.optional(),
  creativeAssetId: identifierSchema.optional(),
  hook: z.string().trim().min(1).max(300),
  format: contentFormatSchema,
  cta: z.string().trim().min(1).max(300),
  hypothesis: z.string().trim().min(1).max(600),
  winnerCriteria: z.string().trim().max(600).optional(),
  isWinner: z.boolean().optional(),
  priority: z.enum(['now', 'next', 'later']).default('next'),
  status: creativeTestStatusSchema.optional(),
  learning: z.string().trim().max(1_200).optional(),
}).strict()
export type CreativeTestCellUpsert = z.infer<typeof creativeTestCellUpsertSchema>

export const nextContentIdeaSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  title: z.string().trim().min(1).max(200),
  mixPillar: contentMixPillarSchema,
  format: contentFormatSchema,
  angle: z.string().trim().min(1).max(800),
  source: z.enum(['insights', 'trend', 'mix_gap', 'manual', 'measured']),
  originCampaignId: identifierSchema.optional(),
  originMetrics: z.object({
    impressions: z.number().nonnegative().optional(),
    reach: z.number().nonnegative().optional(),
    clicks: z.number().nonnegative().optional(),
    ctr: z.number().nonnegative().optional(),
    conversions: z.number().nonnegative().optional(),
  }).strict().optional(),
  status: z.enum(['proposed', 'accepted', 'dismissed']),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type NextContentIdea = z.infer<typeof nextContentIdeaSchema>

/** Structured social brief that seeds campaign plan generation. */
export const campaignStrategyBriefSchema = socialCampaignBriefOutputSchema
export type CampaignStrategyBrief = z.infer<typeof campaignStrategyBriefSchema>
