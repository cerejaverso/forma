import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  aggregateSpendByFormaCampaign,
  normalizeGraphInsight,
  syncInsights,
} from '../../src/meta/insights-normalizer.js'
import {
  FakeInsightsClient,
  syncOwnedInsights,
} from '../../src/meta/insights-sync.js'
import { NOW } from '../domain/fixtures.js'

describe('meta insights normalizer', () => {
  it('normaliza spend string → number e accountScope owned', () => {
    const { row, warnings } = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 'row_0',
      formaCampaignId: 'camp_forma',
      formaCreativeAssetId: 'asset_9',
      row: {
        campaign_id: '100',
        ad_id: '200',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        impressions: '1000',
        reach: '800',
        clicks: '40',
        spend: '120.5',
        cpc: '3.0125',
        cpm: '120.5',
        ctr: '4.0',
        account_currency: 'BRL',
        actions: [{ action_type: 'purchase', value: '3' }],
      },
    })

    assert.equal(row.accountScope, 'owned')
    assert.equal(row.level, 'ad')
    assert.equal(row.externalId, '200')
    assert.equal(row.spend, 120.5)
    assert.equal(row.impressions, 1000)
    assert.equal(row.purchases, 3)
    assert.equal(row.currency, 'BRL')
    assert.deepEqual(row.rawMissing, [])
    assert.deepEqual(warnings, [])
  })

  it('emite warning se faltar spend (não throw)', () => {
    const result = syncInsights({
      connectionId: 'conn1',
      syncedAt: NOW,
      idFactory: (index) => `row_${index}`,
      graphRows: [{
        campaign_id: '100',
        date_start: '2026-07-02',
        date_stop: '2026-07-02',
        impressions: '10',
        spend: '',
      }],
    })

    assert.equal(result.rows.length, 1)
    assert.equal(result.rows[0]?.spend, undefined)
    assert.ok(result.rows[0]?.rawMissing.includes('spend'))
    assert.ok(result.warnings.some((warning) => /spend ausente/.test(warning)))
  })

  it('trata spend inválido como ausente com warning', () => {
    const { row, warnings } = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 'bad_spend',
      row: {
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: 'not-a-number',
      },
    })
    assert.equal(row.spend, undefined)
    assert.ok(warnings.some((w) => /spend ausente/.test(w)))
  })

  it('agrega spend por formaCampaignId no nível mais fino', () => {
    const result = syncInsights({
      connectionId: 'conn1',
      syncedAt: NOW,
      idFactory: (index) => `row_${index}`,
      campaignMap: { '100': 'camp_forma', '200': 'camp_b' },
      graphRows: [
        {
          campaign_id: '100',
          date_start: '2026-07-01',
          date_stop: '2026-07-01',
          spend: '100',
        },
        {
          campaign_id: '100',
          ad_id: 'a1',
          date_start: '2026-07-01',
          date_stop: '2026-07-01',
          spend: '40',
        },
        {
          campaign_id: '100',
          ad_id: 'a2',
          date_start: '2026-07-01',
          date_stop: '2026-07-01',
          spend: '60',
        },
        {
          campaign_id: '200',
          adset_id: 's1',
          date_start: '2026-07-01',
          date_stop: '2026-07-01',
          spend: '25.5',
        },
      ],
    })

    // campaign+ad mixed → only ad rows (40+60=100); camp_b only adset
    assert.deepEqual(aggregateSpendByFormaCampaign(result.rows), {
      camp_forma: 100,
      camp_b: 25.5,
    })
    assert.equal(
      aggregateSpendByFormaCampaign(result.rows.filter((r) => r.level === 'campaign')).camp_forma,
      100,
    )
  })

  it('resolve levels campaign / adset / ad / account', () => {
    const campaign = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 'c',
      row: {
        campaign_id: 'camp_1',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '1',
      },
    }).row
    const adset = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 's',
      row: {
        campaign_id: 'camp_1',
        adset_id: 'set_1',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '1',
      },
    }).row
    const ad = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 'a',
      row: {
        campaign_id: 'camp_1',
        adset_id: 'set_1',
        ad_id: 'ad_1',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '1',
      },
    }).row
    const account = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 'acct',
      row: {
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '1',
      },
    }).row

    assert.equal(campaign.level, 'campaign')
    assert.equal(campaign.externalId, 'camp_1')
    assert.equal(adset.level, 'adset')
    assert.equal(adset.externalId, 'set_1')
    assert.equal(ad.level, 'ad')
    assert.equal(ad.externalId, 'ad_1')
    assert.equal(account.level, 'account')
    assert.equal(account.externalId, 'conn1')
  })

  it('extrai purchases de action types Meta (omni / pixel)', () => {
    const omni = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 'p1',
      row: {
        ad_id: '1',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '1',
        actions: [
          { action_type: 'link_click', value: '9' },
          { action_type: 'omni_purchase', value: '5' },
          { action_type: 'purchase', value: '2' },
        ],
      },
    }).row
    assert.equal(omni.purchases, 5)

    const pixel = normalizeGraphInsight({
      connectionId: 'conn1',
      id: 'p2',
      row: {
        ad_id: '2',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '1',
        actions: [
          { action_type: 'offsite_conversion.fb_pixel_purchase', value: '7' },
        ],
      },
    }).row
    assert.equal(pixel.purchases, 7)
  })

  it('mapeia creative via mapa e via UTM forma_creative_*', () => {
    const result = syncInsights({
      connectionId: 'conn1',
      syncedAt: NOW,
      idFactory: (index) => `row_${index}`,
      creativeMap: { '200': 'asset_mapped' },
      graphRows: [
        {
          ad_id: '200',
          date_start: '2026-07-01',
          date_stop: '2026-07-01',
          spend: '1',
          utm_content: 'forma_creative_ignored_when_mapped',
        },
        {
          ad_id: '300',
          date_start: '2026-07-01',
          date_stop: '2026-07-01',
          spend: '2',
          utm_content: 'forma_creative_from_utm',
        },
      ],
    })

    assert.equal(result.rows[0]?.formaCreativeAssetId, 'asset_mapped')
    assert.equal(result.rows[1]?.formaCreativeAssetId, 'from_utm')
  })
})

describe('meta insights sync (client injetável)', () => {
  it('syncOwnedInsights usa FakeInsightsClient sem rede', async () => {
    const client = new FakeInsightsClient([
      {
        campaign_id: '100',
        ad_id: '200',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '10.25',
        impressions: 500,
      },
      {
        campaign_id: '100',
        date_start: '2026-07-02',
        date_stop: '2026-07-02',
        impressions: 1,
      },
    ])

    const result = await syncOwnedInsights({
      client,
      connectionId: 'conn1',
      accessToken: 'token_fake',
      dateStart: '2026-07-01',
      dateStop: '2026-07-02',
      level: 'ad',
      syncedAt: NOW,
      idFactory: (index) => `sync_${index}`,
      campaignMap: { '100': 'camp_forma' },
      creativeMap: { '200': 'asset_9' },
    })

    assert.equal(result.connectionId, 'conn1')
    assert.equal(result.syncedAt, NOW)
    assert.equal(result.rows.length, 2)
    assert.ok(result.rows.every((row) => row.accountScope === 'owned'))
    assert.equal(result.rows[0]?.spend, 10.25)
    assert.equal(result.rows[0]?.formaCreativeAssetId, 'asset_9')
    assert.ok(result.warnings.some((w) => /spend ausente/.test(w)))
    assert.deepEqual(aggregateSpendByFormaCampaign(result.rows), { camp_forma: 10.25 })
  })
})
