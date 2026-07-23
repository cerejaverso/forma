import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createGraphIgInsightsClient,
  FakeIgInsightsClient,
  syncOwnedIgInsights,
} from '../../src/meta/ig-insights-client.js'

const TOKEN = 'EAAB_ig_insights_secret'

describe('ig insights', () => {
  it('mapeia métricas diárias do Graph', async () => {
    const client = createGraphIgInsightsClient({
      fetch: async (input) => {
        const url = String(input)
        assert.match(url, /\/ig_1\/insights/)
        assert.match(url, /metric=impressions%2Creach%2Cprofile_views/)
        return Response.json({
          data: [
            {
              name: 'impressions',
              values: [{ value: 100, end_time: '2026-07-01T07:00:00+0000' }],
            },
            {
              name: 'reach',
              values: [{ value: 80, end_time: '2026-07-01T07:00:00+0000' }],
            },
            {
              name: 'profile_views',
              values: [{ value: 12, end_time: '2026-07-01T07:00:00+0000' }],
            },
          ],
        })
      },
    })

    const days = await client.fetchDailyInsights({
      igUserId: 'ig_1',
      accessToken: TOKEN,
      dateStart: '2026-07-01',
      dateStop: '2026-07-01',
    })
    assert.equal(days.length, 1)
    assert.equal(days[0]?.impressions, 100)
    assert.equal(days[0]?.reach, 80)
    assert.equal(days[0]?.profileViews, 12)
  })

  it('syncOwnedIgInsights produz rows owned sem vazar token em erro', async () => {
    const result = await syncOwnedIgInsights({
      client: new FakeIgInsightsClient([
        { date: '2026-07-01', impressions: 10, reach: 8, profileViews: 2 },
      ]),
      connectionId: 'conn_1',
      igUserId: 'ig_1',
      accessToken: TOKEN,
      dateStart: '2026-07-01',
      dateStop: '2026-07-01',
      syncedAt: '2026-07-23T12:00:00.000Z',
      idFactory: (i) => `ig_ins_${i}`,
    })

    assert.equal(result.rows.length, 1)
    assert.equal(result.rows[0]?.accountScope, 'owned')
    assert.equal(result.rows[0]?.level, 'account')
    assert.equal(result.rows[0]?.impressions, 10)
    assert.ok(result.warnings.some((w) => /profile_views/i.test(w)))

    const failing = createGraphIgInsightsClient({
      fetch: async () => Response.json(
        { error: { message: `bad ${TOKEN}` } },
        { status: 400 },
      ),
    })
    await assert.rejects(
      () => failing.fetchDailyInsights({
        igUserId: 'ig_1',
        accessToken: TOKEN,
        dateStart: '2026-07-01',
        dateStop: '2026-07-01',
      }),
      (error: unknown) => {
        assert.ok(error instanceof Error)
        assert.equal(error.message.includes(TOKEN), false)
        return true
      },
    )
  })
})
