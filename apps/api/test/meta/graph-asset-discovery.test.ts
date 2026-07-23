import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  discoverMetaConnectedAssets,
  hasDiscoverableAssets,
} from '../../src/meta/graph-asset-discovery.js'

const TOKEN = 'EAAB_discovery_token_secret'

describe('graph-asset-discovery', () => {
  it('descobre page, IG e ad accounts', async () => {
    const assets = await discoverMetaConnectedAssets({
      accessToken: TOKEN,
      fetch: async (input) => {
        const url = String(input)
        if (url.includes('/me/accounts')) {
          return Response.json({
            data: [{
              id: 'page_1',
              name: 'Ateliê',
              instagram_business_account: { id: 'ig_1', username: 'atelie' },
            }],
          })
        }
        if (url.includes('/me/adaccounts')) {
          return Response.json({
            data: [{ id: 'act_99' }, { account_id: '100' }],
          })
        }
        return Response.json({ error: { message: 'unexpected' } }, { status: 500 })
      },
    })

    assert.equal(assets.pageId, 'page_1')
    assert.equal(assets.pageName, 'Ateliê')
    assert.equal(assets.igUserId, 'ig_1')
    assert.equal(assets.igUsername, 'atelie')
    assert.deepEqual(assets.adAccountIds, ['act_99', 'act_100'])
    assert.equal(hasDiscoverableAssets(assets), true)
  })

  it('tolera falha em pages e ainda retorna ad accounts', async () => {
    const assets = await discoverMetaConnectedAssets({
      accessToken: TOKEN,
      fetch: async (input) => {
        const url = String(input)
        if (url.includes('/me/accounts')) {
          return Response.json({ error: { message: 'fail' } }, { status: 400 })
        }
        return Response.json({ data: [{ id: 'act_1' }] })
      },
    })

    assert.equal(assets.pageId, undefined)
    assert.deepEqual(assets.adAccountIds, ['act_1'])
    assert.equal(hasDiscoverableAssets(assets), true)
  })

  it('hasDiscoverableAssets é false quando vazio', () => {
    assert.equal(hasDiscoverableAssets({ adAccountIds: [] }), false)
  })
})
