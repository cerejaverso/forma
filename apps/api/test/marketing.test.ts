import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { describe, it } from 'node:test'
import { serve } from '@hono/node-server'
import {
  IMAGE_MODEL,
  type BrandResearchReport,
  type BrandResearchStreamEvent,
} from '@forma/contracts'
import sharp from 'sharp'
import { WebSocket, WebSocketServer } from 'ws'
import { signSessionJwt } from '../src/auth.js'
import { AuthService, SESSION_COOKIE } from '../src/auth.js'
import { createApp } from '../src/app.js'
import type { BrandResearchService } from '../src/brand-research-service.js'
import { createPreviewCampaignService } from '../src/campaign-service.js'
import { createDatabase, migrateDatabase } from '../src/database.js'
import type { ImageGenerationService } from '../src/image-service.js'

const secret = 'test-secret-that-is-long-enough-for-hs256-signing-1234567890'
const tinyPng = `data:image/png;base64,${Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]).toString('base64')}`
const validGeneratedPng = sharp({
  create: {
    width: 64,
    height: 64,
    channels: 4,
    background: { r: 86, g: 74, b: 105, alpha: 1 },
  },
}).png().toBuffer()

async function fixture(
  imageService?: ImageGenerationService,
  generationRateLimit?: false | { maxRequests: number; windowMs: number },
  brandResearchService?: BrandResearchService,
) {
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
    imageService,
    campaignService: createPreviewCampaignService(),
    brandResearchService,
    allowedOrigins: ['http://localhost:5173'],
    generationRateLimit,
  })
  return { app, authService, database }
}

function researchSection(summary: string, url = 'https://example.com/') {
  return {
    summary,
    insights: [{
      statement: summary,
      evidence: 'fact' as const,
      sourceUrls: [url],
    }],
  }
}

function researchReport(): BrandResearchReport {
  const sourceUrl = 'https://example.com/'
  return {
    schemaVersion: 3,
    executiveSummary: 'Marca com proposta clara e presença digital verificável.',
    positioning: researchSection('Posicionamento confirmado.', sourceUrl),
    offers: researchSection('Oferta principal identificada.', sourceUrl),
    voiceAndContent: researchSection('Tom editorial consistente.', sourceUrl),
    visualIdentity: researchSection('Sistema visual reconhecível.', sourceUrl),
    audienceSegments: [{
      id: 'publico_principal',
      name: 'Público principal',
      summary: 'Audiência descrita no site.',
      pains: ['Falta de clareza na oferta.'],
      objections: ['Receio de resultado genérico.'],
      buyingTriggers: ['Prova pública verificável.'],
      sourceUrls: [sourceUrl],
    }],
    competitorAnalysis: {
      summary: 'Categoria com poucas evidências públicas independentes.',
      competitors: [],
      whitespace: ['Aprofundar prova social.'],
    },
    channelAnalysis: [],
    priorities: [{
      id: 'validar_canais',
      title: 'Validar canais de conversão',
      rationale: 'Foco o investimento onde há evidência.',
      horizon: 'now',
      nextStep: 'Mapear canais com melhor resposta.',
      channels: ['Instagram'],
    }],
    watchouts: ['Pouca evidência pública independente.'],
    openQuestions: ['Quais canais geram mais conversão?'],
    sources: [{ title: 'Example', url: sourceUrl, type: 'official-site' }],
  }
}

async function withWebsocketServer(
  app: Awaited<ReturnType<typeof fixture>>['app'],
  run: (baseUrl: string) => Promise<void>,
) {
  const wss = new WebSocketServer({ noServer: true })
  const server = serve({
    fetch: app.fetch,
    hostname: '127.0.0.1',
    port: 0,
    websocket: { server: wss },
  })
  await new Promise<void>((resolve) => {
    server.once('listening', () => resolve())
  })
  const address = server.address() as AddressInfo
  const baseUrl = `http://127.0.0.1:${address.port}`
  try {
    await run(baseUrl)
  } finally {
    await new Promise<void>((resolve, reject) => {
      wss.close((error) => (error ? reject(error) : resolve()))
    }).catch(() => undefined)
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  }
}

function collectResearchWebsocket(
  url: string,
  cookie: string,
) {
  return new Promise<BrandResearchStreamEvent[]>((resolve, reject) => {
    const events: BrandResearchStreamEvent[] = []
    const ws = new WebSocket(url, { headers: { cookie } })
    const timer = setTimeout(() => {
      ws.close()
      reject(new Error('timeout waiting for research websocket'))
    }, 10_000)

    ws.on('message', (data) => {
      events.push(JSON.parse(String(data)) as BrandResearchStreamEvent)
    })
    ws.on('close', () => {
      clearTimeout(timer)
      resolve(events)
    })
    ws.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
  })
}

function cookieFrom(response: Response) {
  const header = response.headers.get('set-cookie')
  assert.ok(header, 'expected a Set-Cookie header')
  return header.split(';')[0] ?? ''
}

async function register(
  app: Awaited<ReturnType<typeof fixture>>['app'],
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
  app: Awaited<ReturnType<typeof fixture>>['app'],
  cookie: string,
  path: string,
  options: { method?: string; body?: unknown; csrf?: boolean } = {},
) {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { cookie }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.csrf ?? ['POST', 'PATCH', 'DELETE'].includes(method)) {
    headers['x-forma-csrf'] = '1'
  }
  return app.request(path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
}

