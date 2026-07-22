import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ADS_LIBRARY_DEFAULT_MAX_PER_HOUR,
  FakeAdsLibraryClient,
  HourlyRateLimiter,
  mapArchiveAdToSnapshot,
} from '../../src/meta/ads-library-client.js'
import { NOW } from '../domain/fixtures.js'

describe('ads library client', () => {
  it('fake client filtra por pageIds e ignora page vazia', async () => {
    const client = new FakeAdsLibraryClient([
      {
        id: '111',
        page_id: 'page_a',
        ad_creative_bodies: ['A'],
        publisher_platforms: ['INSTAGRAM'],
        ad_delivery_start_time: '2026-06-01T00:00:00+0000',
        ad_delivery_stop_time: null,
        eu_total_reach: 12_000,
      },
      {
        id: '222',
        page_id: 'page_b',
        ad_creative_bodies: ['B'],
      },
      {
        id: '333',
        ad_creative_bodies: ['sem page'],
      },
    ])

    const empty = await client.searchByPageIds({
      pageIds: [],
      countries: ['DE'],
      accessToken: 'tok',
    })
    assert.deepEqual(empty, [])

    const found = await client.searchByPageIds({
      pageIds: ['page_a'],
      countries: ['DE'],
      accessToken: 'tok',
    })
    assert.equal(found.length, 1)
    assert.equal(found[0]!.id, '111')
  })

  it('mapArchiveAdToSnapshot: DE = eu_commercial via API; BR não finge eu_commercial', () => {
    const ad = {
      id: '999',
      page_id: 'page_comp',
      ad_creative_bodies: ['Oferta'],
      publisher_platforms: ['FACEBOOK'],
      ad_delivery_start_time: '2026-06-01T00:00:00+0000',
      ad_delivery_stop_time: null,
      ad_snapshot_url: 'https://www.facebook.com/ads/library/?id=999',
      eu_total_reach: 50_000,
    }

    const de = mapArchiveAdToSnapshot({
      ad,
      brandId: 'brand_1',
      competitorName: 'Concorrente',
      country: 'DE',
      now: NOW,
      id: 'snap_de',
    })
    assert.equal(de.source, 'ads_archive_api')
    assert.equal(de.coverage, 'eu_commercial')
    assert.equal(de.active, true)
    assert.equal(de.euTotalReach, 50_000)

    const br = mapArchiveAdToSnapshot({
      ad,
      brandId: 'brand_1',
      competitorName: 'Concorrente BR',
      country: 'BR',
      now: NOW,
      id: 'snap_br',
    })
    assert.equal(br.source, 'ads_archive_api')
    assert.equal(br.coverage, 'assisted_recommended')
    assert.notEqual(br.coverage, 'eu_commercial')
  })

  it('ad com deliveryStop é inactive', () => {
    const snap = mapArchiveAdToSnapshot({
      ad: {
        id: '1',
        page_id: 'p',
        ad_delivery_stop_time: '2026-07-01T00:00:00+0000',
      },
      brandId: 'brand_1',
      competitorName: 'X',
      country: 'FR',
      now: NOW,
      id: 'snap_stop',
    })
    assert.equal(snap.active, false)
    assert.equal(snap.coverage, 'eu_commercial')
  })

  it('rate limiter default ~200/h e sliding window', () => {
    assert.equal(ADS_LIBRARY_DEFAULT_MAX_PER_HOUR, 200)

    const limiter = new HourlyRateLimiter()
    assert.equal(limiter.limit, 200)

    const t0 = Date.parse('2026-07-22T12:00:00.000Z')
    for (let i = 0; i < 200; i++) {
      assert.equal(limiter.tryConsume(t0 + i), true, `consume ${i}`)
    }
    const blocked = limiter.decide(t0 + 200)
    assert.equal(blocked.allowed, false)
    assert.equal(blocked.remaining, 0)
    assert.ok(blocked.retryAfterMs > 0)

    // After window slides past oldest, one slot frees
    const afterHour = t0 + 60 * 60 * 1_000 + 1
    assert.equal(limiter.tryConsume(afterHour), true)
    assert.equal(limiter.remaining(afterHour), 0)
  })

  it('rate limiter pequeno rejeita no teto e libera após 1h', () => {
    const limiter = new HourlyRateLimiter(2)
    const t0 = Date.parse('2026-07-22T12:00:00.000Z')
    assert.equal(limiter.tryConsume(t0), true)
    assert.equal(limiter.remaining(t0), 1)
    assert.equal(limiter.tryConsume(t0 + 1), true)
    assert.equal(limiter.tryConsume(t0 + 2), false)
    assert.equal(limiter.tryConsume(t0 + 60 * 60 * 1_000 + 2), true)
  })

  it('HourlyRateLimiter rejeita maxPerHour < 1', () => {
    assert.throws(() => new HourlyRateLimiter(0), /maxPerHour/)
  })
})
