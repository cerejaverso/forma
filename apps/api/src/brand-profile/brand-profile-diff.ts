import type { BrandProfile } from '@forma/contracts'

export type BrandProfileFieldChange = {
  path: string
  before: string | null
  after: string | null
}

export type BrandProfileDiff = {
  fromVersion: number
  toVersion: number
  changes: BrandProfileFieldChange[]
}

function asText(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed ? trimmed : null
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function pushChange(
  changes: BrandProfileFieldChange[],
  path: string,
  before: unknown,
  after: unknown,
) {
  const left = asText(before)
  const right = asText(after)
  if (left === right) return
  changes.push({ path, before: left, after: right })
}

/**
 * Shallow+structured diff between two BrandProfile snapshots (for history UI).
 * Does not invent content — only reports field paths that changed.
 */
export function diffBrandProfiles(
  from: BrandProfile,
  to: BrandProfile,
): BrandProfileDiff {
  const changes: BrandProfileFieldChange[] = []

  pushChange(changes, 'status', from.status, to.status)
  pushChange(changes, 'synthesis', from.synthesis, to.synthesis)
  pushChange(changes, 'business.offer', from.business.offer, to.business.offer)
  pushChange(changes, 'business.audience', from.business.audience, to.business.audience)
  pushChange(changes, 'business.stage', from.business.stage, to.business.stage)
  pushChange(changes, 'business.differentiators', from.business.differentiators, to.business.differentiators)
  pushChange(changes, 'positioning', from.positioning, to.positioning)
  pushChange(changes, 'voice.formality', from.voice.formality, to.voice.formality)
  pushChange(changes, 'voice.rhythm', from.voice.rhythm, to.voice.rhythm)
  pushChange(changes, 'voice.contextLevel', from.voice.contextLevel, to.voice.contextLevel)
  pushChange(changes, 'voice.humor', from.voice.humor, to.voice.humor)
  pushChange(changes, 'preferredTerms', from.preferredTerms, to.preferredTerms)
  pushChange(changes, 'forbiddenTerms', from.forbiddenTerms, to.forbiddenTerms)
  pushChange(changes, 'repertoireNotes', from.repertoireNotes, to.repertoireNotes)
  pushChange(changes, 'exposureLimits', from.exposureLimits, to.exposureLimits)
  pushChange(changes, 'evidenceSamples', from.evidenceSamples, to.evidenceSamples)
  pushChange(changes, 'soundsLike', from.soundsLike, to.soundsLike)
  pushChange(changes, 'doesNotSoundLike', from.doesNotSoundLike, to.doesNotSoundLike)
  pushChange(changes, 'instructionsForAgents', from.instructionsForAgents, to.instructionsForAgents)

  return {
    fromVersion: from.version,
    toVersion: to.version,
    changes,
  }
}