async function createReadyCampaign(
  app: Awaited<ReturnType<typeof fixture>>['app'],
  cookie: string,
  options: {
    brandName?: string
    channels?: string[]
    startDate?: string
    endDate?: string
    postsPerWeek?: number
  } = {},
) {
  const channels = options.channels ?? ['Instagram']
  const brandResponse = await authedRequest(app, cookie, '/api/brands', {
    method: 'POST',
    body: {
      name: options.brandName ?? 'Marca para criativos',
      channels,
      palette: ['#FF00AA', '#231942'],
      visualStyle: 'Editorial com produto em destaque',
    },
  })
  assert.equal(brandResponse.status, 201)
  const brandId = (await brandResponse.json() as { brand: { id: string } }).brand.id
  const campaignResponse = await authedRequest(app, cookie, '/api/campaigns', {
    method: 'POST',
    body: {
      brandId,
      title: 'Campanha de placements',
      objective: 'Gerar interesse qualificado',
      theme: 'Criatividade que converte',
      channels,
      startDate: options.startDate ?? '2026-09-01',
      endDate: options.endDate ?? '2026-09-07',
      postsPerWeek: options.postsPerWeek ?? 1,
    },
  })
  assert.equal(campaignResponse.status, 201)
  const campaignId = (await campaignResponse.json() as { campaign: { id: string } }).campaign.id
  const planResponse = await authedRequest(app, cookie, `/api/campaigns/${campaignId}/generate`, {
    method: 'POST',
  })
  assert.equal(planResponse.status, 200)
  const posts = (await planResponse.json() as {
    campaign: { posts: Array<{ id: string }> }
  }).campaign.posts
  return { brandId, campaignId, posts }
}

describe('autenticação persistente', () => {
  it('registra, consulta a sessão e revoga no logout', async () => {
    const { app, database } = await fixture()
    try {
      const { response, cookie } = await register(app, 'Founder@Example.com')
      const setCookie = response.headers.get('set-cookie') ?? ''
      assert.match(setCookie, /HttpOnly/i)
      assert.match(setCookie, /SameSite=Lax/i)
      assert.match(setCookie, /Path=\//i)

      const me = await authedRequest(app, cookie, '/api/auth/me')
      assert.equal(me.status, 200)
      const meBody = await me.json() as { user: { email: string; role: string } }
      assert.equal(meBody.user.email, 'founder@example.com')
      assert.equal(meBody.user.role, 'user')

      const missingCsrf = await authedRequest(app, cookie, '/api/auth/logout', {
        method: 'POST',
        csrf: false,
      })
      assert.equal(missingCsrf.status, 403)

      const logout = await authedRequest(app, cookie, '/api/auth/logout', { method: 'POST' })
      assert.equal(logout.status, 200)
      const afterLogout = await authedRequest(app, cookie, '/api/auth/me')
      assert.equal(afterLogout.status, 401)
    } finally {
      database.close()
    }
  })

  it('bloqueia admin para usuários comuns e libera após promote', async () => {
    const { app, authService, database } = await fixture()
    try {
      const regular = await register(app, 'member@example.com', 'Membro')
      const forbidden = await authedRequest(app, regular.cookie, '/api/admin/overview')
      assert.equal(forbidden.status, 403)

      await authService.promoteByEmail('member@example.com')
      const me = await authedRequest(app, regular.cookie, '/api/auth/me')
      const meBody = await me.json() as { user: { role: string } }
      assert.equal(meBody.user.role, 'admin')

      const overview = await authedRequest(app, regular.cookie, '/api/admin/overview')
      assert.equal(overview.status, 200)
      const overviewBody = await overview.json() as {
        overview: { users: number; admins: number }
      }
      assert.equal(overviewBody.overview.users, 1)
      assert.equal(overviewBody.overview.admins, 1)

      const second = await register(app, 'second@example.com', 'Segundo')
      const promote = await authedRequest(app, regular.cookie, `/api/admin/users/${
        (await second.response.json() as { user: { id: string } }).user.id
      }`, {
        method: 'PATCH',
        body: { role: 'admin' },
      })
      assert.equal(promote.status, 200)

      const users = await authedRequest(app, regular.cookie, '/api/admin/users')
      assert.equal(users.status, 200)
      const usersBody = await users.json() as { users: Array<{ email: string; role: string }> }
      assert.equal(usersBody.users.length, 2)
      assert.ok(usersBody.users.every((entry) => entry.role === 'admin'))
    } finally {
      database.close()
    }
  })

  it('rejeita JWT adulterado e expirado', async () => {
    const { app, authService, database } = await fixture()
    try {
      const session = await authService.register({
        name: 'JWT Teste',
        email: 'jwt@example.com',
        password: 'segredo-forte-123',
      })
      const index = session.token.length - 5
      const replacement = session.token[index] === 'a' ? 'b' : 'a'
      const tampered = `${session.token.slice(0, index)}${replacement}${session.token.slice(index + 1)}`
      const tamperedResponse = await app.request('/api/auth/me', {
        headers: { cookie: `${SESSION_COOKIE}=${tampered}` },
      })
      assert.equal(tamperedResponse.status, 401)

      const now = Math.floor(Date.now() / 1000)
      const expired = signSessionJwt({
        sub: session.user.id,
        sid: session.sessionId,
        iat: now - 120,
        exp: now - 60,
      }, secret)
      const expiredResponse = await app.request('/api/auth/me', {
        headers: { cookie: `${SESSION_COOKIE}=${expired}` },
      })
      assert.equal(expiredResponse.status, 401)
    } finally {
      database.close()
    }
  })
})

describe('marcas, ativos e ownership', () => {
  it('persiste ativo válido e isola dados entre usuários', async () => {
    const { app, database } = await fixture()
    try {
      const owner = await register(app, 'owner@example.com', 'Owner')
      const brandResponse = await authedRequest(app, owner.cookie, '/api/brands', {
        method: 'POST',
        body: {
          name: 'Cereja Lab',
          website: '',
          channels: [],
          palette: [],
          differentiators: 'Estratégia prática para times enxutos',
        },
      })
      assert.equal(brandResponse.status, 201)
      const brandBody = await brandResponse.json() as { brand: { id: string } }

      const assetResponse = await authedRequest(
        app,
        owner.cookie,
        `/api/brands/${brandBody.brand.id}/assets`,
        {
          method: 'POST',
          body: {
            name: 'Logo principal',
            kind: 'logo',
            dataUrl: tinyPng,
            notes: 'Usar sobre fundos claros',
          },
        },
      )
      assert.equal(assetResponse.status, 201)
      const assetBody = await assetResponse.json() as {
        asset: { id: string; url: string; notes: string }
      }
      assert.equal(assetBody.asset.notes, 'Usar sobre fundos claros')
      assert.equal(assetBody.asset.url, `/api/assets/${assetBody.asset.id}/content`)

      const content = await authedRequest(
        app,
        owner.cookie,
        `/api/assets/${assetBody.asset.id}/content`,
      )
      assert.equal(content.status, 200)
      assert.equal(content.headers.get('content-type'), 'image/png')
      assert.deepEqual(Buffer.from(await content.arrayBuffer()), Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]))

      const stranger = await register(app, 'stranger@example.com', 'Stranger')
      const foreignBrand = await authedRequest(
        app,
        stranger.cookie,
        `/api/brands/${brandBody.brand.id}`,
      )
      assert.equal(foreignBrand.status, 404)
      const foreignAsset = await authedRequest(
        app,
        stranger.cookie,
        `/api/assets/${assetBody.asset.id}/content`,
      )
      assert.equal(foreignAsset.status, 404)
    } finally {
      database.close()
    }
  })
})

