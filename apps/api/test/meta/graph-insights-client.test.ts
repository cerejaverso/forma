import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createGraphInsightsClient } from '../../src/meta/graph-insights-client.js'

const TOKEN = 'EAAB_secret_token_never_leak_12345678'

describe('createGraphInsightsClient', () => {
  it('exige adAccountId', async () => {
    const client = createGraphInsightsClient({
      fetch: async () => new Response('{}', { status: 200 }),
    })
    await assert.rejects(
      () => client.fetchInsights({
        connectionId: 'conn_1',
        accessToken: TOKEN,
        dateStart: '2026-07-01',
        dateStop: '2026-07-07',
      }),
      /adAccountId/i,
    )
  })

  it('mapeia uma página de insights e prefixa act_', async () => {
    const calls: string[] = []
    const client = createGraphInsightsClient({
      fetch: async (input) => {
        const url = String(input)
        calls.push(url)
        assert.equal(url.includes(TOKEN), true)
        assert.match(url, /\/act_999\/insights/)
        return Response.json({
          data: [{
            campaign_id: 'camp_1',
            date_start: '2026-07-01',
            date_stop: '2026-07-07',
            spend: '12.50',
            impressions: '1000',
          }],
        })
      },
    })

    const rows = await client.fetchInsights({
      connectionId: 'conn_1',
      accessToken: TOKEN,
      adAccountId: '999',
      dateStart: '2026-07-01',
      dateStop: '2026-07-07',
      level: 'campaign',
    })

    assert.equal(calls.length, 1)
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.campaign_id, 'camp_1')
    assert.equal(rows[0]?.spend, '12.50')
  })

  it('segue paging.next uma vez', async () => {
    let page = 0
    const client = createGraphInsightsClient({
      fetch: async () => {
        page += 1
        if (page === 1) {
          return Response.json({
            data: [{
              campaign_id: 'a',
              date_start: '2026-07-01',
              date_stop: '2026-07-01',
              spend: '1',
            }],
            paging: { next: 'https://graph.facebook.com/v21.0/act_1/insights?after=cursor' },
          })
        }
        return Response.json({
          data: [{
            campaign_id: 'b',
            date_start: '2026-07-02',
            date_stop: '2026-07-02',
            spend: '2',
          }],
        })
      },
    })

    const rows = await client.fetchInsights({
      connectionId: 'conn_1',
      accessToken: TOKEN,
      adAccountId: 'act_1',
      dateStart: '2026-07-01',
      dateStop: '2026-07-02',
    })

    assert.equal(page, 2)
    assert.deepEqual(rows.map((row) => row.campaign_id), ['a', 'b'])
  })

  it('lança erro Graph sem vazar o token', async () => {
    const client = createGraphInsightsClient({
      fetch: async () => Response.json(
        { error: { message: `Invalid OAuth access token ${TOKEN}` } },
        { status: 400 },
      ),
    })

    await assert.rejects(
      () => client.fetchInsights({
        connectionId: 'conn_1',
        accessToken: TOKEN,
        adAccountId: 'act_1',
        dateStart: '2026-07-01',
        dateStop: '2026-07-01',
      }),
      (error: unknown) => {
        assert.ok(error instanceof Error)
        assert.match(error.message, /Meta Insights HTTP 400/)
        assert.equal(error.message.includes(TOKEN), false)
        assert.match(error.message, /\[redacted\]/)
        return true
      },
    )
  })
})
