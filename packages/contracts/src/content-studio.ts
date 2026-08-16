import { z } from 'zod'

const identifierSchema = z.string().trim().min(1).max(128)
const isoDateTimeSchema = z.string().datetime({ offset: true })

/** Instagram Curator mix pillar — brand / education / community. */
export const contentMixPillarOnPieceSchema = z.enum(['brand', 'edu', 'community'])

export const contentFunctionSchema = z.enum([
  'connection',
  'education',
  'provocation',
  'authority',
  'promotion',
  'teaser',
])
export type ContentFunction = z.infer<typeof contentFunctionSchema>

export const contentFormatSchema = z.enum([
  'feed_static',
  'carousel',
  'reel',
  'tiktok',
  'stories',
])
export type ContentFormat = z.infer<typeof contentFormatSchema>

export const personaClaimStatusSchema = z.enum(['supported', 'hypothesis'])
export type PersonaClaimStatus = z.infer<typeof personaClaimStatusSchema>

export const personaClaimSchema = z.object({
  text: z.string().trim().min(1).max(800),
  status: personaClaimStatusSchema,
  evidenceNote: z.string().trim().max(400).optional(),
}).strict()
export type PersonaClaim = z.infer<typeof personaClaimSchema>

export const personaMapSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  name: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1_500),
  context: z.array(personaClaimSchema).max(20),
  problems: z.array(personaClaimSchema).max(20),
  desires: z.array(personaClaimSchema).max(20),
  objections: z.array(personaClaimSchema).max(20),
  buyingBehavior: z.array(personaClaimSchema).max(20),
  languageNotes: z.array(personaClaimSchema).max(20),
  /** Segment ids from brand research (read-only link; not owned by content studio). */
  researchSegmentIds: z.array(identifierSchema).max(20).default([]),
  centralMessage: z.string().trim().max(800).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type PersonaMap = z.infer<typeof personaMapSchema>

export const bastidorStatusSchema = z.enum(['raw', 'usable', 'used'])
export type BastidorStatus = z.infer<typeof bastidorStatusSchema>

export const bastidorCategorySchema = z.enum([
  'work',
  'personal',
  'learning',
  'inspiration',
  'win',
])
export type BastidorCategory = z.infer<typeof bastidorCategorySchema>

export const bastidorItemSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  category: bastidorCategorySchema,
  scene: z.string().trim().min(1).max(2_000),
  whyItMatters: z.string().trim().max(800).optional(),
  detailsToCapture: z.array(z.string().trim().min(1).max(200)).max(12),
  exposureLimit: z.string().trim().max(400).optional(),
  status: bastidorStatusSchema,
  score: z.number().min(0).max(100),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type BastidorItem = z.infer<typeof bastidorItemSchema>

export const storyScreenSchema = z.object({
  index: z.number().int().positive(),
  spokenOrWritten: z.string().trim().min(1).max(1_200),
  visualSuggestion: z.string().trim().max(800).optional(),
  interactive: z.string().trim().max(200).optional(),
  intent: z.string().trim().max(400).optional(),
}).strict()
export type StoryScreen = z.infer<typeof storyScreenSchema>

export const contentPieceSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  argumentId: identifierSchema,
  format: contentFormatSchema,
  function: contentFunctionSchema,
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(8_000),
  screens: z.array(storyScreenSchema).max(30).optional(),
  cta: z.string().trim().max(400).optional(),
  nextStepLegitimate: z.boolean().default(false),
  visualDirection: z.string().trim().max(2_000).optional(),
  /** Compact brand voice brief from Agent A (read-only consumption). */
  voiceBrief: z.string().trim().max(8_000).optional(),
  /** Content mix pillar (Instagram Curator 1/3 rule). */
  mixPillar: contentMixPillarOnPieceSchema.optional(),
  sourceBastidorId: identifierSchema.optional(),
  sourcePersonaId: identifierSchema.optional(),
  /** Campaign post created from this piece (bridge). */
  campaignPostId: identifierSchema.optional(),
  campaignId: identifierSchema.optional(),
  createdAt: isoDateTimeSchema,
}).strict()
export type ContentPiece = z.infer<typeof contentPieceSchema>

export const voiceLintSeveritySchema = z.enum(['error', 'warning'])
export type VoiceLintSeverity = z.infer<typeof voiceLintSeveritySchema>

export const voiceLintIssueSchema = z.object({
  code: z.string().trim().min(1).max(80),
  severity: voiceLintSeveritySchema,
  message: z.string().trim().min(1).max(400),
  excerpt: z.string().trim().max(200).optional(),
}).strict()
export type VoiceLintIssue = z.infer<typeof voiceLintIssueSchema>

export const voiceLintResultSchema = z.object({
  ok: z.boolean(),
  issues: z.array(voiceLintIssueSchema).max(50),
}).strict()
export type VoiceLintResult = z.infer<typeof voiceLintResultSchema>
