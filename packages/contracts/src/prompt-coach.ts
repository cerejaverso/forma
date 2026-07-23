import { z } from 'zod'
import { brandProfileVoiceSchema } from './brand-profile.js'

/** Optional voice slice for Prompt Coach heuristics (no full BrandProfile required). */
export const promptCoachBrandVoiceSchema = z.object({
  voice: brandProfileVoiceSchema.partial().optional(),
  preferredTerms: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  forbiddenTerms: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  synthesis: z.string().trim().max(2_000).optional(),
}).strict()

export type PromptCoachBrandVoice = z.infer<typeof promptCoachBrandVoiceSchema>

export const promptCoachInputSchema = z.object({
  /** Raw briefing / prompt text to improve. */
  briefing: z.string().trim().min(1, 'Informe um briefing.').max(8_000),
  /** Explicit goal (optional; coach may infer or flag missing clarity). */
  goal: z.string().trim().min(1).max(1_000).optional(),
  /** Hard constraints the improved brief must respect. */
  constraints: z.array(z.string().trim().min(1).max(400)).max(24).optional(),
  /** Optional brand voice cues for alignment notes (heuristics only). */
  brandProfile: promptCoachBrandVoiceSchema.optional(),
}).strict()

export type PromptCoachInput = z.infer<typeof promptCoachInputSchema>

export const promptCoachOutputSchema = z.object({
  improvedBrief: z.string().trim().min(1).max(12_000),
  coachingNotes: z.array(z.string().trim().min(1).max(500)).max(40),
  risks: z.array(z.string().trim().min(1).max(500)).max(40),
  /** Always true — Prompt Coach never runs the underlying task. */
  didNotExecute: z.literal(true),
}).strict()

export type PromptCoachOutput = z.infer<typeof promptCoachOutputSchema>