describe('pesquisa auditável de marca', () => {
  it('persiste links sociais e conclui a pesquisa em background por polling', async () => {
    const report = researchReport()
    const calls: string[] = []
    const brandResearchService: BrandResearchService = {
      async start(context) {
        calls.push(`start:${context.brand.name}`)
        assert.deepEqual(context.brand.socialLinks, [
          'https://instagram.com/forma',
          'https://linkedin.com/company/forma',
        ])
        return { status: 'running', providerResponseId: 'resp_brand_1' }
      },
      async poll(providerResponseId) {
        calls.push(`poll:${providerResponseId}`)
        return { status: 'ready', providerResponseId, report }
      },
    }
    const { app, database } = await fixture(undefined, false, brandResearchService)
    try {
      const { cookie } = await register(app, 'research@example.com', 'Research Owner')
      const createResponse = await authedRequest(app, cookie, '/api/brands', {
        method: 'POST',
        body: {
          name: 'Forma Research',
          website: 'https://example.com/',
          description: 'Uma marca para testar pesquisa auditável.',
          socialLinks: [
            'https://instagram.com/forma',
            'https://linkedin.com/company/forma',
          ],
        },
      })
      assert.equal(createResponse.status, 201)
      const created = await createResponse.json() as {
        brand: {
          id: string
          socialLinks: string[]
          research: { status: string; report: unknown; startedAt: string | null }
        }
      }
      assert.deepEqual(created.brand.socialLinks, [
        'https://instagram.com/forma',
        'https://linkedin.com/company/forma',
      ])
      assert.equal(created.brand.research.status, 'idle')
      assert.equal(created.brand.research.report, null)

      const startResponse = await authedRequest(
        app,
        cookie,
        `/api/brands/${created.brand.id}/research`,
        { method: 'POST' },
      )
      assert.equal(startResponse.status, 202)
      const started = await startResponse.json() as {
        research: { status: string; startedAt: string | null }
      }
      assert.equal(started.research.status, 'running')
      assert.ok(started.research.startedAt)

      const pollResponse = await authedRequest(
        app,
        cookie,
        `/api/brands/${created.brand.id}/research`,
      )
      assert.equal(pollResponse.status, 200)
      const completed = await pollResponse.json() as {
        research: { status: string; report: BrandResearchReport; generatedAt: string | null }
      }
      assert.equal(completed.research.status, 'ready')
      assert.deepEqual(completed.research.report, report)
      assert.ok(completed.research.generatedAt)

      const brandResponse = await authedRequest(app, cookie, `/api/brands/${created.brand.id}`)
      const brand = await brandResponse.json() as {
        brand: { research: { status: string; report: BrandResearchReport } }
      }
      assert.equal(brand.brand.research.status, 'ready')
      assert.deepEqual(brand.brand.research.report, report)
      assert.deepEqual(calls, ['start:Forma Research', 'poll:resp_brand_1'])
    } finally {
      database.close()
    }
  })

  it('isola a pesquisa por usuário e compartilha o rate limit de geração', async () => {
    let calls = 0
    const report = researchReport()
    const brandResearchService: BrandResearchService = {
      async start() {
        calls += 1
        return {
          status: 'ready',
          providerResponseId: `resp_ready_${calls}`,
          report,
        }
      },
      async poll(providerResponseId) {
        return { status: 'ready', providerResponseId, report }
      },
    }
    const { app, database } = await fixture(undefined, {
      maxRequests: 1,
      windowMs: 60_000,
    }, brandResearchService)
    try {
      const owner = await register(app, 'research-owner@example.com', 'Research Owner')
      const stranger = await register(app, 'research-stranger@example.com', 'Research Stranger')
      const createResponse = await authedRequest(app, owner.cookie, '/api/brands', {
        method: 'POST',
        body: { name: 'Marca protegida' },
      })
      const brandId = (await createResponse.json() as { brand: { id: string } }).brand.id

      const foreignGet = await authedRequest(
        app,
        stranger.cookie,
        `/api/brands/${brandId}/research`,
      )
      const foreignStart = await authedRequest(
        app,
        stranger.cookie,
        `/api/brands/${brandId}/research`,
        { method: 'POST' },
      )
      assert.equal(foreignGet.status, 404)
      assert.equal(foreignStart.status, 404)
      assert.equal(calls, 0)

      const first = await authedRequest(
        app,
        owner.cookie,
        `/api/brands/${brandId}/research`,
        { method: 'POST' },
      )
      const second = await authedRequest(
        app,
        owner.cookie,
        `/api/brands/${brandId}/research`,
        { method: 'POST' },
      )
      assert.equal(first.status, 200)
      assert.equal(second.status, 429)
      assert.equal(calls, 1)
    } finally {
      database.close()
    }
  })

  it('bloqueia duas inicializações simultâneas para a mesma marca', async () => {
    let releaseStart!: () => void
    let signalStarted!: () => void
    const waitForRelease = new Promise<void>((resolve) => {
      releaseStart = resolve
    })
    const didStart = new Promise<void>((resolve) => {
      signalStarted = resolve
    })
    let starts = 0
    const brandResearchService: BrandResearchService = {
      async start() {
        starts += 1
        signalStarted()
        await waitForRelease
        return { status: 'running', providerResponseId: 'resp_locked' }
      },
      async poll(providerResponseId) {
        return { status: 'running', providerResponseId }
      },
    }
    const { app, authService, database } = await fixture(undefined, false, brandResearchService)
    const secondApp = createApp({
      database,
      authService,
      brandResearchService,
      campaignService: createPreviewCampaignService(),
      generationRateLimit: false,
    })
    try {
      const { cookie } = await register(app, 'research-lock@example.com', 'Research Lock')
      const createResponse = await authedRequest(app, cookie, '/api/brands', {
        method: 'POST',
        body: { name: 'Marca com lock' },
      })
      const brandId = (await createResponse.json() as { brand: { id: string } }).brand.id

      const firstPromise = authedRequest(
        app,
        cookie,
        `/api/brands/${brandId}/research`,
        { method: 'POST' },
      )
      await didStart
      const concurrentPoll = await authedRequest(
        secondApp,
        cookie,
        `/api/brands/${brandId}/research`,
      )
      assert.equal(concurrentPoll.status, 200)
      assert.equal(
        (await concurrentPoll.json() as { research: { status: string } }).research.status,
        'running',
      )
      const second = await authedRequest(
        app,
        cookie,
        `/api/brands/${brandId}/research`,
        { method: 'POST' },
      )
      assert.equal(second.status, 409)
      releaseStart()
      const first = await firstPromise
      assert.equal(first.status, 202)
      assert.equal(starts, 1)
    } finally {
      releaseStart()
      database.close()
    }
  })

  it('persiste via WebSocket e exige revisão otimista antes da aprovação', async () => {
    const report = researchReport()
    const brandResearchService: BrandResearchService = {
      async start() {
        return { status: 'ready', providerResponseId: 'resp_stream_fallback', report }
      },
      async poll(providerResponseId) {
        return { status: 'ready', providerResponseId, report }
      },
      async stream(_context, emit) {
        await emit({
          type: 'stage.changed',
          data: {
            stage: 'official-presence',
            label: 'Lendo a presença oficial',
            progress: 20,
          },
        })
        return { status: 'ready', providerResponseId: 'resp_stream_ready', report }
      },
    }
    const { app, database } = await fixture(undefined, false, brandResearchService)
    try {
      const { cookie } = await register(app, 'research-stream@example.com', 'Research Stream')
      const createResponse = await authedRequest(app, cookie, '/api/brands', {
        method: 'POST',
        body: {
          name: 'Marca em revisão',
          website: 'https://example.com/',
          description: 'Uma marca criada para validar streaming e revisão.',
        },
      })
      assert.equal(createResponse.status, 201)
      const brandId = (await createResponse.json() as { brand: { id: string } }).brand.id

      let events: BrandResearchStreamEvent[] = []
      await withWebsocketServer(app, async (baseUrl) => {
        events = await collectResearchWebsocket(
          `${baseUrl.replace('http', 'ws')}/api/brands/${brandId}/research/ws`,
          cookie,
        )
      })

      assert.equal(events[0]?.type, 'research.started')
      const terminalEvents = events.filter((event) => (
        event.type === 'report.completed' || event.type === 'research.failed'
      ))
      assert.equal(terminalEvents.length, 1)
      assert.equal(events.at(-1)?.type, 'report.completed')
      const terminal = events.find((event) => event.type === 'report.completed')
      assert.ok(terminal && terminal.type === 'report.completed')
      assert.equal(terminal.data.research.status, 'ready')
      assert.equal(terminal.data.research.revision, 1)
      assert.equal(terminal.data.research.reviewStatus, 'pending')
      assert.equal(terminal.data.research.reviewedAt, null)
      assert.deepEqual(terminal.data.research.report, report)

      const persistedResponse = await authedRequest(app, cookie, `/api/brands/${brandId}/research`)
      const persisted = await persistedResponse.json() as {
        research: {
          status: string
          revision: number
          reviewStatus: string
          report: BrandResearchReport
        }
      }
      assert.equal(persisted.research.status, 'ready')
      assert.equal(persisted.research.revision, 1)
      assert.equal(persisted.research.reviewStatus, 'pending')
      assert.deepEqual(persisted.research.report, terminal.data.research.report)

      const editedReport: BrandResearchReport = {
        ...report,
        executiveSummary: 'Resumo revisado e validado pelo time da marca.',
      }
      const patchResponse = await authedRequest(app, cookie, `/api/brands/${brandId}/research`, {
        method: 'PATCH',
        body: { expectedRevision: 1, report: editedReport },
      })
      assert.equal(patchResponse.status, 200)
      const patched = await patchResponse.json() as {
        research: {
          revision: number
          reviewStatus: string
          editedAt: string | null
          report: BrandResearchReport
        }
      }
      assert.equal(patched.research.revision, 2)
      assert.equal(patched.research.reviewStatus, 'pending')
      assert.ok(patched.research.editedAt)
      assert.equal(patched.research.report.executiveSummary, editedReport.executiveSummary)

      const stalePatch = await authedRequest(app, cookie, `/api/brands/${brandId}/research`, {
        method: 'PATCH',
        body: { expectedRevision: 1, report: editedReport },
      })
      assert.equal(stalePatch.status, 409)

      const approveResponse = await authedRequest(
        app,
        cookie,
        `/api/brands/${brandId}/research/approve`,
        { method: 'POST', body: { expectedRevision: 2 } },
      )
      assert.equal(approveResponse.status, 200)
      const approved = await approveResponse.json() as {
        research: { revision: number; reviewStatus: string; reviewedAt: string | null }
      }
      assert.equal(approved.research.revision, 2)
      assert.equal(approved.research.reviewStatus, 'approved')
      assert.ok(approved.research.reviewedAt)
    } finally {
      database.close()
    }
  })
})

