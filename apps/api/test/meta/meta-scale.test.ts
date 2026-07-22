import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CompetitorAdSnapshot } from '@forma/contracts'
import {
  computeScaleSignals,
  scaleSignalsHaveDishonestCopy,
  scaleSignalsMentionRoas,
} from '../../src/meta/scale-signals.js'
import { NOW } from '../domain/fixtures.js'

function ad(partial: Partial<CompetitorAdSnapshot> & Pick<CompetitorAdSnapshot, 'id' | 'bodies' | 'active'>): CompetitorAdSnapshot {
  return {
    brandId: 'brand_1',
    competitorName: 'X',
    source: 'assisted_import',
    coverage: 'assisted_recommended',
    platforms: ['INSTAGRAM'],
    importedAt: NOW,
    ...partial,
  }
}

describe('scale signals', () => {
  it('sinais são proxy e não usam palavra ROAS', () => {
    const signals = computeScaleSignals([
      ad({
        id: '1',
        bodies: ['copy a'],
        deliveryStart: '2026-01-01T00:00:00.000Z',
        active: true,
      }),
      ad({
        id: '2',
        bodies: ['copy b'],
        deliveryStart: '2026-07-20T00:00:00.000Z',
        active: true,
      }),
    ], new Date('2026-07-22T00:00:00.000Z'))

    assert.ok(signals.every((signal) => signal.confidence === 'proxy'))
    assert.equal(scaleSignalsMentionRoas(signals), false)
    assert.equal(scaleSignalsHaveDishonestCopy(signals), false)
    assert.equal(signals.find((s) => s.kind === 'active_ad_count')?.value, 2)
    assert.equal(signals.find((s) => s.kind === 'long_running')?.value, 1)
    assert.equal(signals.find((s) => s.kind === 'creative_variants')?.value, 2)

    for (const signal of signals) {
      assert.doesNotMatch(`${signal.label} ${signal.explanation}`, /\bROAS\b/i)
      assert.doesNotMatch(`${signal.label} ${signal.explanation}`, /confirmed_spend/i)
    }
  })

  it('amostra vazia e inativos → zeros honestos', () => {
    const empty = computeScaleSignals([])
    assert.ok(empty.every((s) => s.confidence === 'proxy'))
    assert.equal(empty.find((s) => s.kind === 'active_ad_count')?.value, 0)
    assert.equal(empty.find((s) => s.kind === 'creative_variants')?.value, 0)

    const inactive = computeScaleSignals([
      ad({
        id: 'old',
        bodies: ['foi'],
        deliveryStart: '2025-01-01T00:00:00.000Z',
        active: false,
      }),
    ], new Date('2026-07-22T00:00:00.000Z'))
    assert.equal(inactive.find((s) => s.kind === 'active_ad_count')?.value, 0)
    assert.equal(inactive.find((s) => s.kind === 'long_running')?.value, 0)
    assert.equal(inactive.find((s) => s.kind === 'creative_variants')?.value, 1)
  })

  it('dedupe de copy case-insensitive; deliveryStart inválido não conta long_running', () => {
    const signals = computeScaleSignals([
      ad({
        id: '1',
        bodies: ['  Promo  ', 'promo'],
        deliveryStart: 'not-a-date',
        active: true,
      }),
      ad({
        id: '2',
        bodies: ['PROMO'],
        active: true,
      }),
    ], new Date('2026-07-22T00:00:00.000Z'))

    assert.equal(signals.find((s) => s.kind === 'creative_variants')?.value, 1)
    assert.equal(signals.find((s) => s.kind === 'long_running')?.value, 0)
    assert.equal(scaleSignalsMentionRoas(signals), false)
  })
})
