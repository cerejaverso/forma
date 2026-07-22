import {
  BRAND_PROFILE_EVIDENCE_MAX,
  BRAND_PROFILE_INSTRUCTIONS_MAX,
  brandProfileSchema,
  type BrandProfile,
  type BrandProfileDraft,
  type BrandProfileEvidenceSample,
  type BrandProfileExample,
  type BrandProfileValidationIssue,
} from '@forma/contracts'

function hasText(value: string | undefined | null): boolean {
  return Boolean(value?.trim())
}

function countEvidenceSamples(
  samples: BrandProfile['evidenceSamples'] | BrandProfileDraft['evidenceSamples'],
): number {
  return (samples ?? []).filter((sample) => hasText(sample?.text)).length
}

function countExamples(
  examples: BrandProfileExample[] | undefined,
): number {
  return (examples ?? []).filter((item) => hasText(item?.example)).length
}

/**
 * Next monotonic brand-profile version.
 * Non-finite / <1 values restart at v1; fractions truncate toward zero before bump.
 */
export function nextBrandProfileVersion(current: number | null | undefined): number {
  if (typeof current !== 'number' || !Number.isFinite(current) || current < 1) {
    return 1
  }
  return Math.trunc(current) + 1
}

export function collectBrandProfileValidationIssues(
  profile: Pick<
    BrandProfile | BrandProfileDraft,
    'synthesis' | 'business' | 'voice' | 'evidenceSamples' | 'soundsLike' | 'doesNotSoundLike'
  >,
): BrandProfileValidationIssue[] {
  const issues: BrandProfileValidationIssue[] = []

  if (!hasText(profile.synthesis)) {
    issues.push({
      code: 'missing_synthesis',
      message: 'Inclua uma síntese reconhecível da marca.',
    })
  }
  if (!hasText(profile.business?.offer)) {
    issues.push({
      code: 'missing_offer',
      message: 'Informe a oferta principal.',
    })
  }
  if (
    !hasText(profile.voice?.formality)
    || !hasText(profile.voice?.rhythm)
    || !hasText(profile.voice?.contextLevel)
  ) {
    issues.push({
      code: 'missing_voice',
      message: 'Defina formalidade, ritmo e nível de contexto da voz.',
    })
  }
  if (countEvidenceSamples(profile.evidenceSamples) < 2) {
    issues.push({
      code: 'insufficient_evidence',
      message: 'Anexe pelo menos duas evidências autorais.',
    })
  }
  if (countExamples(profile.soundsLike) < 1) {
    issues.push({
      code: 'missing_sounds_like',
      message: 'Inclua ao menos um exemplo “soa como a marca”.',
    })
  }
  if (countExamples(profile.doesNotSoundLike) < 1) {
    issues.push({
      code: 'missing_does_not_sound_like',
      message: 'Inclua ao menos um exemplo “não soa como a marca”.',
    })
  }

  return issues
}

export function canValidateBrandProfile(
  profile: Pick<
    BrandProfile | BrandProfileDraft,
    'synthesis' | 'business' | 'voice' | 'evidenceSamples' | 'soundsLike' | 'doesNotSoundLike'
  >,
): boolean {
  return collectBrandProfileValidationIssues(profile).length === 0
}

function uniquePreserveOrder(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed) continue
    const key = trimmed.toLocaleLowerCase('pt-BR')
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

/**
 * Merge evidence by id: incoming overwrites scalar fields; patternsObserved union (cap 20).
 * Does not invent samples — only transforms provided input. Caps at BRAND_PROFILE_EVIDENCE_MAX.
 */
export function mergeBrandProfileEvidence(
  existing: BrandProfileEvidenceSample[],
  incoming: BrandProfileEvidenceSample[],
): BrandProfileEvidenceSample[] {
  const byId = new Map<string, BrandProfileEvidenceSample>()

  for (const sample of existing) {
    if (!sample?.id) continue
    byId.set(sample.id, sample)
  }

  for (const sample of incoming) {
    if (!sample?.id) continue
    const previous = byId.get(sample.id)
    if (!previous) {
      byId.set(sample.id, sample)
      continue
    }
    byId.set(sample.id, {
      ...previous,
      ...sample,
      patternsObserved: uniquePreserveOrder([
        ...previous.patternsObserved,
        ...sample.patternsObserved,
      ]).slice(0, 20),
    })
  }

  return [...byId.values()].slice(0, BRAND_PROFILE_EVIDENCE_MAX)
}

function joinList(label: string, values: string[], separator = ', '): string | null {
  const cleaned = uniquePreserveOrder(values)
  if (!cleaned.length) return null
  return `${label}: ${cleaned.join(separator)}`
}

