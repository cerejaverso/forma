import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { EditorialSlot } from '@forma/contracts'
import { createApp } from '../../src/app.js'
import { AuthService } from '../../src/auth.js'
import { BrandProfileRepository } from '../../src/brand-profile/brand-profile-repository.js'
import { createBrandProfile } from '../../src/brand-profile/brand-profile-service.js'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { DomainRepository, type BrandWrite } from '../../src/domain-repository.js'
import { computeContentMixSnapshot } from '../../src/marketing-skills/content-mix.js'
import { previewSkillOutput } from '../../src/marketing-skills/preview.js'
import { listSkillMetas } from '../../src/marketing-skills/registry.js'
import { createMarketingSkillRunner } from '../../src/marketing-skills/runner.js'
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
  visualStyle: 'Editorial clean',
  guardrails: '',
  preferredTerms: [],
  forbiddenTerms: ['revolucionário'],
  country: 'BR',
  language: 'pt-BR',
  timezone: 'America/Sao_Paulo',
  channels: ['Instagram'],
  defaultCta: '',
  palette: ['#112233'],
})

function cookieFrom(response: Response) {
  const header = response.headers.get('set-cookie')
  assert.ok(header, 'expected a Set-Cookie header')
  return header.split(';')[0] ?? ''
}

async function fixture() {
  const database = createDatabase({ url: ':memory:' })
  await migrateDatabase(database)
  const authService = new AuthService({ database, secret, bcryptCost: 4 })
  const repository = new DomainRepository(database)
  const brandProfiles = new BrandProfileRepository(database)

  const app = createApp({
    database,
    authService,
    brandProfileRepository: brandProfiles,
    repository,
    generationRateLimit: false,
    allowedOrigins: ['http://localhost:5173'],
  })

  const register = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Owner',
      email: `skills-${Date.now()}@example.com`,
      password: 'segredo-forte-123',
    }),
  })
  assert.equal(register.status, 201)
  const cookie = cookieFrom(register)

  const me = await app.request('/api/auth/me', { headers: { cookie } })
  assert.equal(me.status, 200)
  const meBody = await me.json() as { user: { id: string } }

  const brand = await repository.createBrand(meBody.user.id, brandWrite('Marca Skills'))
  const profile = createBrandProfile(minimalDraft({ brandId: brand.id }), {
    id: 'bp_skills',
    now: NOW,
    validate: true,
  })
  await brandProfiles.save(meBody.user.id, profile)

  return { app, brand, cookie }
}

