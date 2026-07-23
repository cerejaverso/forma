import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createGraphAdsLibraryClient } from '../../src/meta/graph-ads-library-client.js'

const TOKEN = 'EAAB_ads_library_secret_token'

describe('createGraphAdsLibraryClient', () => {
  it('busca ads_archive por pageIds/countries', async () => {
    const client = createGraphAdsLibraryClient({
      fetch: async (input) => {
        const url = String(input)
        assert.match(url, /\/ads_archive\?/)
        assert.match(url, /search_page_ids=111/)
        assert.match(url, /ad_reached_countries/)
        return Response.json({
          data: [{
            id: 'ad_1',
            page_id: '111',
            page_name: 'Concorrente',
            ad_creative_bodies: ['Oferta'],
            publisher_platforms: ['facebook'],
            ad_delivery_start_time: '2026-01-01',
            ad_snapshot_url: 'https://example.com/snap',
          }],
        })
      },
    })

    const ads = await client.searchByPageIds({
      pageIds: ['111'],
      countries: ['BR'],
      accessToken: TOKEN,
    })

    assert.equal(ads.length, 1)
    assert.equal(ads[0]?.id, 'ad_1')
    assert.equal(ads[0]?.page_id, '111')
  })

  it('exige pageIds e countries', async () => {
    const client = createGraphAdsLibraryClient({
      fetch: async () => new Response('{}'),
    })
    await assert.rejects(
      () => client.searchByPageIds({ pageIds: [], countries: ['BR'], accessToken: TOKEN }),
      /pageId/i,
    )
    await assert.rejects(
      () => client.searchByPageIds({ pageIds: ['1'], countries: [], accessToken: TOKEN }),
      /country/i,
    )
  })

  it('não vaza token em erro', async () => {
    const client = createGraphAdsLibraryClient({
      fetch: async () => Response.json(
        { error: { message: `token ${TOKEN} invalid` } },
        { status: 400 },
      ),
    })
    await assert.rejects(
      () => client.searchByPageIds({
        pageIds: ['1'],
        countries: ['BR'],
        accessToken: TOKEN,
      }),
      (error: unknown) => {
        assert.ok(error instanceof Error)
        assert.equal(error.message.includes(TOKEN), false)
        assert.match(error.message, /\[redacted\]/)
        return true
      },
    )
  })
})
