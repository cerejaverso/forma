import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { META_CONNECT_V1_SCOPES, type MetaConnection } from '@forma/contracts'
import { AuthService } from '../../src/auth.js'
import { createApp } from '../../src/app.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { MetaConnectRepository } from '../../src/meta/meta-connect-repository.js'
import { buildMetaAuthorizeUrl } from '../../src/meta/authorize-url.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'
const TOKEN = 'EAAB_test_token_value_secret_do_not_log'

async function fixture() {
  const database = createDatabase({ url: ':memory:' })
  await migrateDatabase(database)
  const authService = new AuthService({
    database,
    secret,
    bcryptCost: 4,
  })
  const metaConnectRepository = new MetaConnectRepository(database)
  const app = createApp({
    database,
    authService,
    metaConnectRepository,
    allowedOrigins: ['http://localhost:5173'],
    generationRateLimit: false,
  })
  return { app, authService, database, metaConnectRepository }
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

describe('meta connect API', () => {
  it('oauth start → complete → get → delete (read-only, sem token no JSON)', async () => {
    const { app, metaConnectRepository } = await fixture()
    const { cookie } = await register(app, 'meta-owner@example.com')
    const brandId = await createBrand(app, cookie)

    const start = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/oauth/start`, {
      method: 'POST',
      body: {},
    })
    assert.equal(start.status, 201)
    const startBody = await start.json() as {
      state: string
      scopes: string[]
      authorizationUrl: string
      connection: MetaConnection
    }
    assert.ok(startBody.state.length >= 16)
    assert.deepEqual(startBody.scopes, [...META_CONNECT_V1_SCOPES])
    assert.equal(startBody.connection.status, 'pending')
    assert.match(startBody.authorizationUrl, /facebook\.com\/v21\.0\/dialog\/oauth/)
    assert.match(startBody.authorizationUrl, new RegExp(`state=${startBody.state}`))
    assertNoTokenLeak(startBody)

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
    const completeBody = await complete.json() as { connection: MetaConnection }
    assert.equal(completeBody.connection.status, 'connected')
    assert.equal(completeBody.connection.assets.pageId, 'page_1')
    assert.deepEqual(completeBody.connection.scopes, [...META_CONNECT_V1_SCOPES])
    assertNoTokenLeak(completeBody)

    const stored = await metaConnectRepository.get(completeBody.connection.id)
    assert.ok(stored)
    assert.equal(stored.accessToken, TOKEN)

    const get = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/connection`)
    assert.equal(get.status, 200)
    const getBody = await get.json() as { connection: MetaConnection }
    assert.equal(getBody.connection.status, 'connected')
    assertNoTokenLeak(getBody)

    const del = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/connection`, {
      method: 'DELETE',
    })
    assert.equal(del.status, 200)
    const delBody = await del.json() as { connection: MetaConnection }
    assert.equal(delBody.connection.status, 'revoked')
    assertNoTokenLeak(delBody)
    assert.equal(await metaConnectRepository.get(completeBody.connection.id), null)

    const missing = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/connection`)
    assert.equal(missing.status, 404)
  })

  it('rejeita ads_management e escopos write no start/complete', async () => {
    const { app } = await fixture()
    const { cookie } = await register(app, 'meta-scopes@example.com')
    const brandId = await createBrand(app, cookie)

    const startForbidden = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/oauth/start`, {
      method: 'POST',
      body: { scopes: ['ads_management'] },
    })
    // zod rejects unknown enum before domain guard
    assert.equal(startForbidden.status, 400)

    const start = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/oauth/start`, {
      method: 'POST',
      body: { scopes: ['ads_read'] },
    })
    assert.equal(start.status, 201)
    const startBody = await start.json() as { state: string }

    const completeForbidden = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/oauth/complete`, {
      method: 'POST',
      body: {
        state: startBody.state,
        accessToken: TOKEN,
        assets: { pageId: 'page_1', adAccountIds: [] },
        scopes: ['ads_management'],
      },
    })
    assert.equal(completeForbidden.status, 400)
    const err = await completeForbidden.json() as { error: { code: string } }
    assert.ok(
      err.error.code === 'VALIDATION_ERROR' || err.error.code === 'META_SCOPES_INVALID',
    )
  })

  it('ownership: brand de outro usuário retorna 404; sem auth 401', async () => {
    const { app } = await fixture()
    const owner = await register(app, 'meta-owner-2@example.com')
    const other = await register(app, 'meta-other@example.com')
    const brandId = await createBrand(app, owner.cookie)

    const unauth = await app.request(`/api/brands/${brandId}/meta/connection`)
    assert.equal(unauth.status, 401)

    const foreign = await authedRequest(app, other.cookie, `/api/brands/${brandId}/meta/oauth/start`, {
      method: 'POST',
      body: {},
    })
    assert.equal(foreign.status, 404)

    const foreignGet = await authedRequest(app, other.cookie, `/api/brands/${brandId}/meta/connection`)
    assert.equal(foreignGet.status, 404)
  })

  it('buildMetaAuthorizeUrl usa META_APP_ID ou placeholder', () => {
    const withApp = buildMetaAuthorizeUrl({
      state: 'state_abcdefghijklmnop',
      scopes: ['ads_read', 'pages_show_list'],
      appId: '1234567890',
      redirectUri: 'https://app.forma.test/meta/callback',
    })
    assert.match(withApp, /client_id=1234567890/)
    assert.doesNotMatch(withApp, /placeholder=/)

    const placeholder = buildMetaAuthorizeUrl({
      state: 'state_abcdefghijklmnop',
      scopes: ['ads_read'],
      appId: '',
    })
    assert.match(placeholder, /placeholder=1/)
  })
})

describe('meta connect repository (DB)', () => {
  it('salva connection/token e não expõe token via getConnection', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    const now = '2026-07-22T15:00:00.000Z'

    await database.execute({
      sql: `INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)`,
      args: ['user_x', 'x@example.com', 'X', 'hash', now, now],
    })
    await database.execute({
      sql: `INSERT INTO brands (
        id, user_id, name, website, description, social_links_json, industry, audience, offer, voice,
        differentiators, proof_points, visual_style, guardrails,
        preferred_terms_json, forbidden_terms_json, country, language, timezone,
        channels_json, default_cta, palette_json, created_at, updated_at
      ) VALUES (?, ?, ?, '', '', '[]', '', '', '', '', '', '', '', '', '[]', '[]', '', '', '', '[]', '', '[]', ?, ?)`,
      args: ['brand_x', 'user_x', 'Brand X', now, now],
    })

    const repo = new MetaConnectRepository(database)
    await repo.saveConnection({
      id: 'conn_repo',
      brandId: 'brand_x',
      userId: 'user_x',
      status: 'connected',
      scopes: ['ads_read', 'pages_show_list'],
      assets: { pageId: 'page_1', adAccountIds: ['act_1'] },
      connectedAt: now,
      updatedAt: now,
      lastError: null,
    })
    await repo.save({
      connectionId: 'conn_repo',
      accessToken: TOKEN,
      tokenType: 'long_lived',
      expiresAt: null,
    })

    const connection = await repo.getConnectionForBrand('brand_x')
    assert.ok(connection)
    assert.equal(connection.status, 'connected')
    assertNoTokenLeak(connection)

    const token = await repo.get('conn_repo')
    assert.equal(token?.accessToken, TOKEN)

    await repo.delete('conn_repo')
    assert.equal(await repo.get('conn_repo'), null)
  })
})
