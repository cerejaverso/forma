import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { diffBrandProfiles } from '../../src/brand-profile/brand-profile-diff.js'
import type { BrandProfile } from '@forma/contracts'

function baseProfile(overrides: Partial<BrandProfile> = {}): BrandProfile {
  const now = '2026-07-23T12:00:00.000Z'
  return {
    id: 'bp_1',
    brandId: 'brand_1',
    version: 1,
    status: 'provisional',
    synthesis: 'Síntese A',
    business: {
      offer: 'Oferta A',
      audience: 'Público A',
      stage: 'validação',
    },
    voice: {
      formality: 'próxima',
      rhythm: 'curto',
      contextLevel: 'médio',
      vocabulary: [],
      colloquialisms: [],
    },
    preferredTerms: ['bastidores'],
    forbiddenTerms: [],
    exposureLimits: [],
    evidenceSamples: [],
    soundsLike: [],
    doesNotSoundLike: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('diffBrandProfiles', () => {
  it('lista mudanças de campos entre versões', () => {
    const from = baseProfile({ version: 1 })
    const to = baseProfile({
      version: 2,
      synthesis: 'Síntese B',
      preferredTerms: ['bastidores', 'prova real'],
      status: 'validated',
    })
    const diff = diffBrandProfiles(from, to)
    assert.equal(diff.fromVersion, 1)
    assert.equal(diff.toVersion, 2)
    assert.ok(diff.changes.some((change) => change.path === 'synthesis'))
    assert.ok(diff.changes.some((change) => change.path === 'preferredTerms'))
    assert.ok(diff.changes.some((change) => change.path === 'status'))
    assert.ok(!diff.changes.some((change) => change.path === 'business.offer'))
  })
})
