import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type {
  BastidorItem,
  ContentPiece,
  PersonaMap,
} from '@forma/contracts'
import { Hono } from 'hono'
import { AuthService, type AuthenticatedSession } from '../../src/auth.js'
import { BrandProfileRepository } from '../../src/brand-profile/brand-profile-repository.js'
import { createBrandProfile } from '../../src/brand-profile/brand-profile-service.js'
import { ContentStudioRepository } from '../../src/content-studio/content-studio-repository.js'
import { registerContentStudioRoutes } from '../../src/content-studio/register-routes.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { DomainRepository, type BrandWrite } from '../../src/domain-repository.js'
import { NOW, minimalDraft } from '../domain/fixtures.js'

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
  forbiddenTerms: ['luxo acessível', 'revolucionário'],
  country: 'BR',
  language: 'pt-BR',
  timezone: 'America/Sao_Paulo',
  channels: ['Instagram'],
  defaultCta: '',
  palette: [],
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
  const contentStudio = new ContentStudioRepository(database)
  const brandProfiles = new BrandProfileRepository(database)

  const ownerSession = await authService.register({
    name: 'Owner',
    email: 'cs-owner@example.com',
    password: 'segredo-forte-123',
  })
  const strangerSession = await authService.register({
    name: 'Stranger',
    email: 'cs-stranger@example.com',
    password: 'segredo-forte-123',
  })

  const brand = await repository.createBrand(ownerSession.user.id, brandWrite('Cerâmica Forma'))
  const profile = createBrandProfile(minimalDraft({ brandId: brand.id }), {
    id: 'bp_cs',
    now: NOW,
    validate: true,
  })
  await brandProfiles.save(ownerSession.user.id, profile)

  type Variables = {
    requestId?: string
    authSession?: AuthenticatedSession
  }

  const app = new Hono<{ Variables: Variables }>()
  app.use('/api/*', async (c, next) => {
    c.set('requestId', 'req_test_content_studio')
    const userId = c.req.header('x-test-user-id')
    if (userId === ownerSession.user.id) c.set('authSession', ownerSession)
    else if (userId === strangerSession.user.id) c.set('authSession', strangerSession)
    await next()
  })

  registerContentStudioRoutes(app, {
    repository,
    contentStudio,
    brandProfiles,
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
    contentStudio,
    brand,
    ownerId: ownerSession.user.id,
    strangerId: strangerSession.user.id,
    request,
  }
}

