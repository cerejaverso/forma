import {
  bastidorItemSchema,
  contentPieceSchema,
  type BastidorItem,
  type BrandProfile,
  type ContentFormat,
  type ContentFunction,
  type ContentPiece,
  type StoryScreen,
} from '@forma/contracts'
import { buildAgentInstructions } from '../brand-profile/brand-profile-service.js'
import { lintBrandVoice } from '../brand-profile/voice-linter.js'

export type ContentVoiceProfile =
  | BrandProfile
  | (Pick<BrandProfile, 'forbiddenTerms'> &
      Partial<Pick<BrandProfile, 'instructionsForAgents' | 'synthesis' | 'business' | 'voice' | 'preferredTerms' | 'exposureLimits' | 'soundsLike' | 'doesNotSoundLike'>>)

export function resolveContentVoiceBrief(profile: ContentVoiceProfile): string | undefined {
  if (profile.instructionsForAgents?.trim()) {
    return profile.instructionsForAgents.trim()
  }
  if (isFullBrandProfile(profile)) {
    return buildAgentInstructions(profile)
  }
  return undefined
}

function isFullBrandProfile(profile: ContentVoiceProfile): profile is BrandProfile {
  return Boolean(
    profile
    && 'id' in profile
    && 'brandId' in profile
    && 'version' in profile
    && 'status' in profile
    && 'synthesis' in profile
    && 'business' in profile
    && 'voice' in profile
    && 'preferredTerms' in profile
    && 'exposureLimits' in profile
    && 'evidenceSamples' in profile
    && 'soundsLike' in profile
    && 'doesNotSoundLike' in profile
    && 'createdAt' in profile
    && 'updatedAt' in profile,
  )
}

/**
 * Score prioritizes concrete detail + “vínculo” (whyItMatters / human cue)
 * over mere exposure notes.
 */
export function scoreBastidor(input: {
  scene: string
  whyItMatters?: string
  detailsToCapture: string[]
  exposureLimit?: string
}): number {
  let score = 10
  const scene = input.scene.trim()
  if (scene.length >= 40) score += 10
  if (scene.length >= 80) score += 5

  // Vínculo: why it matters to the audience / brand story
  if (input.whyItMatters?.trim()) {
    score += 30
    if (input.whyItMatters.trim().length >= 40) score += 5
  }

  // Detalhe capturável
  const details = input.detailsToCapture.map((d) => d.trim()).filter(Boolean)
  if (details.length >= 1) score += 10
  if (details.length >= 2) score += 10
  if (details.length >= 3) score += 5

  if (input.exposureLimit?.trim()) score += 5

  if (/\b(decidi|percebi|mudei|aprendi|cliente|erro|teste)\b/i.test(scene)) {
    score += 10
  }

  return Math.min(100, score)
}

export function createBastidor(
  input: Omit<BastidorItem, 'score' | 'status' | 'createdAt' | 'updatedAt'> & {
    status?: BastidorItem['status']
    now: string
  },
): BastidorItem {
  const score = scoreBastidor(input)
  const hasLinkAndDetail = Boolean(input.whyItMatters?.trim()) && input.detailsToCapture.length >= 1
  return bastidorItemSchema.parse({
    id: input.id,
    brandId: input.brandId,
    category: input.category,
    scene: input.scene,
    whyItMatters: input.whyItMatters,
    detailsToCapture: input.detailsToCapture,
    exposureLimit: input.exposureLimit,
    status: input.status ?? (score >= 60 && hasLinkAndDetail ? 'usable' : 'raw'),
    score,
    createdAt: input.now,
    updatedAt: input.now,
  })
}

export function advanceBastidorStatus(
  item: BastidorItem,
  next: BastidorItem['status'],
  now: string,
): BastidorItem {
  const order = { raw: 0, usable: 1, used: 2 } as const
  if (order[next] < order[item.status]) {
    throw new Error(`Não é possível voltar bastidor de ${item.status} para ${next}.`)
  }
  if (next === 'usable') {
    if (item.score < 50) {
      throw new Error('Bastidor com score baixo demais para usable.')
    }
    if (!item.whyItMatters?.trim() || item.detailsToCapture.length < 1) {
      throw new Error('Bastidor usable exige vínculo (whyItMatters) e ao menos 1 detalhe.')
    }
  }
  if (next === 'used' && item.status === 'raw') {
    throw new Error('Bastidor raw precisa passar por usable antes de used.')
  }
  return bastidorItemSchema.parse({ ...item, status: next, updatedAt: now })
}

