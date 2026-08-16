import type { BrandResearchReport, BrandResearchSnapshot } from '@forma/contracts'
import type { Brand } from '../types'
import type { BrandProfile } from './types'

export type ProfileFieldSource = 'brand' | 'research' | 'default'

export type ProfileProposal = {
  synthesis: string
  offer: string
  audience: string
  stage: string
  differentiators?: string
  beliefs?: string
  tensions?: string
  formality: string
  rhythm: string
  contextLevel: string
  humor?: string
  preferredTerms: string[]
  forbiddenTerms: string[]
  exposureLimits: string[]
  repertoireNotes?: string
  sources: Partial<Record<keyof Omit<ProfileProposal, 'sources'>, ProfileFieldSource>>
}

function clip(value: string | undefined, max: number) {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) return ''
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed
}

function firstInsightStatements(section: { summary: string; insights: Array<{ statement: string }> } | undefined, max = 2) {
  if (!section) return ''
  const fromInsights = section.insights.slice(0, max).map((item) => item.statement.trim()).filter(Boolean)
  if (fromInsights.length) return fromInsights.join(' ')
  return section.summary.trim()
}

function parseVoiceHints(voiceProse: string | undefined) {
  const text = voiceProse?.trim() ?? ''
  if (!text) {
    return {
      formality: 'próxima',
      rhythm: 'frases médias',
      contextLevel: 'assume contexto geral do mercado',
      humor: undefined as string | undefined,
      source: 'default' as ProfileFieldSource,
    }
  }
  return {
    formality: clip(text, 200) || 'próxima',
    rhythm: 'frases médias',
    contextLevel: 'assume contexto geral do mercado',
    humor: undefined as string | undefined,
    source: 'brand' as ProfileFieldSource,
  }
}

/**
 * Uma proposta de Perfil a partir da marca + relatório de pesquisa.
 * Não inventa: só mapeia o que já existe. Campos vazios ficam explícitos.
 */