describe('content studio API (registerContentStudioRoutes)', () => {
  it('personas: POST cria, GET lista e GET by id; ownership 404', async () => {
    const { database, brand, strangerId, request } = await fixture()
    try {
      const created = await request(`/api/brands/${brand.id}/personas`, {
        method: 'POST',
        body: {
          name: 'Montadora de mesa',
          summary: 'Escolhe peças com critério tátil.',
          context: [{
            text: 'Mora em apto pequeno.',
            status: 'supported',
            evidenceNote: 'DMs de encomenda.',
          }],
          problems: [],
          desires: [],
          objections: [],
          buyingBehavior: [],
          languageNotes: [],
        },
      })
      assert.equal(created.status, 201)
      const createdBody = await created.json() as { persona: PersonaMap }
      assert.equal(createdBody.persona.brandId, brand.id)
      assert.equal(createdBody.persona.name, 'Montadora de mesa')

      const listed = await request(`/api/brands/${brand.id}/personas`)
      assert.equal(listed.status, 200)
      const listedBody = await listed.json() as { personas: PersonaMap[] }
      assert.equal(listedBody.personas.length, 1)
      assert.equal(listedBody.personas[0]?.id, createdBody.persona.id)

      const got = await request(`/api/brands/${brand.id}/personas/${createdBody.persona.id}`)
      assert.equal(got.status, 200)
      const gotBody = await got.json() as { persona: PersonaMap }
      assert.equal(gotBody.persona.id, createdBody.persona.id)

      const foreign = await request(`/api/brands/${brand.id}/personas`, {
        userId: strangerId,
      })
      assert.equal(foreign.status, 404)
    } finally {
      database.close()
    }
  })

  it('bastidores: POST + PATCH status usable→used; rejeita atalho raw→used', async () => {
    const { database, brand, request } = await fixture()
    try {
      const created = await request(`/api/brands/${brand.id}/bastidores`, {
        method: 'POST',
        body: {
          category: 'work',
          scene: 'Aprendi a aceitar o craquelado irregular no segundo lote do mês.',
          whyItMatters: 'Processo real que o público reconhece.',
          detailsToCapture: ['lote', 'craquelado'],
          exposureLimit: 'sem clientes',
        },
      })
      assert.equal(created.status, 201)
      const createdBody = await created.json() as { bastidor: BastidorItem }
      assert.equal(createdBody.bastidor.status, 'usable')
      assert.ok(createdBody.bastidor.score >= 60)

      const used = await request(
        `/api/brands/${brand.id}/bastidores/${createdBody.bastidor.id}/status`,
        { method: 'PATCH', body: { status: 'used' } },
      )
      assert.equal(used.status, 200)
      const usedBody = await used.json() as { bastidor: BastidorItem }
      assert.equal(usedBody.bastidor.status, 'used')

      const raw = await request(`/api/brands/${brand.id}/bastidores`, {
        method: 'POST',
        body: {
          category: 'personal',
          scene: 'Café.',
          detailsToCapture: [],
        },
      })
      assert.equal(raw.status, 201)
      const rawBody = await raw.json() as { bastidor: BastidorItem }
      assert.equal(rawBody.bastidor.status, 'raw')

      const shortcut = await request(
        `/api/brands/${brand.id}/bastidores/${rawBody.bastidor.id}/status`,
        { method: 'PATCH', body: { status: 'used' } },
      )
      assert.equal(shortcut.status, 422)
      const shortcutBody = await shortcut.json() as { error: { code: string } }
      assert.equal(shortcutBody.error.code, 'BASTIDOR_STATUS_INVALID')

      const listed = await request(`/api/brands/${brand.id}/bastidores?status=used`)
      assert.equal(listed.status, 200)
      const listedBody = await listed.json() as { bastidores: BastidorItem[] }
      assert.equal(listedBody.bastidores.length, 1)
      assert.equal(listedBody.bastidores[0]?.id, createdBody.bastidor.id)
    } finally {
      database.close()
    }
  })

  it('content-pieces: POST cria com voice lint; adapt 1→N; rejeita termo proibido', async () => {
    const { database, brand, contentStudio, request } = await fixture()
    try {
      const created = await request(`/api/brands/${brand.id}/content-pieces`, {
        method: 'POST',
        body: {
          argumentId: 'arg_1',
          format: 'feed_static',
          function: 'connection',
          title: 'Processo no torno',
          body: 'O esmalte falhou duas vezes antes de encontrar o tom certo.',
        },
      })
      assert.equal(created.status, 201)
      const createdBody = await created.json() as { piece: ContentPiece }
      assert.equal(createdBody.piece.argumentId, 'arg_1')
      assert.ok(createdBody.piece.voiceBrief)

      const forbidden = await request(`/api/brands/${brand.id}/content-pieces`, {
        method: 'POST',
        body: {
          argumentId: 'arg_bad',
          format: 'feed_static',
          function: 'promotion',
          title: 'Hype',
          body: 'Chegou o luxo acessível da casa.',
        },
      })
      assert.equal(forbidden.status, 422)
      const forbiddenBody = await forbidden.json() as { error: { code: string; message: string } }
      assert.equal(forbiddenBody.error.code, 'CONTENT_PIECE_INVALID')
      assert.match(forbiddenBody.error.message, /Voice lint falhou/)

      const adapted = await request(`/api/brands/${brand.id}/content-pieces/adapt`, {
        method: 'POST',
        body: {
          argumentId: 'arg_adapt',
          argument: 'O esmalte falhou duas vezes antes de encontrar o tom certo.',
          function: 'connection',
        },
      })
      assert.equal(adapted.status, 201)
      const adaptedBody = await adapted.json() as { pieces: ContentPiece[] }
      assert.equal(adaptedBody.pieces.length, 3)
      assert.ok(adaptedBody.pieces.every((piece) => piece.argumentId === 'arg_adapt'))
      assert.deepEqual(
        adaptedBody.pieces.map((piece) => piece.format).sort(),
        ['feed_static', 'reel', 'stories'].sort(),
      )

      const listed = await request(`/api/brands/${brand.id}/content-pieces?argumentId=arg_adapt`)
      assert.equal(listed.status, 200)
      const listedBody = await listed.json() as { pieces: ContentPiece[] }
      assert.equal(listedBody.pieces.length, 3)

      const inRepo = await contentStudio.listContentPieces(brand.id, 'arg_adapt')
      assert.equal(inRepo.length, 3)
    } finally {
      database.close()
    }
  })
})
