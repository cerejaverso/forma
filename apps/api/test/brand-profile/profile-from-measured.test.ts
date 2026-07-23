import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildProfileUpdateFromMeasured } from '../../src/brand-profile/profile-from-measured.js'
import { createBrandProfile } from '../../src/brand-profile/brand-profile-service.js'
import { NOW, minimalDraft } from '../domain/fixtures.js'

describe('buildProfileUpdateFromMeasured', () => {
  const profile = createBrandProfile(minimalDraft(), {
    id: 'bp-1',
    now: NOW,
    previousVersion: null,
    validate: true,
  })

  it('propõe evidência signal + notes; status provisional; nunca validated', () => {
    const update = buildProfileUpdateFromMeasured({
      profile,
      measured: {
        campaignId: 'camp_1',
        campaignTitle: 'Lançamento esmalte',
        measuredAt: NOW,
        source: 'manual',
        metrics: { impressions: 1200, clicks: 40, ctr: 0.033 },
        observations: ['Carrossel de processo gerou mais saves'],
        patternsObserved: ['processo-ressoa'],
      },
    })

    assert.equal(update.proposedStatus, 'provisional')
    assert.notEqual(update.proposedStatus, 'validated')
    assert.equal(update.previousProfileStatus, 'validated')
    assert.equal(update.previousVersion, 1)
    assert.equal(update.nextVersion, 2)
    assert.equal(update.proposedEvidence.length, 1)
    assert.equal(update.proposedEvidence[0]?.evidence, 'signal')
    assert.equal(update.proposedEvidence[0]?.kind, 'other')
    assert.match(update.proposedEvidence[0]?.text ?? '', /Lançamento esmalte/)
    assert.match(update.proposedEvidence[0]?.text ?? '', /impressions=1200/)
    assert.ok(update.proposedEvidence[0]?.patternsObserved.includes('performance-measured'))
    assert.ok(update.notes.some((note) => /provisional/i.test(note)))
    assert.ok(!update.notes.some((note) => /validat/i.test(note) && /automátic/i.test(note)))
  })

  it('merge preserva evidências existentes (sem overwrite silencioso do conjunto)', () => {
    const existingIds = profile.evidenceSamples.map((sample) => sample.id)
    const update = buildProfileUpdateFromMeasured({
      profile,
      measured: {
        campaignId: 'camp_2',
        measuredAt: '2026-07-22T18:00:00.000Z',
        source: 'meta_insights',
        metrics: { spend: 85.5, reach: 900 },
      },
    })

    for (const id of existingIds) {
      assert.ok(
        update.mergedEvidence.some((sample) => sample.id === id),
        `evidência ${id} deveria ser preservada`,
      )
      assert.ok(update.evidenceDiff.preservedIds.includes(id))
    }
    assert.equal(update.evidenceDiff.addedIds.length, 1)
    assert.equal(update.evidenceDiff.updatedIds.length, 0)
    assert.equal(update.mergedEvidence.length, existingIds.length + 1)
    assert.match(update.repertoireNotesDraft, /camp_2/)
    assert.equal(update.draftPatch.brandId, profile.brandId)
    assert.deepEqual(update.draftPatch.evidenceSamples, update.mergedEvidence)
  })

  it('evidenceId explícito colidindo só atualiza aquele sample; demais ficam intactos', () => {
    const collidingId = profile.evidenceSamples[0]!.id
    const otherId = profile.evidenceSamples[1]!.id
    const otherText = profile.evidenceSamples[1]!.text

    const update = buildProfileUpdateFromMeasured({
      profile,
      evidenceId: collidingId,
      measured: {
        campaignId: 'camp_collide',
        measuredAt: NOW,
        source: 'manual',
        observations: ['Atualização explícita do sample'],
      },
    })

    assert.deepEqual(update.evidenceDiff.updatedIds, [collidingId])
    assert.deepEqual(update.evidenceDiff.addedIds, [])
    assert.ok(update.evidenceDiff.preservedIds.includes(otherId))
    const other = update.mergedEvidence.find((sample) => sample.id === otherId)
    assert.equal(other?.text, otherText)
    const updated = update.mergedEvidence.find((sample) => sample.id === collidingId)
    assert.match(updated?.text ?? '', /camp_collide|Atualização explícita/)
    assert.equal(update.proposedStatus, 'provisional')
  })
})