/**
 * Compact agent-facing instructions from profile fields only (no invented brand claims).
 * Truncates to BRAND_PROFILE_INSTRUCTIONS_MAX to satisfy brandProfileSchema.
 */
export function buildAgentInstructions(profile: BrandProfile): string {
  const lines: string[] = [
    `Marca: síntese — ${profile.synthesis.trim()}`,
    `Oferta: ${profile.business.offer.trim()}`,
    `Público: ${profile.business.audience.trim()}`,
    `Voz: formalidade=${profile.voice.formality.trim()}; ritmo=${profile.voice.rhythm.trim()}; contexto=${profile.voice.contextLevel.trim()}`,
  ]

  const vocabulary = joinList('Vocabulário preferido', profile.voice.vocabulary)
  if (vocabulary) lines.push(vocabulary)

  const colloquialisms = joinList('Coloquialismos', profile.voice.colloquialisms)
  if (colloquialisms) lines.push(colloquialisms)

  if (hasText(profile.voice.humor)) {
    lines.push(`Humor: ${profile.voice.humor!.trim()}`)
  }
  if (hasText(profile.voice.emojiPolicy)) {
    lines.push(`Emoji: ${profile.voice.emojiPolicy!.trim()}`)
  }

  const preferred = joinList('Termos preferidos', profile.preferredTerms)
  if (preferred) lines.push(preferred)

  const forbidden = joinList('Termos proibidos', profile.forbiddenTerms)
  if (forbidden) lines.push(forbidden)

  const exposure = joinList('Limites de exposição', profile.exposureLimits, '; ')
  if (exposure) lines.push(exposure)

  if (profile.positioning && hasText(profile.positioning.beliefs)) {
    lines.push(`Posicionamento: ${profile.positioning.beliefs.trim()}`)
  }
  if (hasText(profile.repertoireNotes)) {
    lines.push(`Repertório: ${profile.repertoireNotes!.trim()}`)
  }

  for (const sample of profile.soundsLike.slice(0, 3)) {
    if (!hasText(sample.example)) continue
    const why = hasText(sample.why) ? ` (${sample.why.trim()})` : ''
    lines.push(`Soa como: "${sample.example.trim()}"${why}`)
  }
  for (const sample of profile.doesNotSoundLike.slice(0, 3)) {
    if (!hasText(sample.example)) continue
    const why = hasText(sample.why) ? ` (${sample.why.trim()})` : ''
    lines.push(`Não soa como: "${sample.example.trim()}"${why}`)
  }

  lines.push('Nunca invente depoimentos, preços, urgência falsa ou escassez fabricada.')

  const text = lines.join('\n')
  if (text.length <= BRAND_PROFILE_INSTRUCTIONS_MAX) return text
  return `${text.slice(0, BRAND_PROFILE_INSTRUCTIONS_MAX - 1).trimEnd()}…`
}

export function createBrandProfile(
  draft: BrandProfileDraft,
  options: {
    id: string
    now: string
    previousVersion?: number | null
    validate?: boolean
    previousEvidence?: BrandProfileEvidenceSample[]
  },
): BrandProfile {
  const validate = options.validate ?? false
  if (validate && !canValidateBrandProfile(draft)) {
    const issues = collectBrandProfileValidationIssues(draft)
    throw new Error(`Perfil incompleto para validação: ${issues.map((issue) => issue.code).join(', ')}`)
  }

  const evidenceSamples = options.previousEvidence?.length
    ? mergeBrandProfileEvidence(options.previousEvidence, draft.evidenceSamples ?? [])
    : (draft.evidenceSamples ?? [])

  const base: BrandProfile = {
    id: options.id,
    brandId: draft.brandId,
    version: nextBrandProfileVersion(options.previousVersion),
    status: validate ? 'validated' : 'provisional',
    synthesis: draft.synthesis,
    business: draft.business,
    positioning: draft.positioning,
    voice: draft.voice,
    preferredTerms: draft.preferredTerms ?? [],
    forbiddenTerms: draft.forbiddenTerms ?? [],
    repertoireNotes: draft.repertoireNotes,
    exposureLimits: draft.exposureLimits ?? [],
    evidenceSamples,
    soundsLike: draft.soundsLike ?? [],
    doesNotSoundLike: draft.doesNotSoundLike ?? [],
    createdAt: options.now,
    updatedAt: options.now,
  }

  const withInstructions: BrandProfile = {
    ...base,
    instructionsForAgents: buildAgentInstructions(base),
  }

  return brandProfileSchema.parse(withInstructions)
}
