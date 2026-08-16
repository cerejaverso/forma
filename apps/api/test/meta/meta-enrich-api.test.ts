import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { IgAudit, MetaConnection } from '@forma/contracts'
import { AuthService } from '../../src/auth.js'
import { createApp } from '../../src/app.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { FakeGraphIgProfileClient } from '../../src/ig-audit/graph-ig-profile-client.js'
import { MetaConnectRepository } from '../../src/meta/meta-connect-repository.js'
import { FakeGraphPageClient } from '../../src/meta/graph-page-client.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'
const TOKEN = 'EAAB_meta_enrich_secret_token_do_not_log'

async function fixture() {
  const database = createDatabase({ url: ':memory:' })
  await migrateDatabase(database)
  const authService = new AuthService({ database, secret, bcryptCost: 4 })
  const metaConnectRepository = new MetaConnectRepository(database)
  const app = createApp({
    database,
    authService,
    metaConnectRepository,
    igProfileClient: new FakeGraphIgProfileClient({
      igUserId: 'ig_enrich_1',
      username: 'atelieforma',
      biography: 'Cerâmica artesanal em BH. Peças sob encomenda.',
      website: 'https://atelieforma.example',
      profilePictureUrl: 'https://cdn.example/pic.jpg',
      mediaCount: 18,
      followersCount: 1200,
      media: [
        {
          id: 'm1',
          mediaType: 'IMAGE',
          caption: 'Nova coleção de bowls.',
          timestamp: '2026-07-21T10:00:00+0000',
          likeCount: 40,
          commentsCount: 3,
        },
        {
          id: 'm2',
          mediaType: 'VIDEO',
          caption: 'Bastidor no ateliê.',
          timestamp: '2026-07-19T10:00:00+0000',
        },
      ],
    }),
    pageClient: new FakeGraphPageClient({
      pageId: 'page_enrich_1',
      name: 'Ateliê Forma',
      about: 'Estúdio de cerâmica contemporânea.',
      website: 'https://atelieforma.example',
      category: 'Arts & Crafts Store',
      fanCount: 800,
      link: 'https://facebook.com/atelieforma',
    }),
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

describe('meta enrich API', () => {
  it('preenche marca + perfil + auditoria IG a partir do Graph (sem LLM)', async () => {
    const { app, metaConnectRepository, database } = await fixture()
    try {
      const { cookie } = await register(app, 'meta-enrich@example.com')
      const createBrand = await authedRequest(app, cookie, '/api/brands', {
        method: 'POST',
        body: { name: 'Ateliê Vazio', channels: [] },
      })
      assert.equal(createBrand.status, 201)
      const { brand } = await createBrand.json() as { brand: { id: string } }

      const start = await authedRequest(app, cookie, `/api/brands/${brand.id}/meta/oauth/start`, {
        method: 'POST',
        body: {},
      })
      assert.equal(start.status, 201)
      const startBody = await start.json() as { state: string }

      const complete = await authedRequest(app, cookie, `/api/brands/${brand.id}/meta/oauth/complete`, {
        method: 'POST',
        body: {
          state: startBody.state,
          accessToken: TOKEN,
          assets: {
            pageId: 'page_enrich_1',
            pageName: 'Ateliê Forma',
            igUserId: 'ig_enrich_1',
            igUsername: 'atelieforma',
            adAccountIds: ['act_1'],
          },
        },
      })
      assert.equal(complete.status, 200)
      const completeBody = await complete.json() as {
        connection: MetaConnection
        enrichment?: { applied: string[]; llmUsed: boolean; auditId?: string } | null
      }
      assert.equal(completeBody.connection.status, 'connected')
      assert.ok(completeBody.enrichment)
      assert.equal(completeBody.enrichment?.llmUsed, false)
      assert.ok((completeBody.enrichment?.applied.length ?? 0) > 0)
      assert.equal(JSON.stringify(completeBody).includes(TOKEN), false)

      const enrich = await authedRequest(app, cookie, `/api/brands/${brand.id}/meta/enrich`, {
        method: 'POST',
        body: {},
      })
      assert.equal(enrich.status, 200)
      const enrichBody = await enrich.json() as {
        brand: {
          website: string
          description: string
          socialLinks: string[]
          channels: string[]
          industry: string
        }
        audit: IgAudit | null
        applied: string[]
        llmUsed: boolean
        presence: { igUsername: string | null; website: string | null }
      }
      assert.equal(enrichBody.llmUsed, false)
      assert.equal(enrichBody.brand.website, 'https://atelieforma.example')
      assert.match(enrichBody.brand.description, /Cerâmica|Estúdio/)
      assert.ok(enrichBody.brand.socialLinks.some((url) => /instagram\.com\/atelieforma/i.test(url)))
      assert.ok(enrichBody.brand.channels.includes('Instagram'))
      assert.ok(enrichBody.brand.channels.includes('Facebook'))
      assert.ok(enrichBody.brand.industry.length > 0)
      assert.ok(enrichBody.audit)
      assert.equal(enrichBody.audit?.handle, '@atelieforma')
      assert.equal(enrichBody.presence.igUsername, 'atelieforma')
      assert.ok(enrichBody.applied.includes('Auditoria IG gerada (Graph)'))
      assert.equal(JSON.stringify(enrichBody).includes(TOKEN), false)

      const brandGet = await authedRequest(app, cookie, `/api/brands/${brand.id}`)
      assert.equal(brandGet.status, 200)
      const brandBody = await brandGet.json() as { brand: { website: string } }
      assert.equal(brandBody.brand.website, 'https://atelieforma.example')

      const stored = await metaConnectRepository.get(completeBody.connection.id)
      assert.equal(stored?.accessToken, TOKEN)
    } finally {
      database.close()
    }
  })

  it('exige Meta conectada', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'meta-enrich-empty@example.com')
      const createBrand = await authedRequest(app, cookie, '/api/brands', {
        method: 'POST',
        body: { name: 'Sem Meta' },
      })
      const { brand } = await createBrand.json() as { brand: { id: string } }
      const enrich = await authedRequest(app, cookie, `/api/brands/${brand.id}/meta/enrich`, {
        method: 'POST',
        body: {},
      })
      assert.equal(enrich.status, 403)
    } finally {
      database.close()
    }
  })
})