describe('campanhas', () => {
  it('gera e persiste um plano preview completo com aliases do frontend', async () => {
    const { app, database } = await fixture()
    try {
      const { cookie } = await register(app, 'campaign@example.com', 'Campaign Owner')
      const brandResponse = await authedRequest(app, cookie, '/api/brands', {
        method: 'POST',
        body: {
          name: 'Forma Studio',
          audience: 'Founders e creators de times enxutos',
          offer: 'Planejamento e criativos de campanha',
          voice: 'Editorial, vibrante e direto',
          visualStyle: 'Editorial vibrante com hierarquia forte',
          guardrails: 'Não inventar números ou depoimentos',
          channels: ['Instagram'],
          palette: ['#FF3366', '#111111'],
        },
      })
      const brand = (await brandResponse.json() as { brand: { id: string } }).brand

      const assetResponse = await authedRequest(app, cookie, `/api/brands/${brand.id}/assets`, {
        method: 'POST',
        body: { name: 'Produto', kind: 'product', dataUrl: tinyPng },
      })
      const asset = (await assetResponse.json() as { asset: { id: string } }).asset

      const createResponse = await authedRequest(app, cookie, '/api/campaigns', {
        method: 'POST',
        body: {
          brandId: brand.id,
          name: 'Lançamento de Inverno',
          objective: 'Gerar conversões para a nova oferta',
          theme: 'Rotina criativa sem atrito',
          offer: '',
          channels: ['Instagram'],
          startDate: '2026-08-01',
          endDate: '2026-08-14',
          frequency: '3x por semana',
          notes: '',
          resources: [{
            assetId: asset.id,
            role: 'product',
            notes: 'Produto principal em primeiro plano, sem alterar a embalagem',
          }],
        },
      })
      assert.equal(createResponse.status, 201)
      const created = (await createResponse.json() as {
        campaign: { id: string; name: string; title: string; postsPerWeek: number }
      }).campaign
      assert.equal(created.name, created.title)
      assert.equal(created.postsPerWeek, 3)

      const generateResponse = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${created.id}/generate`,
        { method: 'POST' },
      )
      assert.equal(generateResponse.status, 200)
      const generated = (await generateResponse.json() as {
        campaign: {
          engine: string
          status: string
          plan: {
            bigIdea: string
            conversionStrategy: string
            posts: Array<{ publishAt: string; scheduledAt: string; caption: string; copy: string }>
          }
        }
      }).campaign
      assert.equal(generated.engine, 'preview')
      assert.equal(generated.status, 'ready')
      assert.ok(generated.plan.bigIdea.length > 3)
      assert.ok(generated.plan.conversionStrategy.length > 3)
      assert.ok(generated.plan.posts.length >= 3)
      assert.equal(generated.plan.posts[0]?.publishAt, generated.plan.posts[0]?.scheduledAt)
      assert.equal(generated.plan.posts[0]?.caption, generated.plan.posts[0]?.copy)

      const persistedResponse = await authedRequest(app, cookie, `/api/campaigns/${created.id}`)
      const persisted = (await persistedResponse.json() as {
        campaign: {
          posts: unknown[]
          assets: unknown[]
          resources: Array<{ assetId: string; role: string; notes?: string }>
          brand: { id: string }
        }
      }).campaign
      assert.equal(persisted.posts.length, generated.plan.posts.length)
      assert.equal(persisted.assets.length, 1)
      assert.deepEqual(persisted.resources, [{
        assetId: asset.id,
        role: 'product',
        notes: 'Produto principal em primeiro plano, sem alterar a embalagem',
      }])
      assert.equal(persisted.brand.id, brand.id)
    } finally {
      database.close()
    }
  })

  it('gera variantes WebP para os placements do canal e mantém o criativo primário', async () => {
    const requests: Parameters<ImageGenerationService['generate']>[0][] = []
    const imageService: ImageGenerationService = {
      async generate(request, requestId) {
        requests.push(request)
        assert.equal(request.output.format, 'webp')
        assert.equal(request.output.compression, 90)
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: request.inputs.length ? 'edit' : 'generate',
          imageBase64: (await validGeneratedPng).toString('base64'),
          width: 1024,
          height: 1024,
          format: 'PNG',
        }
      },
    }
    const { app, database } = await fixture(imageService)
    try {
      const { cookie } = await register(app, 'creative@example.com', 'Creative Owner')
      const brandResponse = await authedRequest(app, cookie, '/api/brands', {
        method: 'POST',
        body: { name: 'Marca Criativa', channels: ['Instagram'], palette: ['#FF3366'] },
      })
      const brandId = (await brandResponse.json() as { brand: { id: string } }).brand.id
      const productResponse = await authedRequest(app, cookie, `/api/brands/${brandId}/assets`, {
        method: 'POST',
        body: { name: 'Produto de campanha', kind: 'product', dataUrl: tinyPng },
      })
      const productId = (await productResponse.json() as { asset: { id: string } }).asset.id
      const campaignResponse = await authedRequest(app, cookie, '/api/campaigns', {
        method: 'POST',
        body: {
          brandId,
          title: 'Campanha Criativa',
          objective: 'Gerar interesse qualificado',
          theme: 'Criação que converte',
          channels: ['Instagram'],
          startDate: '2026-09-01',
          endDate: '2026-09-07',
          postsPerWeek: 1,
          resources: [{
            assetId: productId,
            role: 'product',
            notes: 'Manter rótulo frontal totalmente visível',
          }],
        },
      })
      const campaignId = (await campaignResponse.json() as { campaign: { id: string } }).campaign.id
      const generatedResponse = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${campaignId}/generate`,
        { method: 'POST' },
      )
      const postId = (await generatedResponse.json() as {
        campaign: { posts: Array<{ id: string }> }
      }).campaign.posts[0]?.id
      assert.ok(postId)

      const creativeResponse = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${campaignId}/posts/${postId}/creative`,
        { method: 'POST', body: {} },
      )
      assert.equal(creativeResponse.status, 200)
      const creativeBody = await creativeResponse.json() as {
        asset: { kind: string; url: string }
        assets: Array<{ kind: string; url: string }>
        campaign: { posts: Array<{
          id: string
          creativeAssetId?: string
          creativeUrl?: string
          creativeVariants: Array<{ placement: string; aspectRatio: string; assetId: string }>
          suggestedPlacements: Array<{ placement: string; aspectRatio: string }>
        }> }
      }
      assert.equal(creativeBody.asset.kind, 'campaign-creative')
      assert.ok(creativeBody.asset.url.startsWith('/api/assets/'))
      assert.equal(creativeBody.assets.length, 3)
      assert.equal(requests.length, 3)
      assert.deepEqual(requests.map((request) => request.output.aspectRatio), ['4:5', '9:16', '9:16'])
      assert.deepEqual(requests.map((request) => request.size), ['1024x1280', '1008x1792', '1008x1792'])
      assert.ok(requests.every((request) => request.inputs[0]?.role === 'include'))
      assert.ok(requests.every(
        (request) => request.inputs[0]?.instruction === 'Manter rótulo frontal totalmente visível',
      ))
      const serializedPost = creativeBody.campaign.posts.find((post) => post.id === postId)
      assert.ok(serializedPost?.creativeAssetId)
      assert.ok(serializedPost.creativeUrl)
      assert.equal(serializedPost.creativeVariants.length, 3)
      assert.equal(serializedPost.suggestedPlacements.length, 3)
      assert.equal(serializedPost.creativeVariants[0]?.assetId, serializedPost.creativeAssetId)
    } finally {
      database.close()
    }
  })

  it('reserva a área e compõe a logo SVG oficial no raster sem enviá-la ao gerador', async () => {
    const requests: Parameters<ImageGenerationService['generate']>[0][] = []
    const imageService: ImageGenerationService = {
      async generate(request, requestId) {
        requests.push(request)
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: request.inputs.length > 0 ? 'edit' : 'generate',
          imageBase64: (await validGeneratedPng).toString('base64'),
          width: 64,
          height: 64,
          format: 'PNG',
        }
      },
    }
    const { app, database } = await fixture(imageService)
    try {
      const { cookie } = await register(app, 'logo-composite@example.com', 'Logo Owner')
      const ready = await createReadyCampaign(app, cookie)
      const logoSvg = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80" viewBox="0 0 240 80">',
        '<rect width="240" height="80" rx="12" fill="#FF00AA"/>',
        '</svg>',
      ].join('')
      const logoResponse = await authedRequest(app, cookie, `/api/brands/${ready.brandId}/assets`, {
        method: 'POST',
        body: {
          name: 'Logo SVG oficial',
          kind: 'logo',
          dataUrl: `data:image/svg+xml;base64,${Buffer.from(logoSvg).toString('base64')}`,
        },
      })
      assert.equal(logoResponse.status, 201)

      const creativeResponse = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${ready.campaignId}/posts/${ready.posts[0]?.id}/creative`,
        { method: 'POST', body: { placement: 'instagram-feed' } },
      )
      assert.equal(creativeResponse.status, 200)
      const body = await creativeResponse.json() as {
        asset: { id: string; width: number; height: number }
        results: Array<{ includeLogo: boolean; placement: string }>
      }
      assert.equal(body.asset.width, 1024)
      assert.equal(body.asset.height, 1280)
      assert.equal(body.results[0]?.includeLogo, true)
      assert.equal(body.results[0]?.placement, 'instagram-feed')
      assert.equal(requests.length, 1)
      assert.equal(requests[0]?.inputs.length, 0)
      assert.match(requests[0]?.prompt ?? '', /NÃO desenhe, simule, escreva/)
      assert.match(requests[0]?.prompt ?? '', /pixel a pixel pelo servidor/)
      assert.match(requests[0]?.prompt ?? '', /área limpa no canto inferior direito/)

      const contentResponse = await authedRequest(app, cookie, `/api/assets/${body.asset.id}/content`)
      assert.equal(contentResponse.status, 200)
      const output = Buffer.from(await contentResponse.arrayBuffer())
      const metadata = await sharp(output).metadata()
      assert.equal(metadata.width, 1024)
      assert.equal(metadata.height, 1280)
      const { data, info } = await sharp(output).removeAlpha().raw().toBuffer({ resolveWithObject: true })
      let magentaPixels = 0
      for (let offset = 0; offset < data.length; offset += info.channels) {
        if ((data[offset] ?? 0) > 190 && (data[offset + 1] ?? 255) < 90 && (data[offset + 2] ?? 0) > 110) {
          magentaPixels += 1
        }
      }
      assert.ok(magentaPixels > 1_000, 'a cor exata da logo deve aparecer no criativo composto')
    } finally {
      database.close()
    }
  })

  it('gera todos os criativos, pula variantes existentes e preserva ownership', async () => {
    let calls = 0
    const imageService: ImageGenerationService = {
      async generate(request, requestId) {
        calls += 1
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: request.inputs.length > 0 ? 'edit' : 'generate',
          imageBase64: (await validGeneratedPng).toString('base64'),
          width: 64,
          height: 64,
          format: 'PNG',
        }
      },
    }
    const { app, database } = await fixture(imageService)
    try {
      const owner = await register(app, 'bulk-owner@example.com', 'Bulk Owner')
      const ready = await createReadyCampaign(app, owner.cookie)
      const firstResponse = await authedRequest(
        app,
        owner.cookie,
        `/api/campaigns/${ready.campaignId}/creatives`,
        { method: 'POST', body: {} },
      )
      assert.equal(firstResponse.status, 200)
      const first = await firstResponse.json() as {
        generated: number
        skipped: number
        failures: unknown[]
        results: unknown[]
        campaign: { posts: Array<{ creativeVariants: unknown[] }> }
      }
      assert.equal(first.generated, 3)
      assert.equal(first.skipped, 0)
      assert.equal(first.failures.length, 0)
      assert.equal(first.results.length, 3)
      assert.equal(first.campaign.posts[0]?.creativeVariants.length, 3)
      assert.equal(calls, 3)

      const secondResponse = await authedRequest(
        app,
        owner.cookie,
        `/api/campaigns/${ready.campaignId}/creatives`,
        { method: 'POST', body: {} },
      )
      assert.equal(secondResponse.status, 200)
      const second = await secondResponse.json() as {
        generated: number
        skipped: number
        failures: unknown[]
      }
      assert.equal(second.generated, 0)
      assert.equal(second.skipped, 3)
      assert.equal(second.failures.length, 0)
      assert.equal(calls, 3)

      const stranger = await register(app, 'bulk-stranger@example.com', 'Bulk Stranger')
      const foreignBulk = await authedRequest(
        app,
        stranger.cookie,
        `/api/campaigns/${ready.campaignId}/creatives`,
        { method: 'POST', body: {} },
      )
      assert.equal(foreignBulk.status, 404)
      const foreignSingle = await authedRequest(
        app,
        stranger.cookie,
        `/api/campaigns/${ready.campaignId}/posts/${ready.posts[0]?.id}/creative`,
        { method: 'POST', body: {} },
      )
      assert.equal(foreignSingle.status, 404)
    } finally {
      database.close()
    }
  })

  it('não reutiliza criativos de posts anteriores como referência implícita no lote', async () => {
    const inputCounts: number[] = []
    const imageService: ImageGenerationService = {
      async generate(request, requestId) {
        inputCounts.push(request.inputs.length)
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: request.inputs.length > 0 ? 'edit' : 'generate',
          imageBase64: (await validGeneratedPng).toString('base64'),
          width: 64,
          height: 64,
          format: 'PNG',
        }
      },
    }
    const { app, database } = await fixture(imageService)
    try {
      const { cookie } = await register(app, 'bulk-input-isolation@example.com', 'Bulk Isolation')
      const ready = await createReadyCampaign(app, cookie, {
        startDate: '2026-09-01',
        endDate: '2026-09-14',
        postsPerWeek: 1,
      })
      assert.equal(ready.posts.length, 2)
      const first = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${ready.campaignId}/creatives`,
        { method: 'POST', body: {} },
      )
      assert.equal(first.status, 200)
      const firstBody = await first.json() as { generated: number; failures: Array<{ code: string }> }
      assert.equal(firstBody.generated, 4)
      assert.equal(firstBody.failures.filter((failure) => failure.code === 'CREATIVE_CALL_LIMIT').length, 2)

      const second = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${ready.campaignId}/creatives`,
        { method: 'POST', body: { skipExisting: true } },
      )
      assert.equal(second.status, 200)
      const secondBody = await second.json() as { generated: number; failures: unknown[] }
      assert.equal(secondBody.generated, 2)
      assert.equal(secondBody.failures.length, 0)
      assert.deepEqual(inputCounts, [0, 0, 0, 0, 0, 0])
    } finally {
      database.close()
    }
  })

  it('bloqueia geração concorrente do mesmo post antes de cobrar outro placement', async () => {
    let releaseProvider: (() => void) | undefined
    let markStarted: (() => void) | undefined
    const started = new Promise<void>((resolve) => {
      markStarted = resolve
    })
    const providerGate = new Promise<void>((resolve) => {
      releaseProvider = resolve
    })
    let calls = 0
    const imageService: ImageGenerationService = {
      async generate(_request, requestId) {
        calls += 1
        markStarted?.()
        await providerGate
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: 'generate',
          imageBase64: (await validGeneratedPng).toString('base64'),
          width: 64,
          height: 64,
          format: 'PNG',
        }
      },
    }
    const { app, database } = await fixture(imageService)
    try {
      const { cookie } = await register(app, 'creative-lock@example.com', 'Creative Lock')
      const ready = await createReadyCampaign(app, cookie)
      const path = `/api/campaigns/${ready.campaignId}/posts/${ready.posts[0]?.id}/creative`
      const firstPromise = authedRequest(app, cookie, path, {
        method: 'POST',
        body: { placement: 'instagram-feed' },
      })
      await started
      const concurrent = await authedRequest(app, cookie, path, {
        method: 'POST',
        body: { placement: 'instagram-feed' },
      })
      assert.equal(concurrent.status, 409)
      const error = await concurrent.json() as { error: { code: string } }
      assert.equal(error.error.code, 'CREATIVE_GENERATION_IN_PROGRESS')
      assert.equal(calls, 1)
      releaseProvider?.()
      const first = await firstPromise
      assert.equal(first.status, 200)
    } finally {
      releaseProvider?.()
      database.close()
    }
  })

  it('aplica logo exata no endpoint do Studio apenas para marca pertencente à sessão', async () => {
    const requests: Parameters<ImageGenerationService['generate']>[0][] = []
    const imageService: ImageGenerationService = {
      async generate(request, requestId) {
        requests.push(request)
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: 'generate',
          imageBase64: (await validGeneratedPng).toString('base64'),
          width: 64,
          height: 64,
          format: 'PNG',
        }
      },
    }
    const { app, database } = await fixture(imageService)
    try {
      const owner = await register(app, 'studio-logo@example.com', 'Studio Logo')
      const brandResponse = await authedRequest(app, owner.cookie, '/api/brands', {
        method: 'POST',
        body: { name: 'Marca do Studio', channels: ['Instagram'] },
      })
      const brandId = (await brandResponse.json() as { brand: { id: string } }).brand.id
      const logoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80" fill="#FF00AA"/></svg>'
      const logoResponse = await authedRequest(app, owner.cookie, `/api/brands/${brandId}/assets`, {
        method: 'POST',
        body: {
          name: 'Logo do Studio',
          kind: 'logo',
          dataUrl: `data:image/svg+xml;base64,${Buffer.from(logoSvg).toString('base64')}`,
        },
      })
      assert.equal(logoResponse.status, 201)
      const requestBody = {
        version: 1,
        model: IMAGE_MODEL,
        prompt: 'Produto editorial sobre fundo violeta',
        compiledPrompt: 'não reutilizar este conteúdo compilado',
        size: '1024x1280',
        quality: 'medium',
        output: { format: 'png', aspectRatio: '4:5' },
        inputs: [],
      }
      const generated = await authedRequest(
        app,
        owner.cookie,
        `/api/image-generation?brandId=${encodeURIComponent(brandId)}&includeLogo=1`,
        { method: 'POST', body: requestBody },
      )
      assert.equal(generated.status, 200)
      assert.equal(requests.length, 1)
      assert.equal(requests[0]?.compiledPrompt, undefined)
      assert.match(requests[0]?.prompt ?? '', /NÃO desenhe, simule, escreva/)
      assert.match(requests[0]?.prompt ?? '', /área limpa no canto inferior direito/)
      const generatedBody = await generated.json() as {
        imageBase64: string
        width: number
        height: number
        format: string
      }
      assert.equal(generatedBody.width, 1024)
      assert.equal(generatedBody.height, 1280)
      assert.equal(generatedBody.format, 'PNG')
      const metadata = await sharp(Buffer.from(generatedBody.imageBase64, 'base64')).metadata()
      assert.equal(metadata.width, 1024)
      assert.equal(metadata.height, 1280)

      const stranger = await register(app, 'studio-logo-stranger@example.com', 'Studio Stranger')
      const foreign = await authedRequest(
        app,
        stranger.cookie,
        `/api/image-generation?brandId=${encodeURIComponent(brandId)}&includeLogo=1`,
        { method: 'POST', body: requestBody },
      )
      assert.equal(foreign.status, 404)
      assert.equal(requests.length, 1)
    } finally {
      database.close()
    }
  })

  it('aplica rate limit configurável por usuário nas rotas de geração', async () => {
    let calls = 0
    const imageService: ImageGenerationService = {
      async generate(_request, requestId) {
        calls += 1
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: 'generate',
          imageBase64: (await validGeneratedPng).toString('base64'),
          width: 64,
          height: 64,
          format: 'PNG',
        }
      },
    }
    const { app, database } = await fixture(imageService, {
      maxRequests: 2,
      windowMs: 60_000,
    })
    try {
      const { cookie } = await register(app, 'rate-limit@example.com', 'Rate Limit')
      const body = {
        version: 1,
        model: IMAGE_MODEL,
        prompt: 'Criativo de teste',
        size: '1024x1024',
        quality: 'low',
        output: { format: 'png', aspectRatio: '1:1' },
        inputs: [],
      }
      const first = await authedRequest(app, cookie, '/api/image-generation', {
        method: 'POST', body,
      })
      const second = await authedRequest(app, cookie, '/api/image-generation', {
        method: 'POST', body,
      })
      const third = await authedRequest(app, cookie, '/api/image-generation', {
        method: 'POST', body,
      })
      assert.equal(first.status, 200)
      assert.equal(second.status, 200)
      assert.equal(third.status, 429)
      assert.equal(third.headers.get('retry-after'), '60')
      assert.equal(calls, 2)
    } finally {
      database.close()
    }
  })

  it('limita o lote a 4 chamadas e devolve falhas parciais para o restante', async () => {
    let calls = 0
    const imageService: ImageGenerationService = {
      async generate() {
        calls += 1
        throw new Error('falha simulada sem chamada externa')
      },
    }
    const { app, database } = await fixture(imageService)
    try {
      const { cookie } = await register(app, 'bulk-limit@example.com', 'Bulk Limit')
      const ready = await createReadyCampaign(app, cookie, {
        startDate: '2026-09-01',
        endDate: '2026-11-02',
        postsPerWeek: 1,
      })
      assert.equal(ready.posts.length, 9)
      const response = await authedRequest(
        app,
        cookie,
        `/api/campaigns/${ready.campaignId}/creatives`,
        { method: 'POST', body: {} },
      )
      assert.equal(response.status, 200)
      const body = await response.json() as {
        generated: number
        skipped: number
        callLimit: number
        failures: Array<{ code: string }>
      }
      assert.equal(body.generated, 0)
      assert.equal(body.skipped, 0)
      assert.equal(body.callLimit, 4)
      assert.equal(calls, 4)
      assert.equal(body.failures.length, 27)
      assert.equal(body.failures.filter((failure) => failure.code === 'CREATIVE_CALL_LIMIT').length, 23)
    } finally {
      database.close()
    }
  })
})
