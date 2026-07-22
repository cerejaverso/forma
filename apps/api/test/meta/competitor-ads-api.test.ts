import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CompetitorAdSnapshot } from '@forma/contracts'
import { AuthService } from '../../src/auth.js'
import { createApp } from '../../src/app.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { CompetitorAdsRepository } from '../../src/meta/competitor-ads-repository.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'

async function fixture() {
  const database = createDatabase({ url: ':memory:' })
  await migrateDatabase(database)
  const authService = new AuthService({
    database,
    secret,
    bcryptCost: 4,
  })
  const competitorAdsRepository = new CompetitorAdsRepository(database)
  const app = createApp({
    database,
    authService,
    competitorAdsRepository,
    allowedOrigins: ['http://localhost:5173'],
    generationRateLimit: false,
  })
  return { app, authService, database, competitorAdsRepository }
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

describe('competitor ads API', () => {
  it('POST import URL → assisted_import + coverage BR; GET lista; DELETE remove', async () => {
    const { app, competitorAdsRepository } = await fixture()
    const { cookie } = await register(app, 'comp-ads-owner@example.com')
    const brandId = await createBrand(app, cookie)

    const imported = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/competitor-ads/import`,
      {
        method: 'POST',
        body: {
          competitorName: 'Concorrente BR',
          country: 'BR',
          url: 'https://www.facebook.com/ads/library/?id=98765432101&active_status=all',
          bodies: ['Frete grátis no fim de semana'],
          platforms: ['INSTAGRAM'],
        },
      },
    )
    assert.equal(imported.status, 201)
    const importedBody = await imported.json() as { ad: CompetitorAdSnapshot }
    assert.equal(importedBody.ad.source, 'assisted_import')
    assert.equal(importedBody.ad.coverage, 'assisted_recommended')
    assert.equal(importedBody.ad.brandId, brandId)
    assert.equal(importedBody.ad.adArchiveId, '98765432101')
    assert.equal(importedBody.ad.competitorName, 'Concorrente BR')
    assert.deepEqual(importedBody.ad.bodies, ['Frete grátis no fim de semana'])

    const listedRepo = await competitorAdsRepository.listByBrandId(brandId)
    assert.equal(listedRepo.length, 1)
    assert.equal(listedRepo[0]?.source, 'assisted_import')

    const listed = await authedRequest(app, cookie, `/api/brands/${brandId}/meta/competitor-ads`)
    assert.equal(listed.status, 200)
    const listedBody = await listed.json() as { ads: CompetitorAdSnapshot[] }
    assert.equal(listedBody.ads.length, 1)
    assert.equal(listedBody.ads[0]?.id, importedBody.ad.id)
    assert.equal(listedBody.ads[0]?.source, 'assisted_import')

    const deleted = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/competitor-ads/${importedBody.ad.id}`,
      { method: 'DELETE' },
    )
    assert.equal(deleted.status, 200)
    const deletedBody = await deleted.json() as { deleted: boolean; id: string }
    assert.equal(deletedBody.deleted, true)
    assert.equal(deletedBody.id, importedBody.ad.id)

    const after = await competitorAdsRepository.listByBrandId(brandId)
    assert.equal(after.length, 0)
  })

  it('import JSON mínimo sem URL persiste source assisted_import', async () => {
    const { app } = await fixture()
    const { cookie } = await register(app, 'comp-ads-json@example.com')
    const brandId = await createBrand(app, cookie)

    const imported = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/competitor-ads/import`,
      {
        method: 'POST',
        body: {
          competitorName: 'Loja X',
          adArchiveId: '12345678901',
          bodies: ['Copy colada da Ad Library'],
          pageId: 'page_x',
          notes: 'importação manual',
        },
      },
    )
    assert.equal(imported.status, 201)
    const body = await imported.json() as { ad: CompetitorAdSnapshot }
    assert.equal(body.ad.source, 'assisted_import')
    assert.equal(body.ad.coverage, 'assisted_recommended')
    assert.equal(body.ad.adArchiveId, '12345678901')
    assert.equal(body.ad.pageId, 'page_x')
  })

  it('rejeita claim de ROAS / gasto exato de concorrente', async () => {
    const { app } = await fixture()
    const { cookie } = await register(app, 'comp-ads-roas@example.com')
    const brandId = await createBrand(app, cookie)

    const withRoas = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/competitor-ads/import`,
      {
        method: 'POST',
        body: {
          competitorName: 'Rival',
          url: 'https://www.facebook.com/ads/library/?id=11122233344',
          notes: 'ROAS 4x confirmado',
        },
      },
    )
    assert.equal(withRoas.status, 422)
    const roasBody = await withRoas.json() as { error: { code: string } }
    assert.equal(roasBody.error.code, 'COMPETITOR_PERFORMANCE_CLAIM_FORBIDDEN')

    const withSpend = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/competitor-ads/import`,
      {
        method: 'POST',
        body: {
          competitorName: 'Rival',
          bodies: ['gasto exato de 50k/dia'],
          adArchiveId: '11122233345',
        },
      },
    )
    assert.equal(withSpend.status, 422)
    const spendBody = await withSpend.json() as { error: { code: string } }
    assert.equal(spendBody.error.code, 'COMPETITOR_PERFORMANCE_CLAIM_FORBIDDEN')
  })

  it('ownership: outra marca/usuário não lista nem apaga', async () => {
    const { app } = await fixture()
    const owner = await register(app, 'comp-ads-owner2@example.com')
    const other = await register(app, 'comp-ads-other@example.com')
    const ownerBrand = await createBrand(app, owner.cookie, 'Marca Owner')
    const otherBrand = await createBrand(app, other.cookie, 'Marca Other')

    const imported = await authedRequest(
      app,
      owner.cookie,
      `/api/brands/${ownerBrand}/meta/competitor-ads/import`,
      {
        method: 'POST',
        body: {
          competitorName: 'Só Owner',
          url: 'https://www.facebook.com/ads/library/?id=55566677788',
        },
      },
    )
    assert.equal(imported.status, 201)
    const ad = (await imported.json() as { ad: CompetitorAdSnapshot }).ad

    const foreignList = await authedRequest(
      app,
      other.cookie,
      `/api/brands/${ownerBrand}/meta/competitor-ads`,
    )
    assert.equal(foreignList.status, 404)

    const foreignDelete = await authedRequest(
      app,
      other.cookie,
      `/api/brands/${ownerBrand}/meta/competitor-ads/${ad.id}`,
      { method: 'DELETE' },
    )
    assert.equal(foreignDelete.status, 404)

    const emptyOther = await authedRequest(
      app,
      other.cookie,
      `/api/brands/${otherBrand}/meta/competitor-ads`,
    )
    assert.equal(emptyOther.status, 200)
    const emptyBody = await emptyOther.json() as { ads: CompetitorAdSnapshot[] }
    assert.equal(emptyBody.ads.length, 0)

    const stillThere = await authedRequest(
      app,
      owner.cookie,
      `/api/brands/${ownerBrand}/meta/competitor-ads`,
    )
    assert.equal(stillThere.status, 200)
    const stillBody = await stillThere.json() as { ads: CompetitorAdSnapshot[] }
    assert.equal(stillBody.ads.length, 1)
  })

  it('repository respeita source ads_archive_api e assisted_import', async () => {
    const { app, competitorAdsRepository } = await fixture()
    const { cookie } = await register(app, 'comp-ads-source@example.com')
    const ownedBrand = await createBrand(app, cookie)
    const now = '2026-07-22T12:00:00.000Z'

    const assisted: CompetitorAdSnapshot = {
      id: 'cad_assisted_1',
      brandId: ownedBrand,
      competitorName: 'A',
      source: 'assisted_import',
      coverage: 'assisted_recommended',
      bodies: ['assisted'],
      platforms: [],
      active: true,
      importedAt: now,
    }
    const archive: CompetitorAdSnapshot = {
      id: 'cad_archive_1',
      brandId: ownedBrand,
      competitorName: 'B',
      source: 'ads_archive_api',
      coverage: 'eu_commercial',
      adArchiveId: '99988877766',
      bodies: ['archive'],
      platforms: ['FACEBOOK'],
      active: true,
      importedAt: now,
      euTotalReach: 1000,
    }

    await competitorAdsRepository.save(assisted)
    await competitorAdsRepository.save(archive)
    const listed = await competitorAdsRepository.listByBrandId(ownedBrand)
    assert.equal(listed.length, 2)
    assert.ok(listed.some((ad) => ad.source === 'assisted_import'))
    assert.ok(listed.some((ad) => ad.source === 'ads_archive_api'))
  })

  it('rejeita URL inválida e body vazio', async () => {
    const { app } = await fixture()
    const { cookie } = await register(app, 'comp-ads-invalid@example.com')
    const brandId = await createBrand(app, cookie)

    const empty = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/competitor-ads/import`,
      {
        method: 'POST',
        body: { competitorName: 'X' },
      },
    )
    assert.equal(empty.status, 400)

    const badUrl = await authedRequest(
      app,
      cookie,
      `/api/brands/${brandId}/meta/competitor-ads/import`,
      {
        method: 'POST',
        body: {
          competitorName: 'X',
          url: 'https://example.com/not-ad-library?id=12345678901',
        },
      },
    )
    assert.equal(badUrl.status, 422)
  })
})
