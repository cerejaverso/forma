import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BrandProfile } from '@forma/contracts'
import { AuthService } from '../src/auth.js'
import { createApp } from '../src/app.js'
import { createDatabase, migrateDatabase } from '../src/database.js'
import { DomainRepository } from '../src/domain-repository.js'
import { minimalDraft } from './domain/fixtures.js'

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

async function createBrandAndCampaign(
  app: ReturnType<typeof createApp>,
  cookie: string,
) {
  const brandResponse = await authedRequest(app, cookie, '/api/brands', {
    method: 'POST',
    body: {
      name: 'Ateliê Lifecycle',
      channels: ['Instagram'],
      palette: ['#C45C26'],
    },
  })
  assert.equal(brandResponse.status, 201)
  const brandId = (await brandResponse.json() as { brand: { id: string } }).brand.id

  const campaignResponse = await authedRequest(app, cookie, '/api/campaigns', {
    method: 'POST',
    body: {
      brandId,
      title: 'Campanha ciclo Forma',
      objective: 'Medir performance',
      theme: 'Processo artesanal',
      channels: ['Instagram'],
      startDate: '2026-09-01',
      endDate: '2026-09-14',
      postsPerWeek: 2,
    },
  })
  assert.equal(campaignResponse.status, 201)
  const campaign = (await campaignResponse.json() as {
    campaign: { id: string; lifecycle: string }
  }).campaign
  return { brandId, campaignId: campaign.id, lifecycle: campaign.lifecycle }
}

describe('campaign lifecycle API', () => {
  it('cria campanha em draft e avança draft→exported→published→measured', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'lifecycle-happy@example.com')
      const { campaignId, lifecycle } = await createBrandAndCampaign(app, cookie)
      assert.equal(lifecycle, 'draft')

      const steps = ['exported', 'published', 'measured'] as const
      let from = 'draft'
      for (const to of steps) {
        const response = await authedRequest(app, cookie, `/api/campaigns/${campaignId}/lifecycle`, {
          method: 'PATCH',
          body: { to },
        })
        const body = await response.json() as {
          campaignId: string
          from: string
          to: string
          lifecycle: string
          error?: { code: string; message: string }
        }
        assert.equal(response.status, 200, body.error?.message ?? JSON.stringify(body))
        assert.equal(body.campaignId, campaignId)
        assert.equal(body.from, from)
        assert.equal(body.to, to)
        assert.equal(body.lifecycle, to)
        from = to
      }

      const got = await authedRequest(app, cookie, `/api/campaigns/${campaignId}`)
      assert.equal(got.status, 200)
      const gotBody = await got.json() as { campaign: { lifecycle: string } }
      assert.equal(gotBody.campaign.lifecycle, 'measured')
    } finally {
      database.close()
    }
  })

  it('rejeita skip e noop com 422', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'lifecycle-reject@example.com')
      const { campaignId } = await createBrandAndCampaign(app, cookie)

      const skip = await authedRequest(app, cookie, `/api/campaigns/${campaignId}/lifecycle`, {
        method: 'PATCH',
        body: { to: 'published' },
      })
      assert.equal(skip.status, 422)
      const skipBody = await skip.json() as { error: { code: string } }
      assert.equal(skipBody.error.code, 'campaign_lifecycle_skip')

      await authedRequest(app, cookie, `/api/campaigns/${campaignId}/lifecycle`, {
        method: 'PATCH',
        body: { to: 'exported' },
      })

      const noop = await authedRequest(app, cookie, `/api/campaigns/${campaignId}/lifecycle`, {
        method: 'PATCH',
        body: { to: 'exported' },
      })
      assert.equal(noop.status, 422)
      const noopBody = await noop.json() as { error: { code: string } }
      assert.equal(noopBody.error.code, 'campaign_lifecycle_noop')
    } finally {
      database.close()
    }
  })

  it('POST measured-profile-update propõe evidência sem persistir perfil', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'lifecycle-measured@example.com')
      const { brandId, campaignId } = await createBrandAndCampaign(app, cookie)

      const early = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${campaignId}/lifecycle/measured-profile-update`,
        {
          method: 'POST',
          body: { source: 'manual', observations: ['ainda em draft'] },
        },
      )
      assert.equal(early.status, 422)
      const earlyBody = await early.json() as { error: { code: string } }
      assert.equal(earlyBody.error.code, 'campaign_lifecycle_not_measured')

      for (const to of ['exported', 'published', 'measured'] as const) {
        const step = await authedRequest(app, cookie, `/api/campaigns/${campaignId}/lifecycle`, {
          method: 'PATCH',
          body: { to },
        })
        assert.equal(step.status, 200)
      }

      const noProfile = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${campaignId}/lifecycle/measured-profile-update`,
        {
          method: 'POST',
          body: { source: 'manual', metrics: { impressions: 10 } },
        },
      )
      assert.equal(noProfile.status, 404)

      const { brandId: _b, ...draft } = minimalDraft({ brandId })
      const putProfile = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`, {
        method: 'PUT',
        body: draft,
      })
      assert.equal(putProfile.status, 201)
      const created = await putProfile.json() as { profile: BrandProfile }
      const beforeEvidenceCount = created.profile.evidenceSamples.length

      const proposed = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${campaignId}/lifecycle/measured-profile-update`,
        {
          method: 'POST',
          body: {
            source: 'manual',
            metrics: { impressions: 1200, clicks: 40 },
            observations: ['Carrossel performou'],
          },
        },
      )
      const body = await proposed.json() as {
        persisted: boolean
        proposal: {
          proposedStatus: string
          nextVersion: number
          evidenceDiff: { addedIds: string[] }
        }
        error?: { message: string }
      }
      assert.equal(proposed.status, 200, body.error?.message ?? JSON.stringify(body))
      assert.equal(body.persisted, false)
      assert.equal(body.proposal.proposedStatus, 'provisional')
      assert.equal(body.proposal.nextVersion, created.profile.version + 1)
      assert.equal(body.proposal.evidenceDiff.addedIds.length, 1)

      const still = await authedRequest(app, cookie, `/api/brands/${brandId}/profile`)
      assert.equal(still.status, 200)
      const stillBody = await still.json() as { profile: BrandProfile }
      assert.equal(stillBody.profile.version, created.profile.version)
      assert.equal(stillBody.profile.evidenceSamples.length, beforeEvidenceCount)

      const persisted = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${campaignId}/lifecycle/measured-profile-update`,
        {
          method: 'POST',
          body: {
            source: 'manual',
            metrics: { impressions: 1200, clicks: 40 },
            observations: ['Carrossel performou'],
            persist: true,
          },
        },
      )
      const persistedBody = await persisted.json() as {
        persisted: boolean
        profile?: BrandProfile
        proposal: { nextVersion: number }
        error?: { message: string }
      }
      assert.equal(persisted.status, 200, persistedBody.error?.message ?? JSON.stringify(persistedBody))
      assert.equal(persistedBody.persisted, true)
      assert.ok(persistedBody.profile)
      assert.equal(persistedBody.profile.status, 'provisional')
      assert.equal(persistedBody.profile.version, created.profile.version + 1)
      assert.ok(persistedBody.profile.evidenceSamples.length > beforeEvidenceCount)
    } finally {
      database.close()
    }
  })

  it('404 para campanha inexistente', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'lifecycle-404@example.com')
      const response = await authedRequest(
        app,
        cookie,
        '/api/campaigns/does-not-exist/lifecycle',
        { method: 'PATCH', body: { to: 'exported' } },
      )
      assert.equal(response.status, 404)
    } finally {
      database.close()
    }
  })
})
