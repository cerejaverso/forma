import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createGraphBusinessDiscoveryClient,
  FakeBusinessDiscoveryClient,
  fetchBusinessDiscoverySnapshot,
} from '../../src/meta/business-discovery-client.js'

const TOKEN = 'EAAB_bd_secret_token'

describe('business discovery', () => {
  it('mapeia followers/media sem inventar ROAS', async () => {
    const client = createGraphBusinessDiscoveryClient({
      fetch: async (input) => {
        assert.match(String(input), /business_discovery\.username%28rival%29/)
        return Response.json({
          business_discovery: {
            id: 'ig_rival',
            username: 'rival',
            followers_count: 1200,
            media_count: 40,
            media: {
              data: [
                { like_count: 10, comments_count: 2 },
                { like_count: 20, comments_count: 4 },
              ],
            },
          },
        })
      },
    })

    const snapshot = await fetchBusinessDiscoverySnapshot({
      client,
      brandId: 'brand_1',
      connectionId: 'conn_1',
      igUserId: 'ig_root',
      accessToken: TOKEN,
      username: '@Rival',
      id: 'bd_1',
      now: '2026-07-23T12:00:00.000Z',
    })

    assert.equal(snapshot.username, 'rival')
    assert.equal(snapshot.followersCount, 1200)
    assert.equal(snapshot.recentMediaLikesAvg, 15)
    assert.match(snapshot.notes ?? '', /não é gasto\/roas/i)
  })

  it('fake client funciona para testes', async () => {
    const snapshot = await fetchBusinessDiscoverySnapshot({
      client: new FakeBusinessDiscoveryClient({
        username: 'demo',
        followersCount: 10,
        mediaCount: 2,
        recentMediaLikes: [1, 3],
        recentMediaComments: [0, 2],
      }),
      brandId: 'b',
      connectionId: 'c',
      igUserId: 'ig',
      accessToken: TOKEN,
      username: 'demo',
      id: 'bd_2',
      now: '2026-07-23T12:00:00.000Z',
    })
    assert.equal(snapshot.recentMediaLikesAvg, 2)
    assert.equal(snapshot.recentMediaCommentsAvg, 1)
  })
})
