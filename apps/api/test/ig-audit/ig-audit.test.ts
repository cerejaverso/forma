import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  IG_AUDIT_DIMENSIONS,
  type IgAudit,
  type IgAuditScoreItem,
} from '@forma/contracts'
import { Hono } from 'hono'
import { AuthService, type AuthenticatedSession } from '../../src/auth.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { DomainRepository, type BrandWrite } from '../../src/domain-repository.js'
import { IgAuditRepository } from '../../src/ig-audit/ig-audit-repository.js'
import {
  computeOverallScore,
  createIgAudit,
  updateIgAudit,
} from '../../src/ig-audit/ig-audit-service.js'
import { registerIgAuditRoutes } from '../../src/ig-audit/register-routes.js'
import { NOW } from '../domain/fixtures.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'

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

function fullScores(score = 7): IgAuditScoreItem[] {
  return IG_AUDIT_DIMENSIONS.map((dimension) => ({
    dimension,
    score,
    note: `${dimension} ok`,
  }))
}

describe('ig-audit service', () => {
  it('cria draft parcial e calcula overallScore', () => {
    const audit = createIgAudit({
      id: 'igaudit_1',
      brandId: 'brand_1',
      handle: '@ceramica',
      scores: [
        { dimension: 'bio', score: 8 },
        { dimension: 'grid', score: 6 },
      ],
      notes: 'Primeira passada.',
      now: NOW,
    })
    assert.equal(audit.status, 'draft')
    assert.equal(audit.overallScore, 7)
    assert.equal(audit.handle, '@ceramica')
    assert.equal(computeOverallScore([]), null)
  })

  it('rejeita completed sem checklist completo', () => {
    assert.throws(
      () => createIgAudit({
        id: 'igaudit_bad',
        brandId: 'brand_1',
        status: 'completed',
        scores: [{ dimension: 'bio', score: 9 }],
        now: NOW,
      }),
      /completed exige scores/,
    )
  })

  it('completa draft → completed com todos os scores', () => {
    const draft = createIgAudit({
      id: 'igaudit_2',
      brandId: 'brand_1',
      scores: [{ dimension: 'bio', score: 5 }],
      now: NOW,
    })
    const completed = updateIgAudit({
      existing: draft,
      patch: { scores: fullScores(8), status: 'completed' },
      now: '2026-07-22T15:00:00.000Z',
    })
    assert.equal(completed.status, 'completed')
    assert.equal(completed.overallScore, 8)
    assert.equal(completed.completedAt, '2026-07-22T15:00:00.000Z')
    assert.equal(completed.scores.length, IG_AUDIT_DIMENSIONS.length)
  })
})

async function fixture() {
  const database = createDatabase({ url: ':memory:' })
  await migrateDatabase(database)
  const authService = new AuthService({
    database,
    secret,
    bcryptCost: 4,
  })
  const repository = new DomainRepository(database)
  const igAudits = new IgAuditRepository(database)

  const ownerSession = await authService.register({
    name: 'Owner',
    email: 'igaudit-owner@example.com',
    password: 'segredo-forte-123',
  })
  const strangerSession = await authService.register({
    name: 'Stranger',
    email: 'igaudit-stranger@example.com',
    password: 'segredo-forte-123',
  })

  const brand = await repository.createBrand(ownerSession.user.id, brandWrite('Cerâmica Forma'))

  type Variables = {
    requestId?: string
    authSession?: AuthenticatedSession
  }

  const app = new Hono<{ Variables: Variables }>()
  app.use('/api/*', async (c, next) => {
    c.set('requestId', 'req_test_ig_audit')
    const userId = c.req.header('x-test-user-id')
    if (userId === ownerSession.user.id) c.set('authSession', ownerSession)
    else if (userId === strangerSession.user.id) c.set('authSession', strangerSession)
    await next()
  })

  registerIgAuditRoutes(app, {
    repository,
    igAudits,
    getUserId: (c) => {
      const session = c.get('authSession')
      if (!session) throw new Error('UNAUTHENTICATED')
      return session.user.id
    },
    now: () => NOW,
  })

  const request = (
    path: string,
    options: {
      method?: string
      body?: unknown
      userId?: string
    } = {},
  ) => {
    const headers: Record<string, string> = {
      'x-test-user-id': options.userId ?? ownerSession.user.id,
    }
    if (options.body !== undefined) headers['content-type'] = 'application/json'
    return app.request(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  }

  return {
    database,
    igAudits,
    brand,
    strangerId: strangerSession.user.id,
    request,
  }
}

describe('ig-audit API (registerIgAuditRoutes)', () => {
  it('CRUD por brand + ownership 404 + filtro status', async () => {
    const { database, brand, strangerId, request, igAudits } = await fixture()
    try {
      const created = await request(`/api/brands/${brand.id}/ig-audits`, {
        method: 'POST',
        body: {
          handle: '@ceramicaforma',
          scores: [
            { dimension: 'bio', score: 7, note: 'CTA fraco no link' },
            { dimension: 'cta', score: 4 },
          ],
          notes: 'Passada manual Wave 3.0',
        },
      })
      assert.equal(created.status, 201)
      const createdBody = await created.json() as { audit: IgAudit }
      assert.equal(createdBody.audit.brandId, brand.id)
      assert.equal(createdBody.audit.status, 'draft')
      assert.equal(createdBody.audit.overallScore, 5.5)

      const listed = await request(`/api/brands/${brand.id}/ig-audits`)
      assert.equal(listed.status, 200)
      const listedBody = await listed.json() as { audits: IgAudit[] }
      assert.equal(listedBody.audits.length, 1)

      const got = await request(`/api/brands/${brand.id}/ig-audits/${createdBody.audit.id}`)
      assert.equal(got.status, 200)

      const foreign = await request(`/api/brands/${brand.id}/ig-audits`, {
        userId: strangerId,
      })
      assert.equal(foreign.status, 404)

      const incomplete = await request(
        `/api/brands/${brand.id}/ig-audits/${createdBody.audit.id}`,
        {
          method: 'PATCH',
          body: { status: 'completed' },
        },
      )
      assert.equal(incomplete.status, 422)

      const completed = await request(
        `/api/brands/${brand.id}/ig-audits/${createdBody.audit.id}`,
        {
          method: 'PATCH',
          body: {
            status: 'completed',
            scores: fullScores(9),
            notes: 'Fechada.',
          },
        },
      )
      assert.equal(completed.status, 200)
      const completedBody = await completed.json() as { audit: IgAudit }
      assert.equal(completedBody.audit.status, 'completed')
      assert.equal(completedBody.audit.overallScore, 9)
      assert.equal(completedBody.audit.completedAt, NOW)

      const filtered = await request(`/api/brands/${brand.id}/ig-audits?status=completed`)
      assert.equal(filtered.status, 200)
      const filteredBody = await filtered.json() as { audits: IgAudit[] }
      assert.equal(filteredBody.audits.length, 1)

      const inRepo = await igAudits.list(brand.id, 'completed')
      assert.equal(inRepo.length, 1)

      const deleted = await request(
        `/api/brands/${brand.id}/ig-audits/${createdBody.audit.id}`,
        { method: 'DELETE' },
      )
      assert.equal(deleted.status, 200)
      assert.equal(await igAudits.get(brand.id, createdBody.audit.id), null)
    } finally {
      database.close()
    }
  })
})
