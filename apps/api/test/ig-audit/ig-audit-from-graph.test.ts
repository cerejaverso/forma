import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { IgAudit, MetaConnection } from '@forma/contracts'
import { Hono } from 'hono'
import { AuthService, type AuthenticatedSession } from '../../src/auth.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { DomainRepository, type BrandWrite } from '../../src/domain-repository.js'
import { FakeGraphIgProfileClient } from '../../src/ig-audit/graph-ig-profile-client.js'
import { IgAuditRepository } from '../../src/ig-audit/ig-audit-repository.js'
import { registerIgAuditRoutes } from '../../src/ig-audit/register-routes.js'
import { seedIgAuditScoresFromGraph } from '../../src/ig-audit/seed-ig-audit-from-graph.js'
import { MetaConnectRepository } from '../../src/meta/meta-connect-repository.js'
import { NOW } from '../domain/fixtures.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'
const TOKEN = 'EAAB_ig_audit_graph_secret_token'

const brandWrite = (name: string): BrandWrite => ({
  name,
  website: '',
  description: '',
  socialLinks: [],
  industry: '',
  audience: '',
  offer: '',
  voice: '',
  differentiators: '',
  proofPoints: '',
  visualStyle: '',
  guardrails: '',
  preferredTerms: [],
  forbiddenTerms: [],
  country: 'BR',
  language: 'pt-BR',
  timezone: 'America/Sao_Paulo',
  channels: ['Instagram'],
  defaultCta: '',
  palette: [],
})

describe('seedIgAuditScoresFromGraph', () => {
  it('sugere scores sem inventar highlights/voz e sem ROAS', () => {
    const scores = seedIgAuditScoresFromGraph({
      igUserId: 'ig_1',
      username: 'marca',
      biography: 'Cerâmica artesanal. Compre pelo link na bio.',
      website: 'https://exemplo.com.br',
      profilePictureUrl: 'https://cdn.example/pic.jpg',
      mediaCount: 24,
      followersCount: 900,
      media: [
        {
          id: 'm1',
          mediaType: 'IMAGE',
          caption: 'Peça nova',
          timestamp: '2026-07-20T12:00:00+0000',
        },
        {
          id: 'm2',
          mediaType: 'VIDEO',
          caption: 'Bastidor',
          timestamp: '2026-07-18T12:00:00+0000',
        },
        {
          id: 'm3',
          mediaType: 'CAROUSEL_ALBUM',
          caption: 'Coleção',
          timestamp: '2026-07-16T12:00:00+0000',
        },
      ],
    })

    const dims = new Set(scores.map((item) => item.dimension))
    assert.ok(dims.has('bio'))
    assert.ok(dims.has('cta'))
    assert.ok(dims.has('content_mix'))
    assert.equal(dims.has('highlights'), false)
    assert.equal(dims.has('voice_consistency'), false)
    assert.ok(scores.every((item) => item.score >= 0 && item.score <= 10))
    assert.ok(scores.every((item) => !/roas/i.test(item.note ?? '')))
  })
})

describe('ig-audit from-graph', () => {
  it('cria draft semeado quando Meta+IG estão conectados', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    const authService = new AuthService({ database, secret, bcryptCost: 4 })
    const repository = new DomainRepository(database)
    const igAudits = new IgAuditRepository(database)
    const metaConnectRepository = new MetaConnectRepository(database)

    const owner = await authService.register({
      name: 'Owner',
      email: 'igaudit-graph@example.com',
      password: 'segredo-forte-123',
    })
    const brand = await repository.createBrand(owner.user.id, brandWrite('Ateliê Graph'))

    const connection: MetaConnection = {
      id: 'conn_ig_audit',
      brandId: brand.id,
      userId: owner.user.id,
      status: 'connected',
      scopes: ['instagram_basic', 'instagram_manage_insights', 'ads_read'],
      assets: {
        pageId: 'page_1',
        pageName: 'Page',
        igUserId: 'ig_owned_1',
        igUsername: 'ateliegraph',
        adAccountIds: ['act_1'],
      },
      connectedAt: NOW,
      updatedAt: NOW,
      lastError: null,
    }
    await metaConnectRepository.saveConnection(connection)
    await metaConnectRepository.save({
      connectionId: connection.id,
      accessToken: TOKEN,
      tokenType: 'long_lived',
      expiresAt: null,
    })

    type Variables = {
      requestId?: string
      authSession?: AuthenticatedSession
    }
    const app = new Hono<{ Variables: Variables }>()
    app.use('/api/*', async (c, next) => {
      c.set('requestId', 'req_ig_audit_graph')
      c.set('authSession', owner)
      await next()
    })

    registerIgAuditRoutes(app, {
      repository,
      igAudits,
      metaConnectRepository,
      igProfileClient: new FakeGraphIgProfileClient({
        igUserId: 'ig_owned_1',
        username: 'ateliegraph',
        biography: 'Studio de cerâmica. Agende pelo WhatsApp.',
        website: 'https://atelie.example',
        profilePictureUrl: 'https://cdn.example/a.jpg',
        mediaCount: 12,
        followersCount: 500,
        media: [
          { id: '1', mediaType: 'IMAGE', timestamp: '2026-07-21T10:00:00+0000' },
          { id: '2', mediaType: 'VIDEO', timestamp: '2026-07-19T10:00:00+0000' },
          { id: '3', mediaType: 'IMAGE', timestamp: '2026-07-17T10:00:00+0000' },
        ],
      }),
      getUserId: () => owner.user.id,
      now: () => NOW,
    })

    try {
      const response = await app.request(`/api/brands/${brand.id}/ig-audits/from-graph`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
      assert.equal(response.status, 201)
      const body = await response.json() as { audit: IgAudit }
      assert.equal(body.audit.status, 'draft')
      assert.equal(body.audit.handle, '@ateliegraph')
      assert.ok((body.audit.scores?.length ?? 0) >= 5)
      assert.match(body.audit.notes ?? '', /Graph/i)
      assert.equal(body.audit.completedAt, undefined)
      assert.equal(JSON.stringify(body).includes(TOKEN), false)
    } finally {
      database.close()
    }
  })
})
