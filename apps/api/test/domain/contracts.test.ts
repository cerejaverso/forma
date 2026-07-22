import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  META_CONNECT_V1_SCOPES,
  brandProfileSchema,
  competitorAdSnapshotSchema,
  contentPieceSchema,
  metaConnectionSchema,
  metaInsightRowSchema,
} from '@forma/contracts'
import { NOW, minimalDraft } from './fixtures.js'
import { createBrandProfile } from '../../src/domain/index.js'

describe('contracts schemas', () => {
  it('exporta scopes v1 estáveis', () => {
    assert.ok(META_CONNECT_V1_SCOPES.includes('ads_read'))
    assert.ok(!META_CONNECT_V1_SCOPES.includes('ads_management' as never))
  })

  it('valida brand profile / content / meta objects', () => {
    const profile = createBrandProfile(minimalDraft(), { id: 'bp', now: NOW, validate: true })
    assert.doesNotThrow(() => brandProfileSchema.parse(profile))

    assert.doesNotThrow(() => contentPieceSchema.parse({
      id: 'c1',
      brandId: 'brand_1',
      argumentId: 'a1',
      format: 'feed_static',
      function: 'education',
      title: 'Título',
      body: 'Corpo',
      nextStepLegitimate: false,
      createdAt: NOW,
    }))

    assert.doesNotThrow(() => metaConnectionSchema.parse({
      id: 'conn',
      brandId: 'brand_1',
      userId: 'user_1',
      status: 'connected',
      scopes: ['ads_read'],
      assets: { adAccountIds: ['act_1'] },
      connectedAt: NOW,
      updatedAt: NOW,
      lastError: null,
    }))

    assert.doesNotThrow(() => metaInsightRowSchema.parse({
      id: 'r1',
      connectionId: 'conn',
      accountScope: 'owned',
      level: 'ad',
      externalId: 'ad_1',
      dateStart: '2026-07-01',
      dateStop: '2026-07-01',
      spend: 10,
      rawMissing: [],
    }))

    assert.doesNotThrow(() => competitorAdSnapshotSchema.parse({
      id: 's1',
      brandId: 'brand_1',
      competitorName: 'Y',
      source: 'assisted_import',
      coverage: 'assisted_recommended',
      bodies: ['oi'],
      platforms: [],
      active: true,
      importedAt: NOW,
    }))
  })
})
