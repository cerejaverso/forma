import type { BrandProfile } from '@forma/contracts'

export type CampaignVoiceIntent = 'draft' | 'final'

export type CampaignVoiceGateInput = {
  profile: BrandProfile | null
  allowProvisionalVoice?: boolean
  intent: CampaignVoiceIntent
}

export type CampaignVoiceGateResult =
  | { ok: true }
  | { ok: false; code: string; message: string }

/**
 * Gate Wave 1: copy/campanha com intent `final` exige Brand Profile `validated`
 * ou opt-in explícito de voz provisória (`allowProvisionalVoice`).
 * Intent `draft` sempre passa.
 */
export function assertCampaignVoiceAllowed(
  input: CampaignVoiceGateInput,
): CampaignVoiceGateResult {
  if (input.intent === 'draft') {
    return { ok: true }
  }

  const profile = input.profile
  if (!profile) {
    return {
      ok: false,
      code: 'brand_profile_required',
      message:
        'Copy final exige um perfil de marca. Crie e valide o Brand Profile, ou use intent draft.',
    }
  }

  if (profile.status === 'validated') {
    return { ok: true }
  }

  if (profile.status === 'provisional' && input.allowProvisionalVoice === true) {
    return { ok: true }
  }

  return {
    ok: false,
    code: 'provisional_voice_opt_in_required',
    message:
      'Copy final com perfil provisório exige opt-in explícito de voz provisória (allowProvisionalVoice) ou validação do Brand Profile.',
  }
}
