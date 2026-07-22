import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  META_CONNECT_DEFAULT_SCOPES,
  InMemoryMetaTokenStore,
  adaptArgumentToFormats,
  completeConnection,
  computeScaleSignals,
  createBrandProfile,
  createPendingConnection,
  importAssistedCompetitorAd,
  scaleSignalsMentionRoas,
  syncInsights,
} from '../../src/domain/index.js'
import { NOW, minimalDraft } from './fixtures.js'

describe('integration', () => {
  it('orquestra perfil → conteúdo → meta owned + assisted competitor', async () => {
    const profile = createBrandProfile(minimalDraft(), {
      id: 'bp_int',
      now: NOW,
      validate: true,
    })
    assert.equal(profile.status, 'validated')

    const pieces = adaptArgumentToFormats({
      argumentId: 'arg_int',
      brandId: profile.brandId,
      argument: 'O segundo lote ensinou mais que o primeiro catálogo.',
      function: 'authority',
      profile,
      now: NOW,
      idFactory: (format) => `int_${format}`,
    })
    assert.equal(pieces.length, 3)

    const tokens = new InMemoryMetaTokenStore()
    const pending = createPendingConnection({
      id: 'conn_int',
      brandId: profile.brandId,
      userId: 'user_1',
      scopes: [...META_CONNECT_DEFAULT_SCOPES],
      now: NOW,
    })
    const connected = await completeConnection({
      connection: pending,
      assets: { adAccountIds: ['act_99'], pageId: 'page_own' },
      now: NOW,
      tokenStore: tokens,
      accessToken: 'token_int',
    })
    assert.equal(connected.status, 'connected')

    const insights = syncInsights({
      connectionId: connected.id,
      syncedAt: NOW,
      idFactory: (index) => `int_row_${index}`,
      campaignMap: { '555': 'camp_forma_1' },
      graphRows: [{
        campaign_id: '555',
        date_start: '2026-07-10',
        date_stop: '2026-07-10',
        spend: '80',
        impressions: '2000',
        account_currency: 'BRL',
      }],
    })
    assert.equal(insights.rows[0]?.accountScope, 'owned')
    assert.equal(insights.rows[0]?.formaCampaignId, 'camp_forma_1')

    const assisted = importAssistedCompetitorAd({
      brandId: profile.brandId,
      competitorName: 'Ateliê Vizinho',
      country: 'BR',
      now: NOW,
      id: 'comp_int',
      url: 'https://www.facebook.com/ads/library/?id=1122334455',
      json: { bodies: ['Nova coleção de julho'], platforms: ['INSTAGRAM'] },
    })
    assert.equal(assisted.source, 'assisted_import')

    const signals = computeScaleSignals([assisted])
    assert.equal(scaleSignalsMentionRoas(signals), false)
    assert.ok(!JSON.stringify(insights).toLowerCase().includes('competitor'))
  })
})
