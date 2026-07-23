/**
 * Applies a measured→profile proposal as a new provisional Brand Profile version.
 * Never validates; never wipes evidence (proposal already used merge).
 */
import type { BrandProfile, BrandProfileDraft } from '@forma/contracts'
import { createBrandProfile } from './brand-profile-service.js'
import type { ProfileUpdateFromMeasured } from './profile-from-measured.js'

export function draftFromMeasuredProposal(
  profile: BrandProfile,
  proposal: ProfileUpdateFromMeasured,
): BrandProfileDraft {
  return {
    brandId: profile.brandId,
    synthesis: profile.synthesis,
    business: profile.business,
    positioning: profile.positioning,
    voice: profile.voice,
    preferredTerms: profile.preferredTerms,
    forbiddenTerms: profile.forbiddenTerms,
    repertoireNotes: proposal.draftPatch.repertoireNotes,
    exposureLimits: profile.exposureLimits,
    evidenceSamples: proposal.draftPatch.evidenceSamples,
    soundsLike: profile.soundsLike,
    doesNotSoundLike: profile.doesNotSoundLike,
    instructionsForAgents: profile.instructionsForAgents,
  }
}

export function persistProfileUpdateFromMeasured(input: {
  profile: BrandProfile
  proposal: ProfileUpdateFromMeasured
  now: string
}): BrandProfile {
  const draft = draftFromMeasuredProposal(input.profile, input.proposal)
  const next = createBrandProfile(draft, {
    id: input.profile.id,
    now: input.now,
    previousVersion: input.profile.version,
    // Evidence already merged in proposal.draftPatch — do not double-merge.
    previousEvidence: undefined,
    validate: false,
  })
  return {
    ...next,
    createdAt: input.profile.createdAt,
    updatedAt: input.now,
    status: 'provisional',
  }
}
