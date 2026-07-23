import { z } from 'zod'

const identifierSchema = z.string().trim().min(1).max(128)
const isoDateTimeSchema = z.string().datetime({ offset: true })

/** Manual Instagram profile audit dimensions (Wave 3.0 — no Graph auto). */
export const igAuditDimensionSchema = z.enum([
  'bio',
  'grid',
  'cta',
  'voice_consistency',
  'highlights',
  'profile_photo',
  'content_mix',
  'posting_cadence',
])
export type IgAuditDimension = z.infer<typeof igAuditDimensionSchema>

export const IG_AUDIT_DIMENSIONS = igAuditDimensionSchema.options

export const igAuditStatusSchema = z.enum(['draft', 'completed'])
export type IgAuditStatus = z.infer<typeof igAuditStatusSchema>

/** Per-dimension checklist score (0–10) with optional note. */
export const igAuditScoreItemSchema = z.object({
  dimension: igAuditDimensionSchema,
  score: z.number().min(0).max(10),
  note: z.string().trim().max(800).optional(),
}).strict()
export type IgAuditScoreItem = z.infer<typeof igAuditScoreItemSchema>

export const igAuditSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  status: igAuditStatusSchema,
  /** Checklist scores — draft may be partial; completed requires all dimensions. */
  scores: z.array(igAuditScoreItemSchema).max(IG_AUDIT_DIMENSIONS.length),
  notes: z.string().trim().max(4_000).optional(),
  /** Mean of present scores, rounded to 1 decimal; null when empty. */
  overallScore: z.number().min(0).max(10).nullable(),
  handle: z.string().trim().max(80).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  completedAt: isoDateTimeSchema.optional(),
}).strict().superRefine((value, context) => {
  const seen = new Set<string>()
  for (const item of value.scores) {
    if (seen.has(item.dimension)) {
      context.addIssue({
        code: 'custom',
        path: ['scores'],
        message: `Dimensão duplicada: ${item.dimension}.`,
      })
      return
    }
    seen.add(item.dimension)
  }

  if (value.status === 'completed') {
    for (const dimension of IG_AUDIT_DIMENSIONS) {
      if (!seen.has(dimension)) {
        context.addIssue({
          code: 'custom',
          path: ['scores'],
          message: `Auditoria completed exige score em: ${dimension}.`,
        })
      }
    }
    if (!value.completedAt) {
      context.addIssue({
        code: 'custom',
        path: ['completedAt'],
        message: 'Auditoria completed exige completedAt.',
      })
    }
  }
})
export type IgAudit = z.infer<typeof igAuditSchema>

/** Create/update body — brandId/timestamps filled by service. */
export const igAuditDraftSchema = z.object({
  id: identifierSchema.optional(),
  handle: z.string().trim().max(80).optional(),
  scores: z.array(igAuditScoreItemSchema).max(IG_AUDIT_DIMENSIONS.length).default([]),
  notes: z.string().trim().max(4_000).optional(),
  status: igAuditStatusSchema.optional(),
}).strict()
export type IgAuditDraft = z.infer<typeof igAuditDraftSchema>
