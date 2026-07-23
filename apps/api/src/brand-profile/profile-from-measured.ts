import type {
  BrandProfile,
  BrandProfileEvidenceSample,
  BrandProfileStatus,
} from '@forma/contracts'
import { mergeBrandProfileEvidence, nextBrandProfileVersion } from './brand-profile-service.js'

export type MeasuredCampaignMetrics = {
  impressions?: number
  reach?: number
  clicks?: number
  spend?: number
  ctr?: number
  conversions?: number
}

export type MeasuredCampaignSignal = {
  campaignId: string
  campaignTitle?: string
  measuredAt: string
  source: 'manual' | 'meta_insights'
  metrics?: MeasuredCampaignMetrics
  /** Qualitative what-worked / what-didn't notes from the marketer. */
  observations?: string[]
  patternsObserved?: string[]
}

export type BuildProfileUpdateFromMeasuredInput = {
  profile: Pick<
    BrandProfile,
    'brandId' | 'version' | 'status' | 'evidenceSamples' | 'repertoireNotes'
  >
  measured: MeasuredCampaignSignal
  /**
   * Stable evidence id. Defaults to a unique per-measurement id so existing
   * samples are never silently overwritten by id collision.
   */
  evidenceId?: string
}

export type ProfileUpdateFromMeasured = {
  /** Always provisional — measured loop never auto-validates. */
  proposedStatus: Extract<BrandProfileStatus, 'provisional'>
  previousVersion: number
  nextVersion: number
  previousProfileStatus: BrandProfileStatus
  proposedEvidence: BrandProfileEvidenceSample[]
  /** Existing ⊕ proposed via mergeBrandProfileEvidence (additive; no wipe). */
  mergedEvidence: BrandProfileEvidenceSample[]
  repertoireNotesDraft: string
  notes: string[]
  evidenceDiff: {
    addedIds: string[]
    updatedIds: string[]
    preservedIds: string[]
  }
  /** Review patch — feed into createBrandProfile with validate:false. */
  draftPatch: {
    brandId: string
    evidenceSamples: BrandProfileEvidenceSample[]
    repertoireNotes: string
  }
}

function formatMetricLine(metrics: MeasuredCampaignMetrics | undefined): string | null {
  if (!metrics) return null
  const parts: string[] = []
  if (metrics.impressions !== undefined) parts.push(`impressions=${metrics.impressions}`)
  if (metrics.reach !== undefined) parts.push(`reach=${metrics.reach}`)
  if (metrics.clicks !== undefined) parts.push(`clicks=${metrics.clicks}`)
  if (metrics.spend !== undefined) parts.push(`spend=${metrics.spend}`)
  if (metrics.ctr !== undefined) parts.push(`ctr=${metrics.ctr}`)
  if (metrics.conversions !== undefined) parts.push(`conversions=${metrics.conversions}`)
  if (!parts.length) return null
  return parts.join('; ')
}

function buildEvidenceText(measured: MeasuredCampaignSignal): string {
  const title = measured.campaignTitle?.trim() || measured.campaignId
  const lines = [
    `Sinal de performance (campanha measured): ${title}`,
    `Fonte: ${measured.source}; medido em ${measured.measuredAt}.`,
  ]
  const metricLine = formatMetricLine(measured.metrics)
  if (metricLine) lines.push(`Métricas: ${metricLine}.`)

  const observations = (measured.observations ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
  if (observations.length) {
    lines.push(`Observações: ${observations.join(' | ')}`)
  } else {
    lines.push(
      'Observações: (nenhuma qualitativa — tratar só como sinal numérico, não como voz validada).',
    )
  }

  lines.push(
    'Isto é evidência de desempenho da campanha Forma, não prova autoral de voz. Revisar antes de validar o perfil.',
  )
  return lines.join('\n')
}

function appendRepertoireNote(
  previous: string | undefined,
  measured: MeasuredCampaignSignal,
): string {
  const title = measured.campaignTitle?.trim() || measured.campaignId
  const block = [
    `[measured→perfil v?] Campanha ${title} (${measured.campaignId})`,
    `fonte=${measured.source}; em=${measured.measuredAt}`,
    'Proposta de evidência provisória — não sobrescreve o perfil até revisão/criação de nova versão.',
  ].join(' · ')

  const prior = previous?.trim()
  if (!prior) return block
  return `${prior}\n\n${block}`
}

/**
 * Builds a provisional Brand Profile update proposal from a measured campaign.
 * Uses mergeBrandProfileEvidence (never wipes existing samples). Never sets validated.
 */
export function buildProfileUpdateFromMeasured(
  input: BuildProfileUpdateFromMeasuredInput,
): ProfileUpdateFromMeasured {
  const { profile, measured } = input
  const evidenceId =
    input.evidenceId?.trim()
    || `measured-${measured.campaignId}-${measured.measuredAt}`

  const patternsObserved = [
    'performance-measured',
    measured.source,
    ...(measured.patternsObserved ?? []),
  ]
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 20)

  const proposedEvidence: BrandProfileEvidenceSample[] = [{
    id: evidenceId,
    kind: 'other',
    text: buildEvidenceText(measured),
    patternsObserved,
    evidence: 'signal',
  }]

  const existing = profile.evidenceSamples ?? []
  const existingIds = new Set(existing.map((sample) => sample.id))
  const mergedEvidence = mergeBrandProfileEvidence(existing, proposedEvidence)

  const addedIds: string[] = []
  const updatedIds: string[] = []
  for (const sample of proposedEvidence) {
    if (existingIds.has(sample.id)) updatedIds.push(sample.id)
    else addedIds.push(sample.id)
  }
  const proposedIdSet = new Set(proposedEvidence.map((sample) => sample.id))
  const preservedIds = existing
    .map((sample) => sample.id)
    .filter((id) => !proposedIdSet.has(id))

  const repertoireNotesDraft = appendRepertoireNote(profile.repertoireNotes, measured)
  const notes = [
    'Nova versão do perfil deve permanecer provisional até revisão humana.',
    'Evidências existentes foram preservadas via merge (sem overwrite silencioso do conjunto).',
    addedIds.length
      ? `Evidências novas propostas: ${addedIds.join(', ')}.`
      : 'Nenhuma evidência nova (id já existia — merge atualiza o sample homônimo).',
    updatedIds.length
      ? `Evidências atualizadas por id (revisar diff): ${updatedIds.join(', ')}.`
      : 'Nenhum sample existente foi atualizado por colisão de id.',
  ]

  return {
    proposedStatus: 'provisional',
    previousVersion: profile.version,
    nextVersion: nextBrandProfileVersion(profile.version),
    previousProfileStatus: profile.status,
    proposedEvidence,
    mergedEvidence,
    repertoireNotesDraft,
    notes,
    evidenceDiff: { addedIds, updatedIds, preservedIds },
    draftPatch: {
      brandId: profile.brandId,
      evidenceSamples: mergedEvidence,
      repertoireNotes: repertoireNotesDraft,
    },
  }
}
