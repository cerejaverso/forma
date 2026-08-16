import {
  personaMapSchema,
  type PersonaClaim,
  type PersonaMap,
} from '@forma/contracts'

const CLAIM_FIELDS = [
  'context',
  'problems',
  'desires',
  'objections',
  'buyingBehavior',
  'languageNotes',
] as const satisfies ReadonlyArray<keyof PersonaMap>

export type PersonaClaimField = (typeof CLAIM_FIELDS)[number]

export function listPersonaClaims(map: PersonaMap): PersonaClaim[] {
  return CLAIM_FIELDS.flatMap((field) => map[field])
}

/** Splits persona claims into evidence-backed vs hypothesis buckets. */
export function partitionPersonaClaims(map: PersonaMap): {
  supported: PersonaClaim[]
  hypothesis: PersonaClaim[]
} {
  const supported: PersonaClaim[] = []
  const hypothesis: PersonaClaim[] = []
  for (const claim of listPersonaClaims(map)) {
    if (claim.status === 'supported') supported.push(claim)
    else hypothesis.push(claim)
  }
  return { supported, hypothesis }
}

export function createPersonaMap(
  input: Omit<PersonaMap, 'createdAt' | 'updatedAt' | 'researchSegmentIds'> & {
    researchSegmentIds?: string[]
    now: string
  },
): PersonaMap {
  const claims = CLAIM_FIELDS.flatMap((field) => input[field] ?? [])
  if (claims.length === 0) {
    throw new Error('Persona map precisa de ao menos uma claim (supported ou hypothesis).')
  }

  for (const claim of claims) {
    if (claim.status === 'supported' && !claim.evidenceNote?.trim()) {
      throw new Error('Uma afirmação comprovada precisa da nota de evidência.')
    }
  }

  return personaMapSchema.parse({
    id: input.id,
    brandId: input.brandId,
    name: input.name,
    summary: input.summary,
    context: input.context,
    problems: input.problems,
    desires: input.desires,
    objections: input.objections,
    buyingBehavior: input.buyingBehavior,
    languageNotes: input.languageNotes,
    researchSegmentIds: input.researchSegmentIds ?? [],
    centralMessage: input.centralMessage,
    createdAt: input.now,
    updatedAt: input.now,
  })
}

export function linkPersonaToResearchSegments(
  map: PersonaMap,
  segmentIds: string[],
  now: string,
): PersonaMap {
  const merged = [...new Set([...map.researchSegmentIds, ...segmentIds.map((id) => id.trim()).filter(Boolean)])]
  return personaMapSchema.parse({
    ...map,
    researchSegmentIds: merged,
    updatedAt: now,
  })
}
