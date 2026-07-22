import { z } from 'zod'

const identifierSchema = z.string().trim().min(1).max(128)
const isoDateTimeSchema = z.string().datetime({ offset: true })

export const brandProfileStatusSchema = z.enum(['provisional', 'validated'])
export type BrandProfileStatus = z.infer<typeof brandProfileStatusSchema>

export const brandProfileEvidenceKindSchema = z.enum([
  'caption',
  'bio',
  'support_message',
  'transcript',
  'other',
])
export type BrandProfileEvidenceKind = z.infer<typeof brandProfileEvidenceKindSchema>

export const brandProfileEvidenceSampleSchema = z.object({
  id: identifierSchema,
  kind: brandProfileEvidenceKindSchema,
  text: z.string().trim().min(1).max(8_000),
  patternsObserved: z.array(z.string().trim().min(1).max(200)).max(20),
  evidence: z.enum(['fact', 'signal', 'inference']).default('fact'),
}).strict()
export type BrandProfileEvidenceSample = z.infer<typeof brandProfileEvidenceSampleSchema>

export const brandProfileExampleSchema = z.object({
  example: z.string().trim().min(1).max(2_000),
  why: z.string().trim().min(1).max(800),
}).strict()
export type BrandProfileExample = z.infer<typeof brandProfileExampleSchema>

export const brandProfileBusinessSchema = z.object({
  offer: z.string().trim().min(1).max(2_000),
  audience: z.string().trim().min(1).max(2_000),
  stage: z.string().trim().min(1).max(200),
  differentiators: z.string().trim().max(2_000).optional(),
  constraints: z.string().trim().max(2_000).optional(),
}).strict()
export type BrandProfileBusiness = z.infer<typeof brandProfileBusinessSchema>

export const brandProfilePositioningSchema = z.object({
  beliefs: z.string().trim().min(1).max(2_000),
  tensions: z.string().trim().max(2_000).optional(),
  rejectedPractices: z.string().trim().max(2_000).optional(),
  promisedChange: z.string().trim().max(2_000).optional(),
  promiseLimits: z.string().trim().max(2_000).optional(),
}).strict()
export type BrandProfilePositioning = z.infer<typeof brandProfilePositioningSchema>

export const brandProfileVoiceSchema = z.object({
  formality: z.string().trim().min(1).max(200),
  rhythm: z.string().trim().min(1).max(400),
  contextLevel: z.string().trim().min(1).max(400),
  vocabulary: z.array(z.string().trim().min(1).max(80)).max(40),
  colloquialisms: z.array(z.string().trim().min(1).max(120)).max(40),
  humor: z.string().trim().max(400).optional(),
  emojiPolicy: z.string().trim().max(400).optional(),
}).strict()
export type BrandProfileVoice = z.infer<typeof brandProfileVoiceSchema>

export const brandProfileSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  version: z.number().int().positive(),
  status: brandProfileStatusSchema,
  synthesis: z.string().trim().min(1).max(2_000),
  business: brandProfileBusinessSchema,
  positioning: brandProfilePositioningSchema.optional(),
  voice: brandProfileVoiceSchema,
  preferredTerms: z.array(z.string().trim().min(1).max(80)).max(40),
  forbiddenTerms: z.array(z.string().trim().min(1).max(80)).max(40),
  repertoireNotes: z.string().trim().max(4_000).optional(),
  exposureLimits: z.array(z.string().trim().min(1).max(400)).max(20),
  evidenceSamples: z.array(brandProfileEvidenceSampleSchema).max(40),
  soundsLike: z.array(brandProfileExampleSchema).max(12),
  doesNotSoundLike: z.array(brandProfileExampleSchema).max(12),
  instructionsForAgents: z.string().trim().max(8_000).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()
export type BrandProfile = z.infer<typeof brandProfileSchema>

/** Draft for create/update — core identity fields required; evidence/lists optional until validate. */
export const brandProfileDraftSchema = brandProfileSchema.partial({
  id: true,
  version: true,
  status: true,
  instructionsForAgents: true,
  createdAt: true,
  updatedAt: true,
  preferredTerms: true,
  forbiddenTerms: true,
  repertoireNotes: true,
  exposureLimits: true,
  evidenceSamples: true,
  soundsLike: true,
  doesNotSoundLike: true,
  positioning: true,
}).extend({
  brandId: identifierSchema,
  synthesis: z.string().trim().min(1).max(2_000),
  business: brandProfileBusinessSchema,
  voice: brandProfileVoiceSchema,
}).strict()
export type BrandProfileDraft = z.infer<typeof brandProfileDraftSchema>

export const brandProfileValidationIssueCodeSchema = z.enum([
  'missing_synthesis',
  'missing_offer',
  'missing_voice',
  'insufficient_evidence',
  'missing_sounds_like',
  'missing_does_not_sound_like',
])
export type BrandProfileValidationIssueCode = z.infer<typeof brandProfileValidationIssueCodeSchema>

export const brandProfileValidationIssueSchema = z.object({
  code: brandProfileValidationIssueCodeSchema,
  message: z.string().trim().min(1).max(400),
}).strict()
export type BrandProfileValidationIssue = z.infer<typeof brandProfileValidationIssueSchema>

/** Max length for `instructionsForAgents` (matches brandProfileSchema). */
export const BRAND_PROFILE_INSTRUCTIONS_MAX = 8_000

/** Max evidence samples retained after merge. */
export const BRAND_PROFILE_EVIDENCE_MAX = 40
