import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BrandProfile } from '@forma/contracts'
import { AuthService } from '../../src/auth.js'
import { createApp } from '../../src/app.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { BrandProfileRepository } from '../../src/brand-profile/brand-profile-repository.js'
import { DomainRepository } from '../../src/domain-repository.js'
import { minimalDraft } from '../domain/fixtures.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'

async function fixture() {
  const database = createDatabase({ url: ':memory:' })
  await migrateDatabase(database)
  const authService = new AuthService({
    database,
    secret,
    bcryptCost: 4,
  })
  const app = createApp({
    database,
    authService,
    allowedOrigins: ['http://localhost:5173'],
  })
  return {
    app,
    database,
    repository: new DomainRepository(database),
    profiles: new BrandProfileRepository(database),
  }
}

function cookieFrom(response: Response) {
  const header = response.headers.get('set-cookie')
  assert.ok(header, 'expected a Set-Cookie header')
  return header.split(';')[0] ?? ''
}

async function register(
  app: ReturnType<typeof createApp>,
  email: string,
  name = 'Pessoa Teste',
) {
  const response = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, email, password: 'segredo-forte-123' }),
  })
  assert.equal(response.status, 201)
  return { response, cookie: cookieFrom(response) }
}

function authedRequest(
  app: ReturnType<typeof createApp>,
  cookie: string,
  path: string,
  options: { method?: string; body?: unknown; csrf?: boolean } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { cookie }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.csrf ?? ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers['x-forma-csrf'] = '1'
  }
  return app.request(path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
}

async function createBrand(app: ReturnType<typeof createApp>, cookie: string, name = 'Cerâmica Forma') {
  const response = await authedRequest(app, cookie, '/api/brands', {
    method: 'POST',
    body: {
      name,
      channels: ['Instagram'],
      palette: ['#C45C26'],
    },
  })
  assert.equal(response.status, 201)
  const body = await response.json() as { brand: { id: string } }
  return body.brand.id
}

function draftBody(brandId: string, overrides: Record<string, unknown> = {}) {
  const { brandId: _ignored, ...rest } = minimalDraft({ brandId, ...overrides })
  return rest
}

