import type { PromptCoachOutput } from '@forma/contracts'
import { coachPrompt } from './prompt-coach-service.js'

export type CreativeCoachPostInput = {
  objective: string
  hook: string
  caption: string
  cta: string
  creativeBrief: string
}

export type CreativeCoachBrandInput = {
  voice?: string
  preferredTerms?: string[]
  forbiddenTerms?: string[]
  /** From Brand Aesthetic Guide / craft_image_brief — soft photography constraints. */
  visualStyle?: string
  imageNegatives?: string[]
}

export type CreativeCoachDirection = {
  /** Short lines appended to the image-generation prompt (not the markdown brief). */
  directives: string[]
  risks: string[]
  coachingNotes: string[]
  /** True when forbidden brand terms appear in the creative corpus. */
  blocked: boolean
  blockReasons: string[]
}

function buildBriefing(post: CreativeCoachPostInput): string {
  return [
    post.creativeBrief.trim(),
    post.hook.trim() ? `Gancho: ${post.hook.trim()}` : '',
    post.caption.trim() ? `Legenda: ${post.caption.trim()}` : '',
    post.cta.trim() ? `CTA: ${post.cta.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function directivesFromCoach(
  coached: PromptCoachOutput,
  brand: CreativeCoachBrandInput,
): string[] {
  const directives: string[] = []

  if (coached.risks.some((risk) => /CTA/i.test(risk))) {
    directives.push(
      'Garanta um CTA visual/textual claro e um próximo passo legítimo na peça.',
    )
  }
  if (coached.risks.some((risk) => /objetivo/i.test(risk))) {
    directives.push(
      'Deixe o objetivo da peça óbvio na composição (benefício + para quem).',
    )
  }
  if (coached.risks.some((risk) => /Ambiguidade|Quantidade imprecisa|Prazo implícito/i.test(risk))) {
    directives.push(
      'Evite composição genérica; privilegie um conceito concreto e específico.',
    )
  }

  const preferredNote = coached.coachingNotes.find((note) =>
    /Termos preferidos ainda ausentes/i.test(note),
  )
  if (preferredNote) directives.push(preferredNote)

  const voice = brand.voice?.trim()
  if (voice) {
    directives.push(`Preserve o tom de voz da marca: ${voice}.`)
  }

  const visualStyle = brand.visualStyle?.trim()
  if (visualStyle) {
    directives.push(`Estilo visual / fotografia: ${visualStyle}.`)
  }

  const negatives = (brand.imageNegatives ?? []).map((item) => item.trim()).filter(Boolean)
  if (negatives.length) {
    directives.push(`Evite no criativo: ${negatives.slice(0, 8).join('; ')}.`)
  }

  return [...new Set(directives)].slice(0, 10)
}

/**
 * Internal Prompt Coach for campaign creatives.
 * Validates voice risks and returns short prompt directives — never executes generation.
 */
export function coachCreativeDirection(
  post: CreativeCoachPostInput,
  brand: CreativeCoachBrandInput = {},
): CreativeCoachDirection {
  const briefing = buildBriefing(post)
  const goal = post.objective.trim() || undefined

  const coached = coachPrompt({
    briefing: briefing || 'Direção de criativo sem briefing explícito.',
    goal,
    brandProfile: {
      voice: brand.voice?.trim() ? { formality: brand.voice.trim() } : undefined,
      preferredTerms: brand.preferredTerms,
      forbiddenTerms: brand.forbiddenTerms,
    },
  })

  const blockReasons = coached.risks.filter((risk) => /termo proibido/i.test(risk))
  const coachingNotes = coached.coachingNotes.filter(
    (note) => !/n[aã]o executa/i.test(note),
  )

  return {
    directives: directivesFromCoach(coached, brand),
    risks: coached.risks,
    coachingNotes,
    blocked: blockReasons.length > 0,
    blockReasons,
  }
}
