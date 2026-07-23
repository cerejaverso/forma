import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CompetitorAdSnapshot } from '@forma/contracts'
import { Hono } from 'hono'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { FakeAdsLibraryClient } from '../../src/meta/ads-library-client.js'
import { CompetitorAdsRepository } from '../../src/meta/competitor-ads-repository.js'
import { searchAndImportAdsLibrary } from '../../src/meta/ads-library-search.js'
import { registerAdsLibraryRoutes } from '../../src/meta/register-ads-library-routes.js'

const NOW = '2026-07-22T18:00:00.000Z'
const TOKEN = 'EAAB_test_ads_library_token'

async function seedBrand(database: ReturnType<typeof createDatabase>) {
  const now = NOW
  await database.execute({
    sql: `INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
    args: ['user_ads', 'ads@example.com', 'Ads', 'hash', now, now],
  })
  await database.execute({
    sql: `INSERT INTO brands (
      id, user_id, name, website, description, social_links_json, industry, audience, offer, voice,
      differentiators, proof_points, visual_style, guardrails,
      preferred_terms_json, forbidden_terms_json, country, language, timezone,
      channels_json, default_cta, palette_json, created_at, updated_at
    ) VALUES (?, ?, ?, '', '', '[]', '', '', '', '', '', '', '', '', '[]', '[]', 'BR', 'pt-BR', 'America/Sao_Paulo', '[]', '', '[]', ?, ?)`,
    args: ['brand_ads', 'user_ads', 'Marca Ads', now, now],
  })
  return { userId: 'user_ads', brandId: 'brand_ads' }
}

function minimalApp(options: {
  adsLibraryClient?: FakeAdsLibraryClient
  competitorAdsRepository: CompetitorAdsRepository
  userId?: string | null
  brandId?: string
  accessToken?: string | null
}) {
  const app = new Hono()
  registerAdsLibraryRoutes(app, {
    adsLibraryClient: options.adsLibraryClient,
    competitorAdsRepository: options.competitorAdsRepository,
    getUserId: () => options.userId === undefined ? 'user_ads' : options.userId,
    getBrandForUser: async (userId, brandId) => {
      if (userId !== 'user_ads') return null
      if (brandId !== (options.brandId ?? 'brand_ads')) return null
      return { id: brandId }
    },
    getAccessToken: async () => (
      options.accessToken === undefined ? TOKEN : options.accessToken
    ),
    now: () => NOW,
    idFactory: (index) => `cad_lib_${index}`,
  })
  return app
}

describe('ads library search + import', () => {
  it('searchAndImportAdsLibrary persiste source ads_archive_api e coverage honesta', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    const { brandId } = await seedBrand(database)
    const repository = new CompetitorAdsRepository(database)
    const client = new FakeAdsLibraryClient([
      {
        id: '11122233344',
        page_id: 'page_comp_de',
        ad_creative_bodies: ['Oferta verão'],
        publisher_platforms: ['FACEBOOK'],
        ad_delivery_start_time: '2026-06-01T00:00:00+0000',
        ad_delivery_stop_time: null,
        ad_snapshot_url: 'https://www.facebook.com/ads/library/?id=11122233344',
        eu_total_reach: 12_000,
      },
      {
        id: '99988877766',
        page_id: 'page_other',
        ad_creative_bodies: ['Ignorado'],
      },
    ])

    const de = await searchAndImportAdsLibrary({
      client,
      repository,
      brandId,
      competitorName: 'Rival DE',
      pageIds: ['page_comp_de'],
      countries: ['DE'],
      accessToken: TOKEN,
      now: NOW,
      idFactory: (i) => `cad_de_${i}`,
    })
    assert.equal(de.imported, 1)
    assert.equal(de.ads[0]?.source, 'ads_archive_api')
    assert.equal(de.ads[0]?.coverage, 'eu_commercial')
    assert.equal(de.ads[0]?.adArchiveId, '11122233344')
    assert.equal(de.ads[0]?.euTotalReach, 12_000)

    const br = await searchAndImportAdsLibrary({
      client,
      repository,
      brandId,
      competitorName: 'Rival BR',
      pageIds: ['page_comp_de'],
      countries: ['BR'],
      accessToken: TOKEN,
      now: NOW,
      idFactory: (i) => `cad_br_${i}`,
    })
    assert.equal(br.imported, 1)
    assert.equal(br.ads[0]?.source, 'ads_archive_api')
    assert.equal(br.ads[0]?.coverage, 'assisted_recommended')
    assert.notEqual(br.ads[0]?.coverage, 'eu_commercial')

    const listed = await repository.listByBrandId(brandId)
    assert.equal(listed.length, 2)
    assert.ok(listed.every((ad) => ad.source === 'ads_archive_api'))
  })

  it('POST search importa via FakeAdsLibraryClient (Hono mínimo, sem app.ts)', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    const { brandId } = await seedBrand(database)
    const competitorAdsRepository = new CompetitorAdsRepository(database)
    const adsLibraryClient = new FakeAdsLibraryClient([
      {
        id: '55566677788',
        page_id: 'page_fr',
        ad_creative_bodies: ['Promo FR'],
        publisher_platforms: ['INSTAGRAM'],
        ad_delivery_stop_time: null,
      },
    ])
    const app = minimalApp({ adsLibraryClient, competitorAdsRepository })

    const response = await app.request(
      `/api/brands/${brandId}/meta/competitor-ads/ads-library/search`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          pageIds: ['page_fr'],
          countries: ['FR'],
          competitorName: 'Concorrente FR',
        }),
      },
    )
    assert.equal(response.status, 200)
    const body = await response.json() as { ads: CompetitorAdSnapshot[]; imported: number }
    assert.equal(body.imported, 1)
    assert.equal(body.ads[0]?.source, 'ads_archive_api')
    assert.equal(body.ads[0]?.coverage, 'eu_commercial')
    assert.equal(body.ads[0]?.competitorName, 'Concorrente FR')
    assert.equal(JSON.stringify(body).includes(TOKEN), false)

    const saved = await competitorAdsRepository.listByBrandId(brandId)
    assert.equal(saved.length, 1)
    assert.equal(saved[0]?.source, 'ads_archive_api')
  })

  it('POST search retorna 503 sem adsLibraryClient', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    const { brandId } = await seedBrand(database)
    const competitorAdsRepository = new CompetitorAdsRepository(database)
    const app = minimalApp({ competitorAdsRepository })

    const response = await app.request(
      `/api/brands/${brandId}/meta/competitor-ads/ads-library/search`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          pageIds: ['page_x'],
          countries: ['DE'],
          competitorName: 'X',
        }),
      },
    )
    assert.equal(response.status, 503)
    const body = await response.json() as { error: { code: string } }
    assert.equal(body.error.code, 'ADS_LIBRARY_CLIENT_NOT_CONFIGURED')
  })

  it('ownership: marca alheia → 404', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    await seedBrand(database)
    const competitorAdsRepository = new CompetitorAdsRepository(database)
    const adsLibraryClient = new FakeAdsLibraryClient([])
    const app = minimalApp({ adsLibraryClient, competitorAdsRepository })

    const response = await app.request(
      '/api/brands/brand_other/meta/competitor-ads/ads-library/search',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          pageIds: ['page_x'],
          countries: ['DE'],
          competitorName: 'X',
        }),
      },
    )
    assert.equal(response.status, 404)
  })
})