export function assertStoriesProgression(
  screens: StoryScreen[] | undefined,
  fn: ContentFunction,
): void {
  const list = screens ?? []
  const count = list.length

  if (fn === 'teaser') {
    if (count < 1) throw new Error('Teaser de stories precisa de ao menos 1 tela.')
  } else if (count < 2) {
    throw new Error('Stories precisam de progressão com pelo menos 2 telas.')
  }

  const indices = list.map((screen) => screen.index)
  for (let i = 0; i < indices.length; i += 1) {
    if (indices[i] !== i + 1) {
      throw new Error('Telas de stories precisam de índices sequenciais a partir de 1.')
    }
  }

  if (fn !== 'teaser' && count >= 2) {
    const first = list[0]?.spokenOrWritten.trim().toLowerCase() ?? ''
    const last = list[list.length - 1]?.spokenOrWritten.trim().toLowerCase() ?? ''
    if (first && last && first === last) {
      throw new Error('Stories precisam de progressão: última tela não pode repetir a primeira.')
    }
    const intents = list.map((screen) => screen.intent?.trim().toLowerCase()).filter(Boolean)
    if (intents.length >= 2 && new Set(intents).size < 2) {
      throw new Error('Stories precisam de progressão de intent entre telas.')
    }
  }
}

export function createContentPiece(input: {
  id: string
  brandId: string
  argumentId: string
  format: ContentFormat
  function: ContentFunction
  title: string
  body: string
  screens?: StoryScreen[]
  cta?: string
  nextStepLegitimate?: boolean
  visualDirection?: string
  mixPillar?: 'brand' | 'edu' | 'community'
  sourceBastidorId?: string
  sourcePersonaId?: string
  profile: ContentVoiceProfile
  now: string
}): ContentPiece {
  if (input.format === 'stories') {
    assertStoriesProgression(input.screens, input.function)
  }

  const lint = lintBrandVoice({
    text: [input.body, ...(input.screens ?? []).map((screen) => screen.spokenOrWritten)].join('\n'),
    profile: { forbiddenTerms: input.profile.forbiddenTerms },
    cta: input.cta,
    nextStepLegitimate: input.nextStepLegitimate ?? false,
  })
  if (!lint.ok) {
    throw new Error(`Voice lint falhou: ${lint.issues.map((issue) => issue.code).join(', ')}`)
  }

  const voiceBrief = resolveContentVoiceBrief(input.profile)

  return contentPieceSchema.parse({
    id: input.id,
    brandId: input.brandId,
    argumentId: input.argumentId,
    format: input.format,
    function: input.function,
    title: input.title,
    body: input.body,
    screens: input.screens,
    cta: input.cta,
    nextStepLegitimate: input.nextStepLegitimate ?? false,
    visualDirection: input.visualDirection,
    mixPillar: input.mixPillar,
    voiceBrief,
    sourceBastidorId: input.sourceBastidorId,
    sourcePersonaId: input.sourcePersonaId,
    createdAt: input.now,
  })
}

export function adaptArgumentToFormats(input: {
  argumentId: string
  brandId: string
  argument: string
  function: ContentFunction
  profile: ContentVoiceProfile
  now: string
  idFactory: (format: ContentFormat) => string
  sourcePersonaId?: string
  sourceBastidorId?: string
}): ContentPiece[] {
  const baseTitle = input.argument.slice(0, 80)
  const shared = {
    brandId: input.brandId,
    argumentId: input.argumentId,
    function: input.function,
    profile: input.profile,
    now: input.now,
    sourcePersonaId: input.sourcePersonaId,
    sourceBastidorId: input.sourceBastidorId,
  }

  const feed = createContentPiece({
    ...shared,
    id: input.idFactory('feed_static'),
    format: 'feed_static',
    title: baseTitle,
    body: input.argument,
  })

  const reel = createContentPiece({
    ...shared,
    id: input.idFactory('reel'),
    format: 'reel',
    title: `${baseTitle} (reel)`,
    body: `Gancho: ${input.argument}\n\nDesenvolvimento em fala curta.\n\nFechamento com ponto de vista.`,
  })

  const stories = createContentPiece({
    ...shared,
    id: input.idFactory('stories'),
    format: 'stories',
    title: `${baseTitle} (stories)`,
    body: 'Sequência de stories',
    screens: [
      { index: 1, spokenOrWritten: `Contexto: ${input.argument}`, intent: 'abrir' },
      { index: 2, spokenOrWritten: 'Detalhe concreto e ponto de vista.', intent: 'desenvolver' },
      { index: 3, spokenOrWritten: 'Conclusão e próximo passo, se houver.', intent: 'fechar' },
    ],
  })

  const pieces = [feed, reel, stories]
  if (!pieces.every((piece) => piece.argumentId === input.argumentId)) {
    throw new Error('Adaptador 1→N deve preservar argumentId em todos os formatos.')
  }
  return pieces
}
