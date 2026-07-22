import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { MetaInsightRow, MetaInsightSyncResult } from '@forma/contracts'
import { AuthService } from '../../src/auth.js'
import { createApp } from '../../src/app.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { MetaConnectRepository } from '../../src/meta/meta-connect-repository.js'
import { MetaInsightsRepository } from '../../src/meta/meta-insights-repository.js'
import { FakeInsightsClient } from '../../src/meta/insights-sync.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'
const TOKEN = 'EAAB_test_token_value_secret_do_not_log'

async function connectBrand(
  app: ReturnType<typeof createApp>,
  cookie: string,
  brandId: string,
) {
  const start = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/oauth/start`, {
    method: 'POST',
    body: {},
  })
  assert.equal(start.status, 201)
  const startBody = await start.json() as { state: string; connection: { id: string } }

  const complete = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/oauth/complete`, {
    method: 'POST',
    body: {
      state: startBody.state,
      accessToken: TOKEN,
      assets: {
        pageId: 'page_1',
        pageName: 'Ateliê',
        igUserId: 'ig_1',
        adAccountIds: ['act_1'],
      },
    },
  })
  assert.equal(complete.status, 200)
  const completeBody = await complete.json() as { connection: { id: string; status: string } }
  assert.equal(completeBody.connection.status, 'connected')
  return completeBody.connection.id
}

async function fixture(clientRows: ConstructorParameters<typeof FakeInsightsClient>[0] = []) {
  const database = createDatabase({ url: ':memory:' })
  await migrateDatabase(database)
  const authService = new AuthService({
    database,
    secret,
    bcryptCost: 4,
  })
  const metaConnectRepository = new MetaConnectRepository(database)
  const metaInsightsRepository = new MetaInsightsRepository(database)
  const insightsClient = new FakeInsightsClient(clientRows)
  const app = createApp({
    database,
    authService,
    metaConnectRepository,
    metaInsightsRepository,
    insightsClient,
    allowedOrigins: ['http://localhost:5173'],
    generationRateLimit: false,
  })
  return { app, authService, database, metaConnectRepository, metaInsightsRepository, insightsClient }
}

function cookieFrom(response: Response) {
  const header = response.headers.get('set-cookie')
  assert.ok(header, 'expected a Set-Cookie header')
  return header.split(';')[0] ?? ''
}

async function register(app: ReturnType<typeof createApp>, email: string) {
  const response = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Pessoa Teste', email, password: 'segredo-forte-123' }),
  })
  assert.equal(response.status, 201)
  return { response, cookie: cookieFrom(response) }
}

function authedRequest(
  app: ReturnType<typeof createApp>,
  cookie: string,
  path: string,
  options: { method?: string; body?: unknown } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { cookie }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    headers['x-forma-csrf'] = '1'
  }
  return app.request(path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
}

async function createBrand(app: ReturnType<typeof createApp>, cookie: string, name = 'Ateliê Forma') {
  const response = await authedRequest(app, cookie, '/api/brands', {
    method: 'POST',
    body: { name, channels: ['Instagram'] },
  })
  assert.equal(response.status, 201)
  const body = await response.json() as { brand: { id: string } }
  return body.brand.id
}

function assertNoTokenLeak(payload: unknown) {
  const dumped = JSON.stringify(payload)
  assert.equal(dumped.includes(TOKEN), false)
  assert.equal(dumped.includes('accessToken'), false)
  assert.equal(dumped.includes('access_token'), false)
}