describe('brand profile API', () => {
  it('get retorna null sem perfil; put cria; patch bumpa versão', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'profile-owner@example.com', 'Owner')
      const brandId = await createBrand(app, cookie)

      const empty = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`)
      assert.equal(empty.status, 200)
      assert.deepEqual(await empty.json(), { profile: null })

      const created = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: draftBody(brandId),
      })
      assert.equal(created.status, 201)
      const createdBody = await created.json() as { profile: BrandProfile }
      assert.equal(createdBody.profile.brandId, brandId)
      assert.equal(createdBody.profile.version, 1)
      assert.equal(createdBody.profile.status, 'provisional')
      assert.ok(createdBody.profile.instructionsForAgents)

      const got = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`)
      assert.equal(got.status, 200)
      const gotBody = await got.json() as { profile: BrandProfile }
      assert.equal(gotBody.profile.id, createdBody.profile.id)
      assert.equal(gotBody.profile.version, 1)

      const patched = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`, {
        method: 'PATCH',
        body: draftBody(brandId, {
          synthesis: 'Síntese revisada com mais clareza sobre o ateliê.',
        }),
      })
      assert.equal(patched.status, 200)
      const patchedBody = await patched.json() as { profile: BrandProfile }
      assert.equal(patchedBody.profile.id, createdBody.profile.id)
      assert.equal(patchedBody.profile.version, 2)
      assert.equal(patchedBody.profile.createdAt, createdBody.profile.createdAt)
      assert.match(patchedBody.profile.synthesis, /revisada/)
    } finally {
      database.close()
    }
  })

  it('validate marca validated quando completo e 403 quando incompleto', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'profile-validate@example.com', 'Validator')
      const brandId = await createBrand(app, cookie)

      const incomplete = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: draftBody(brandId, {
          evidenceSamples: [],
          soundsLike: [],
          doesNotSoundLike: [],
        }),
      })
      assert.equal(incomplete.status, 201)

      const rejected = await authedRequest(
        app,
        cookie,
        `/api/brands/${brandId}/profile/validate`,
        { method: 'POST' },
      )
      assert.equal(rejected.status, 403)
      const rejectedBody = await rejected.json() as {
        error: { code: string; details?: Array<{ path: string }> }
      }
      assert.equal(rejectedBody.error.code, 'BRAND_PROFILE_INCOMPLETE')
      const codes = new Set((rejectedBody.error.details ?? []).map((item) => item.path))
      assert.ok(codes.has('insufficient_evidence'))
      assert.ok(codes.has('missing_sounds_like'))
      assert.ok(codes.has('missing_does_not_sound_like'))

      const complete = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: draftBody(brandId),
      })
      assert.equal(complete.status, 200)
      const before = (await complete.json() as { profile: BrandProfile }).profile
      assert.equal(before.status, 'provisional')

      const validated = await authedRequest(
        app,
        cookie,
        `/api/brands/${brandId}/profile/validate`,
        { method: 'POST' },
      )
      assert.equal(validated.status, 200)
      const validatedBody = await validated.json() as { profile: BrandProfile }
      assert.equal(validatedBody.profile.status, 'validated')
      assert.equal(validatedBody.profile.version, before.version + 1)
      assert.equal(validatedBody.profile.id, before.id)
    } finally {
      database.close()
    }
  })

  it('ownership: 404 para marca inexistente ou de outro usuário', async () => {
    const { app, database } = await fixture()
    try {
      const owner = await register(app, 'profile-owner-2@example.com', 'Owner')
      const stranger = await register(app, 'profile-stranger@example.com', 'Stranger')
      const brandId = await createBrand(app, owner.cookie)

      await authedRequest(app, owner.cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: draftBody(brandId),
      })

      const missing = await authedRequest(app, owner.cookie, '/api/brands/does-not-exist/profile')
      assert.equal(missing.status, 404)

      const foreignGet = await authedRequest(
        app,
        stranger.cookie,
        `/api/brands/${brandId}/profile`,
      )
      assert.equal(foreignGet.status, 404)

      const foreignPut = await authedRequest(
        app,
        stranger.cookie,
        `/api/brands/${brandId}/profile`,
        { method: 'PUT', body: draftBody(brandId) },
      )
      assert.equal(foreignPut.status, 404)

      const foreignValidate = await authedRequest(
        app,
        stranger.cookie,
        `/api/brands/${brandId}/profile/validate`,
        { method: 'POST' },
      )
      assert.equal(foreignValidate.status, 404)

      const validateMissing = await authedRequest(
        app,
        owner.cookie,
        `/api/brands/${await createBrand(app, owner.cookie, 'Sem perfil')}/profile/validate`,
        { method: 'POST' },
      )
      assert.equal(validateMissing.status, 404)
    } finally {
      database.close()
    }
  })

  it('repository get/save respeita ownership por userId', async () => {
    const { app, database, repository, profiles } = await fixture()
    try {
      const owner = await register(app, 'repo-owner@example.com', 'Owner')
      const stranger = await register(app, 'repo-stranger@example.com', 'Stranger')
      const brandId = await createBrand(app, owner.cookie)
      const ownerUser = await repository.listBrands(
        (await (await authedRequest(app, owner.cookie, '/api/auth/me')).json() as {
          user: { id: string }
        }).user.id,
      )
      assert.equal(ownerUser[0]?.id, brandId)

      const meOwner = await authedRequest(app, owner.cookie, '/api/auth/me')
      const ownerId = (await meOwner.json() as { user: { id: string } }).user.id
      const meStranger = await authedRequest(app, stranger.cookie, '/api/auth/me')
      const strangerId = (await meStranger.json() as { user: { id: string } }).user.id

      const created = await authedRequest(app, owner.cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: draftBody(brandId),
      })
      assert.equal(created.status, 201)
      const profile = (await created.json() as { profile: BrandProfile }).profile

      assert.equal((await profiles.getByBrandId(ownerId, brandId))?.id, profile.id)
      assert.equal(await profiles.getByBrandId(strangerId, brandId), null)

      await assert.rejects(
        () => profiles.save(strangerId, { ...profile, synthesis: 'Tentativa invasora' }),
        /Marca não encontrada/,
      )
    } finally {
      database.close()
    }
  })

  it('arquiva versão anterior e expõe history/diff', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'history@example.com')
      const brandId = await createBrand(app, cookie)

      const v1 = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: draftBody(brandId),
      })
      assert.equal(v1.status, 201)
      const first = (await v1.json() as { profile: BrandProfile }).profile
      assert.equal(first.version, 1)

      const v2 = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: {
          ...draftBody(brandId),
          synthesis: 'Síntese atualizada para v2',
        },
      })
      assert.equal(v2.status, 200)
      const second = (await v2.json() as { profile: BrandProfile }).profile
      assert.equal(second.version, 2)

      const versionsResponse = await authedRequest(app, cookie, `/api/brands/${brandId}/profile/versions`)
      assert.equal(versionsResponse.status, 200)
      const versions = (await versionsResponse.json() as {
        versions: Array<{ version: number; current: boolean }>
      }).versions
      assert.ok(versions.some((item) => item.version === 2 && item.current))
      assert.ok(versions.some((item) => item.version === 1 && !item.current))

      const archived = await authedRequest(app, cookie, `/api/brands/${brandId}/profile/versions/1`)
      assert.equal(archived.status, 200)
      const archivedProfile = (await archived.json() as { profile: BrandProfile }).profile
      assert.equal(archivedProfile.version, 1)
      assert.equal(archivedProfile.synthesis, first.synthesis)

      const diffResponse = await authedRequest(
        app,
        cookie,
        `/api/brands/${brandId}/profile/diff?from=1&to=2`,
      )
      assert.equal(diffResponse.status, 200)
      const diff = (await diffResponse.json() as {
        diff: { fromVersion: number; toVersion: number; changes: Array<{ path: string }> }
      }).diff
      assert.equal(diff.fromVersion, 1)
      assert.equal(diff.toVersion, 2)
      assert.ok(diff.changes.some((change) => change.path === 'synthesis'))
    } finally {
      database.close()
    }
  })
})