export function proposeProfileFromSources(
  brand: Brand,
  research: BrandResearchSnapshot | null | undefined,
): ProfileProposal {
  const report = research?.status === 'ready' || research?.reviewStatus === 'approved'
    ? research.report
    : research?.report ?? null
  const typed = report as BrandResearchReport | null

  const sources: ProfileProposal['sources'] = {}
  const voiceFromBrand = parseVoiceHints(brand.voice)

  const synthesisFromResearch = clip(typed?.executiveSummary, 2_000)
  const synthesisFromBrand = clip(brand.description, 2_000)
  const synthesis = synthesisFromResearch || synthesisFromBrand || `Marca ${brand.name || 'sem nome'} — síntese ainda provisória.`
  sources.synthesis = synthesisFromResearch ? 'research' : synthesisFromBrand ? 'brand' : 'default'

  const offerFromResearch = clip(typed?.offers.summary, 2_000)
  const offerFromBrand = clip(brand.offer, 2_000)
  const offer = offerFromResearch || offerFromBrand || 'Oferta principal a detalhar'
  sources.offer = offerFromResearch ? 'research' : offerFromBrand ? 'brand' : 'default'

  const audienceFromResearch = typed?.audienceSegments?.[0]
    ? clip(
      [typed.audienceSegments[0].summary, typed.audienceSegments[0].pains?.slice(0, 2).join('; ')].filter(Boolean).join(' — '),
      2_000,
    )
    : ''
  const audienceFromBrand = clip(brand.audience, 2_000)
  const audience = audienceFromResearch || audienceFromBrand || 'Público prioritário a detalhar'
  sources.audience = audienceFromResearch ? 'research' : audienceFromBrand ? 'brand' : 'default'

  const differentiatorsFromResearch = clip(firstInsightStatements(typed?.positioning), 2_000)
  const differentiatorsFromBrand = clip(brand.differentiators, 2_000)
  const differentiators = differentiatorsFromResearch || differentiatorsFromBrand || undefined
  if (differentiators) {
    sources.differentiators = differentiatorsFromResearch ? 'research' : 'brand'
  }

  const beliefsFromResearch = clip(typed?.positioning.summary, 2_000)
  const beliefs = beliefsFromResearch || undefined
  if (beliefs) sources.beliefs = 'research'

  const tensionsFromResearch = clip(
    typed?.positioning.insights?.slice(0, 2).map((item) => item.statement).join(' ') || typed?.openQuestions?.slice(0, 2).join(' '),
    2_000,
  )
  const tensions = tensionsFromResearch || undefined
  if (tensions) sources.tensions = 'research'

  const voiceFromResearch = clip(typed?.voiceAndContent.summary, 400)
  const formality = voiceFromResearch || voiceFromBrand.formality
  const rhythm = voiceFromBrand.rhythm
  const contextLevel = voiceFromBrand.contextLevel
  const humor = voiceFromResearch ? undefined : voiceFromBrand.humor
  sources.formality = voiceFromResearch ? 'research' : voiceFromBrand.source
  sources.rhythm = voiceFromBrand.source
  sources.contextLevel = voiceFromBrand.source
  if (humor) sources.humor = voiceFromBrand.source

  const preferredTerms = brand.preferredTerms?.length ? [...brand.preferredTerms] : []
  if (preferredTerms.length) sources.preferredTerms = 'brand'

  const forbiddenFromBrand = brand.forbiddenTerms?.length ? [...brand.forbiddenTerms] : []
  const forbiddenFromResearch = (typed?.watchouts ?? []).map((item) => clip(item, 80)).filter(Boolean)
  const forbiddenTerms = [...new Set([...forbiddenFromBrand, ...forbiddenFromResearch])].slice(0, 40)
  if (forbiddenTerms.length) {
    sources.forbiddenTerms = forbiddenFromBrand.length ? 'brand' : 'research'
  }

  const exposureFromBrand = brand.guardrails?.trim()
    ? brand.guardrails.split(/\r?\n/).map((item) => item.trim()).filter(Boolean)
    : []
  const exposureFromResearch = (typed?.watchouts ?? []).map((item) => clip(item, 400)).filter(Boolean)
  const exposureLimits = [...new Set([...exposureFromBrand, ...exposureFromResearch])].slice(0, 20)
  if (exposureLimits.length) {
    sources.exposureLimits = exposureFromBrand.length ? 'brand' : 'research'
  }

  const repertoireNotes = clip(brand.proofPoints, 4_000) || undefined
  if (repertoireNotes) sources.repertoireNotes = 'brand'

  return {
    synthesis,
    offer,
    audience,
    stage: 'validação',
    differentiators,
    beliefs,
    tensions,
    formality: clip(formality, 200) || 'próxima',
    rhythm: clip(rhythm, 400) || 'frases médias',
    contextLevel: clip(contextLevel, 400) || 'assume contexto geral do mercado',
    humor: humor ? clip(humor, 400) : undefined,
    preferredTerms,
    forbiddenTerms,
    exposureLimits,
    repertoireNotes,
    sources,
  }
}

export function sourceLabel(source: ProfileFieldSource | undefined) {
  switch (source) {
    case 'research':
      return 'Pesquisa'
    case 'brand':
      return 'Marca'
    default:
      return 'Provisório'
  }
}

/** Merge proposal + existing profile calibration (examples/evidence). */
export function mergeProposalIntoProfile(
  base: BrandProfile,
  proposal: ProfileProposal,
  calibration: {
    soundsLike: BrandProfile['soundsLike']
    doesNotSoundLike: BrandProfile['doesNotSoundLike']
    evidenceSamples: BrandProfile['evidenceSamples']
  },
): BrandProfile {
  return {
    ...base,
    synthesis: proposal.synthesis,
    business: {
      offer: proposal.offer,
      audience: proposal.audience,
      stage: proposal.stage,
      differentiators: proposal.differentiators,
      constraints: proposal.exposureLimits[0],
    },
    positioning: proposal.beliefs
      ? {
          beliefs: proposal.beliefs,
          tensions: proposal.tensions,
        }
      : base.positioning,
    voice: {
      formality: proposal.formality,
      rhythm: proposal.rhythm,
      contextLevel: proposal.contextLevel,
      vocabulary: base.voice.vocabulary,
      colloquialisms: base.voice.colloquialisms,
      humor: proposal.humor,
      emojiPolicy: base.voice.emojiPolicy,
    },
    preferredTerms: proposal.preferredTerms,
    forbiddenTerms: proposal.forbiddenTerms,
    repertoireNotes: proposal.repertoireNotes,
    exposureLimits: proposal.exposureLimits,
    soundsLike: calibration.soundsLike,
    doesNotSoundLike: calibration.doesNotSoundLike,
    evidenceSamples: calibration.evidenceSamples,
    status: 'provisional',
    updatedAt: new Date().toISOString(),
  }
}