describe('meta insights API', () => {
  it('sync + persist owned rows; GET lista persistidos; sem token no JSON', async () => {
    const { app, metaInsightsRepository } = await fixture([
      {
        campaign_id: '100',
        ad_id: '200',
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        impressions: '1000',
        spend: '50.25',
        account_currency: 'BRL',
      },
      {
        campaign_id: '100',
        date_start: '2026-07-02',
        date_stop: '2026-07-02',
        impressions: '200',
        spend: '10',
      },
    ])
    const { cookie } = await register(app, 'insights-owner@example.com')
    const brandId = await createBrand(app, cookie)
    const connectionId = await connectBrand(app, cookie, brandId)

    const sync = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/insights/sync`, {
      method: 'POST',
      body: { dateStart: '2026-07-01', dateStop: '2026-07-07', level: 'ad' },
    })
    assert.equal(sync.status, 200)
    const syncBody = await sync.json() as MetaInsightSyncResult
    assert.equal(syncBody.connectionId, connectionId)
    assert.equal(syncBody.rows.length, 2)
    assert.ok(syncBody.rows.every((row) => row.accountScope === 'owned'))
    assert.equal(syncBody.rows[0]?.spend, 50.25)
    assertNoTokenLeak(syncBody)

    const listed = await metaInsightsRepository.listByConnection(connectionId)
    assert.equal(listed.length, 2)
    assert.ok(listed.every((row) => row.accountScope === 'owned'))

    const get = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/insights`)
    assert.equal(get.status, 200)
    const getBody = await get.json() as { connectionId: string; rows: MetaInsightRow[] }
    assert.equal(getBody.connectionId, connectionId)
    assert.equal(getBody.rows.length, 2)
    assertNoTokenLeak(getBody)

    const filtered = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/insights?dateStart=2026-07-02&dateStop=2026-07-02`,
    )
    assert.equal(filtered.status, 200)
    const filteredBody = await filtered.json() as { rows: MetaInsightRow[] }
    assert.equal(filteredBody.rows.length, 1)
    assert.equal(filteredBody.rows[0]?.dateStart, '2026-07-02')
  })

  it('warnings de spend ausente não throw; rows persistem', async () => {
    const { app, metaInsightsRepository } = await fixture([
      {
        campaign_id: '100',
        date_start: '2026-07-03',
        date_stop: '2026-07-03',
        impressions: '10',
        spend: '',
      },
    ])
    const { cookie } = await register(app, 'insights-warn@example.com')
    const brandId = await createBrand(app, cookie)
    const connectionId = await connectBrand(app, cookie, brandId)

    const sync = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/insights/sync`, {
      method: 'POST',
      body: { dateStart: '2026-07-01', dateStop: '2026-07-07' },
    })
    assert.equal(sync.status, 200)
    const syncBody = await sync.json() as MetaInsightSyncResult
    assert.equal(syncBody.rows.length, 1)
    assert.equal(syncBody.rows[0]?.spend, undefined)
    assert.ok(syncBody.warnings.some((warning) => /spend ausente/.test(warning)))
    assertNoTokenLeak(syncBody)

    const listed = await metaInsightsRepository.listByConnection(connectionId)
    assert.equal(listed.length, 1)
    assert.ok(listed[0]?.rawMissing.includes('spend'))
  })

  it('ownership: brand de outro usuário 404; conexão de outro user 403; sem auth 401', async () => {
    const { app, database, metaConnectRepository } = await fixture([
      {
        date_start: '2026-07-01',
        date_stop: '2026-07-01',
        spend: '1',
      },
    ])
    const owner = await register(app, 'insights-owner-2@example.com')
    const other = await register(app, 'insights-other@example.com')
    const brandId = await createBrand(app, owner.cookie)
    await connectBrand(app, owner.cookie, brandId)

    const unauth = await app.request(`/api/brands/${brandId}/meta/insights`)
    assert.equal(unauth.status, 401)

    const foreignGet = await authedRequest(app, other.cookie, `/api/brands/${brandId}/meta/insights`)
    assert.equal(foreignGet.status, 404)

    const foreignSync = await authedRequest(app, other.cookie, `/api/brands/${brandId}/meta/insights/sync`, {
      method: 'POST',
      body: { dateStart: '2026-07-01', dateStop: '2026-07-07' },
    })
    assert.equal(foreignSync.status, 404)

    // Force connection.userId mismatch (saveConnection does not rewrite user_id on conflict).
    const connection = await metaConnectRepository.getConnectionForBrand(brandId)
    assert.ok(connection)
    const otherUser = await database.execute({
      sql: 'SELECT id FROM users WHERE email = ? LIMIT 1',
      args: ['insights-other@example.com'],
    })
    const otherUserId = String(otherUser.rows[0]?.id ?? '')
    assert.ok(otherUserId)
    await database.execute({
      sql: `UPDATE meta_connections SET user_id = ? WHERE id = ?`,
      args: [otherUserId, connection.id],
    })

    const forbiddenSync = await authedRequest(app, owner.cookie, `/api/brands/${brandId}/meta/insights/sync`, {
      method: 'POST',
      body: { dateStart: '2026-07-01', dateStop: '2026-07-07' },
    })
    assert.equal(forbiddenSync.status, 403)

    const forbiddenGet = await authedRequest(app, owner.cookie, `/api/brands/${brandId}/meta/insights`)
    assert.equal(forbiddenGet.status, 403)
  })

  it('403 quando conexão não está connected', async () => {
    const { app, metaConnectRepository } = await fixture([])
    const { cookie } = await register(app, 'insights-pending@example.com')
    const brandId = await createBrand(app, cookie)
    const connectionId = await connectBrand(app, cookie, brandId)
    const connection = await metaConnectRepository.getConnection(connectionId)
    assert.ok(connection)
    await metaConnectRepository.saveConnection({
      ...connection,
      status: 'needs_reauth',
      updatedAt: new Date().toISOString(),
    })

    const sync = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/insights/sync`, {
      method: 'POST',
      body: { dateStart: '2026-07-01', dateStop: '2026-07-07' },
    })
    assert.equal(sync.status, 403)
    const body = await sync.json() as { error: { code: string } }
    assert.equal(body.error.code, 'META_CONNECTION_NOT_READY')
  })
})

describe('meta insights repository', () => {
  it('saveRows / listByConnection com filtro de datas; só owned', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    const now = '2026-07-22T15:00:00.000Z'

    await database.execute({
      sql: `INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)`,
      args: ['user_i', 'i@example.com', 'I', 'hash', now, now],
    })
    await database.execute({
      sql: `INSERT INTO brands (
        id, user_id, name, website, description, social_links_json, industry, audience, offer, voice,
        differentiators, proof_points, visual_style, guardrails,
        preferred_terms_json, forbidden_terms_json, country, language, timezone,
        channels_json, default_cta, palette_json, created_at, updated_at
      ) VALUES (?, ?, ?, '', '', '[]', '', '', '', '', '', '', '', '', '[]', '[]', '', '', '', '[]', '', '[]', ?, ?)`,
      args: ['brand_i', 'user_i', 'Brand I', now, now],
    })
    await database.execute({
      sql: `INSERT INTO meta_connections (
        id, brand_id, user_id, status, scopes_json, assets_json,
        connected_at, last_error, created_at, updated_at
      ) VALUES (?, ?, ?, 'connected', ?, ?, ?, NULL, ?, ?)`,
      args: [
        'conn_i',
        'brand_i',
        'user_i',
        JSON.stringify(['ads_read']),
        JSON.stringify({ adAccountIds: ['act_1'] }),
        now,
        now,
        now,
      ],
    })

    const repo = new MetaInsightsRepository(database)
    const rows: MetaInsightRow[] = [
      {
        id: 'row_a',
        connectionId: 'conn_i',
        accountScope: 'owned',
        level: 'campaign',
        externalId: '100',
        dateStart: '2026-07-01',
        dateStop: '2026-07-01',
        spend: 10,
        rawMissing: [],
      },
      {
        id: 'row_b',
        connectionId: 'conn_i',
        accountScope: 'owned',
        level: 'campaign',
        externalId: '100',
        dateStart: '2026-07-05',
        dateStop: '2026-07-05',
        spend: 20,
        rawMissing: [],
      },
    ]
    await repo.saveRows(rows)

    const all = await repo.listByConnection('conn_i')
    assert.equal(all.length, 2)

    const ranged = await repo.listByConnection('conn_i', {
      dateStart: '2026-07-05',
      dateStop: '2026-07-05',
    })
    assert.equal(ranged.length, 1)
    assert.equal(ranged[0]?.id, 'row_b')

    await repo.replaceForDateRange('conn_i', '2026-07-01', '2026-07-07', [{
      ...rows[0]!,
      id: 'row_c',
      spend: 99,
    }])
    const after = await repo.listByConnection('conn_i')
    assert.equal(after.length, 1)
    assert.equal(after[0]?.id, 'row_c')
    assert.equal(after[0]?.spend, 99)
  })
})
