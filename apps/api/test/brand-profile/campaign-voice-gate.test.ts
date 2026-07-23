import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertCampaignVoiceAllowed } from '../../src/brand-profile/campaign-voice-gate.js'
import { createBrandProfile } from '../../src/domain/index.js'
import { NOW, minimalDraft } from '../domain/fixtures.js'

function provisionalProfile() {
  return createBrandProfile(minimalDraft(), {
    id: 'bp-provisional',
    now: NOW,
    previousVersion: null,
    validate: false,
  })
}

function validatedProfile() {
  return createBrandProfile(minimalDraft(), {
    id: 'bp-validated',
    now: NOW,
    previousVersion: null,
    validate: true,
  })
}

describe('assertCampaignVoiceAllowed', () => {
  it('intent draft sempre ok (mesmo sem perfil)', () => {
    const result = assertCampaignVoiceAllowed({
      profile: null,
      intent: 'draft',
    })
    assert.deepEqual(result, { ok: true })
  })

  it('intent final + perfil validated → ok', () => {
    const result = assertCampaignVoiceAllowed({
      profile: validatedProfile(),
      intent: 'final',
    })
    assert.deepEqual(result, { ok: true })
  })

  it('intent final + provisional + allowProvisionalVoice → ok', () => {
    const result = assertCampaignVoiceAllowed({
      profile: provisionalProfile(),
      allowProvisionalVoice: true,
      intent: 'final',
    })
    assert.deepEqual(result, { ok: true })
  })

  it('intent final + sem perfil ou provisional sem opt-in → fail', () => {
    const missing = assertCampaignVoiceAllowed({
      profile: null,
      intent: 'final',
    })
    assert.equal(missing.ok, false)
    if (!missing.ok) {
      assert.equal(missing.code, 'brand_profile_required')
      assert.match(missing.message, /perfil de marca/i)
    }

    const provisionalBlocked = assertCampaignVoiceAllowed({
      profile: provisionalProfile(),
      intent: 'final',
    })
    assert.equal(provisionalBlocked.ok, false)
    if (!provisionalBlocked.ok) {
      assert.equal(provisionalBlocked.code, 'provisional_voice_opt_in_required')
      assert.match(provisionalBlocked.message, /provisór/i)
      assert.match(provisionalBlocked.message, /opt-in|allowProvisionalVoice/i)
    }

    const provisionalExplicitFalse = assertCampaignVoiceAllowed({
      profile: provisionalProfile(),
      allowProvisionalVoice: false,
      intent: 'final',
    })
    assert.equal(provisionalExplicitFalse.ok, false)
    if (!provisionalExplicitFalse.ok) {
      assert.equal(provisionalExplicitFalse.code, 'provisional_voice_opt_in_required')
    }
  })
})