function authed(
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

describe('marketing skills registry + preview', () => {
  it('lists all planned skill ids', () => {
    const ids = listSkillMetas().map((s) => s.id).sort()
    assert.deepEqual(ids, [
      'brand_consistency_check',
      'carousel_narrative',
      'craft_image_brief',
      'creative_test_matrix',
      'draft_content_piece',
      'ig_content_plan',
      'interpret_owned_insights',
      'persona_walkthrough',
      'reel_script',
      'social_campaign_brief',
      'trend_timed_angles',
    ].sort())
  })

  it('preview engine returns schema-valid outputs for core skills', async () => {
    const runner = createMarketingSkillRunner()
    for (const skillId of [
      'brand_consistency_check',
      'draft_content_piece',
      'craft_image_brief',
      'ig_content_plan',
    ] as const) {
      const input = skillId === 'brand_consistency_check'
        ? { texts: ['Olá, somos a marca.'] }
        : skillId === 'draft_content_piece'
          ? { argument: 'Mostre o bastidor da produção', format: 'feed_static' }
          : skillId === 'craft_image_brief'
            ? { direction: 'Produto sobre mesa de madeira' }
            : { days: 14, postsPerWeek: 5 }
      const result = await runner.run({
        skillId,
        rawInput: input,
        context: {
          brandId: 'b1',
          brandName: 'Teste',
          brandProfile: null,
        },
      })
      assert.equal(result.proposal, true)
      assert.equal(result.engine, 'preview')
      assert.equal(result.skillId, skillId)
    }
  })

  it('computes content mix gaps', () => {
    const slots: EditorialSlot[] = [
      {
        id: '1',
        brandId: 'b1',
        date: new Date().toISOString().slice(0, 10),
        format: 'feed_static',
        mixPillar: 'brand',
        title: 'A',
        status: 'planned',
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: '2',
        brandId: 'b1',
        date: new Date().toISOString().slice(0, 10),
        format: 'reel',
        mixPillar: 'brand',
        title: 'B',
        status: 'planned',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ]
    const mix = computeContentMixSnapshot({ brandId: 'b1', slots, windowDays: 30 })
    assert.equal(mix.actual.total, 2)
    assert.ok(mix.gaps.some((g) => g.mixPillar === 'edu' || g.mixPillar === 'community'))
  })
})

describe('marketing skills API', () => {
  it('lists skills and runs preview skill', async () => {
    const { app, brand, cookie } = await fixture()

    const list = await authed(app, cookie, `/api/brands/${brand.id}/marketing-skills`)
    assert.equal(list.status, 200)
    const listed = await list.json() as { skills: Array<{ id: string }> }
    assert.ok(listed.skills.length >= 11)

    const run = await authed(app, cookie, `/api/brands/${brand.id}/marketing-skills/run`, {
      method: 'POST',
      body: {
        skillId: 'ig_content_plan',
        input: { days: 7, postsPerWeek: 3 },
      },
    })
    assert.equal(run.status, 200)
    const body = await run.json() as {
      skillId: string
      proposal: boolean
      output: { slots: unknown[] }
    }
    assert.equal(body.skillId, 'ig_content_plan')
    assert.equal(body.proposal, true)
    assert.ok(body.output.slots.length >= 1)
  })

  it('applies ig content plan to editorial calendar', async () => {
    const { app, brand, cookie } = await fixture()
    const plan = previewSkillOutput('ig_content_plan', { days: 7, postsPerWeek: 3 }) as {
      slots: unknown[]
    }

    const apply = await authed(
      app,
      cookie,
      `/api/brands/${brand.id}/marketing-skills/apply/ig-content-plan`,
      { method: 'POST', body: { plan } },
    )
    assert.equal(apply.status, 200)
    const applied = await apply.json() as { slots: unknown[] }
    assert.equal(applied.slots.length, plan.slots.length)

    const cal = await authed(app, cookie, `/api/brands/${brand.id}/editorial-calendar`)
    assert.equal(cal.status, 200)
    const calendar = await cal.json() as { slots: unknown[] }
    assert.equal(calendar.slots.length, plan.slots.length)
  })

  it('persists hooks, aesthetic guide, creative tests, reel scripts', async () => {
    const { app, brand, cookie } = await fixture()

    const hookRes = await authed(app, cookie, `/api/brands/${brand.id}/hooks`, {
      method: 'PUT',
      body: { hook: 'Pare de improvisar posts', source: 'manual', status: 'usable' },
    })
    assert.equal(hookRes.status, 200)

    const guideRes = await authed(app, cookie, `/api/brands/${brand.id}/aesthetic-guide`, {
      method: 'PUT',
      body: {
        photographyStyle: 'Luz natural, cores quentes',
        moodKeywords: ['acolhedor', 'claro'],
      },
    })
    assert.equal(guideRes.status, 200)

    const matrix = previewSkillOutput('creative_test_matrix', {}) as {
      cells: Array<{
        hook: string
        format: string
        cta: string
        hypothesis: string
        priority: string
      }>
    }
    const testsRes = await authed(
      app,
      cookie,
      `/api/brands/${brand.id}/marketing-skills/apply/creative-test-matrix`,
      { method: 'POST', body: { cells: matrix.cells.slice(0, 3) } },
    )
    assert.equal(testsRes.status, 200)

    const reelOut = previewSkillOutput('reel_script', { angle: 'Bastidor em 20s' })
    const reelRes = await authed(
      app,
      cookie,
      `/api/brands/${brand.id}/marketing-skills/apply/reel-script`,
      { method: 'POST', body: { output: reelOut } },
    )
    assert.equal(reelRes.status, 200)

    const mixRes = await authed(app, cookie, `/api/brands/${brand.id}/content-mix`)
    assert.equal(mixRes.status, 200)

    const gridRes = await authed(app, cookie, `/api/brands/${brand.id}/grid-preview`)
    assert.equal(gridRes.status, 200)
  })

  it('rejects unauthenticated access', async () => {
    const { app, brand } = await fixture()
    const res = await app.request(`/api/brands/${brand.id}/marketing-skills`)
    assert.ok(res.status === 401 || res.status === 403)
  })
})
