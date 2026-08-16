import { randomUUID } from 'node:crypto'
import {
  brandAestheticGuideUpsertSchema,
  creativeTestCellUpsertSchema,
  editorialSlotUpsertSchema,
  gridPreviewSchema,
  hookLibraryUpsertSchema,
  marketingSkillIdSchema,
  marketingSkillRunRequestSchema,
  type BrandAestheticGuide,
  type CreativeTestCell,
  type EditorialSlot,
  type HookLibraryItem,
  type InterpretOwnedInsightsOutput,
  type IgContentPlanOutput,
  type NextContentIdea,
  type ReelScriptRecord,
} from '@forma/contracts'
import type { Context, Env, Hono } from 'hono'
import { z } from 'zod'
import type { BrandProfileRepository } from '../brand-profile/brand-profile-repository.js'
import type { ContentStudioRepository } from '../content-studio/content-studio-repository.js'
import type { DomainRepository } from '../domain-repository.js'
import type { IgAuditRepository } from '../ig-audit/ig-audit-repository.js'
import type { MetaConnectRepository } from '../meta/meta-connect-repository.js'
import type { MetaInsightsRepository } from '../meta/meta-insights-repository.js'
import { buildGridPreview, computeContentMixSnapshot } from './content-mix.js'
import type { MarketingSkillsRepository } from './repository.js'
import type { MarketingSkillRunner, SkillRunContext } from './runner.js'

export type MarketingSkillsRouteDeps = {
  repository: Pick<DomainRepository, 'getBrand'>
  skills: MarketingSkillsRepository
  runner: MarketingSkillRunner
  brandProfiles?: Pick<BrandProfileRepository, 'getByBrandId'>
  contentStudio?: ContentStudioRepository
  igAudits?: IgAuditRepository
  metaConnect?: Pick<MetaConnectRepository, 'getConnectionForBrand'>
  metaInsights?: MetaInsightsRepository
  getUserId: (c: Context) => string
  now?: () => string
}

function requestIdFrom(c: Context) {
  return c.get('requestId') || randomUUID()
}

function errorJson(
  c: Context,
  status: 400 | 401 | 403 | 404 | 422 | 500 | 503,
  code: string,
  message: string,
  details?: Array<{ path: string; message: string }>,
) {
  return c.json({
    error: {
      code,
      message,
      retryable: false,
      requestId: requestIdFrom(c),
      details,
    },
  }, status)
}

function addDaysIso(base: Date, days: number) {
  const d = new Date(base)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function registerMarketingSkillsRoutes<E extends Env>(
  app: Hono<E>,
  deps: MarketingSkillsRouteDeps,
): void {
  const now = deps.now ?? (() => new Date().toISOString())

  async function requireBrand(c: Context, brandId: string) {
    const userId = deps.getUserId(c)
    const brand = await deps.repository.getBrand(userId, brandId)
    return brand
  }

  async function buildContext(
    brandId: string,
    brandName: string,
    userId: string,
  ): Promise<SkillRunContext> {
    const profile = deps.brandProfiles
      ? await deps.brandProfiles.getByBrandId(userId, brandId)
      : null
    const aestheticGuide = await deps.skills.getAestheticGuide(brandId)
    const personas = deps.contentStudio
      ? await deps.contentStudio.listPersonaMaps(brandId)
      : []
    const pieces = deps.contentStudio
      ? await deps.contentStudio.listContentPieces(brandId)
      : []
    const hooks = await deps.skills.listHooks(brandId)
    const audits = deps.igAudits
      ? await deps.igAudits.list(brandId)
      : []
    const latestAudit = audits[0] ?? null

    let metaInsights: SkillRunContext['metaInsights'] = []
    if (deps.metaInsights && deps.metaConnect) {
      try {
        const connection = await deps.metaConnect.getConnectionForBrand(brandId)
        if (connection?.status === 'connected') {
          metaInsights = await deps.metaInsights.listByConnection(connection.id)
        }
      } catch {
        metaInsights = []
      }
    }

    return {
      brandId,
      brandName,
      brandProfile: profile,
      voiceBrief: profile?.instructionsForAgents,
      aestheticGuide,
      personasSummary: personas.length
        ? personas.map((p) => ({ id: p.id, name: p.name, summary: p.summary }))
        : null,
      igAuditSummary: latestAudit
        ? { id: latestAudit.id, overallScore: latestAudit.overallScore, status: latestAudit.status }
        : null,
      metaInsights,
      contentPiecesSummary: pieces.length
        ? pieces.slice(0, 20).map((p) => ({
            id: p.id,
            title: p.title,
            format: p.format,
            mixPillar: p.mixPillar,
          }))
        : null,
      hooksSummary: hooks.length
        ? hooks.slice(0, 20).map((h) => ({ id: h.id, hook: h.hook, status: h.status }))
        : null,
    }
  }

  app.get('/api/brands/:id/marketing-skills', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const context = await buildContext(brandId, brand.name, deps.getUserId(c))
    return c.json({ skills: deps.runner.describeAvailability(context) })
  })

  app.post('/api/brands/:id/marketing-skills/run', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return errorJson(c, 400, 'invalid_json', 'JSON inválido.')
    }

    const parsed = marketingSkillRunRequestSchema.safeParse(body)
    if (!parsed.success) {
      return errorJson(c, 422, 'validation_error', 'Entrada inválida.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    }

    const context = await buildContext(brandId, brand.name, deps.getUserId(c))
    try {
      const result = await deps.runner.run({
        skillId: parsed.data.skillId,
        rawInput: parsed.data.input,
        context,
        voiceIntent: parsed.data.voiceIntent,
        allowProvisionalVoice: parsed.data.allowProvisionalVoice,
      })
      return c.json(result)
    } catch (error) {
      const err = error as Error & { code?: string; status?: number; details?: unknown }
      if (err.status === 422) {
        return errorJson(c, 422, err.code || 'skill_rejected', err.message)
      }
      console.error('[marketing-skills] run failed', err)
      return errorJson(c, 500, 'skill_failed', err.message || 'Falha ao executar skill.')
    }
  })

  app.post('/api/brands/:id/marketing-skills/:skillId/run', async (c) => {
    const brandId = c.req.param('id')
    const skillIdParsed = marketingSkillIdSchema.safeParse(c.req.param('skillId'))
    if (!skillIdParsed.success) {
      return errorJson(c, 404, 'not_found', 'Skill não encontrada.')
    }
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    let body: unknown = {}
    try {
      body = await c.req.json()
    } catch {
      body = {}
    }

    const wrapped = marketingSkillRunRequestSchema.safeParse({
      skillId: skillIdParsed.data,
      ...(typeof body === 'object' && body ? body : {}),
      input: typeof body === 'object' && body && 'input' in body
        ? (body as { input: unknown }).input
        : body,
    })
    if (!wrapped.success) {
      return errorJson(c, 422, 'validation_error', 'Entrada inválida.',
        wrapped.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    }

    const context = await buildContext(brandId, brand.name, deps.getUserId(c))
    try {
      const result = await deps.runner.run({
        skillId: wrapped.data.skillId,
        rawInput: wrapped.data.input,
        context,
        voiceIntent: wrapped.data.voiceIntent,
        allowProvisionalVoice: wrapped.data.allowProvisionalVoice,
      })
      return c.json(result)
    } catch (error) {
      const err = error as Error & { code?: string; status?: number }
      if (err.status === 422) {
        return errorJson(c, 422, err.code || 'skill_rejected', err.message)
      }
      console.error('[marketing-skills] run failed', err)
      return errorJson(c, 500, 'skill_failed', err.message || 'Falha ao executar skill.')
    }
  })

  // --- Apply helpers: persist skill proposals into feature tables ------------

  app.post('/api/brands/:id/marketing-skills/apply/ig-content-plan', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    const bodySchema = z.object({
      plan: z.unknown(),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }

    const plan = parsed.plan as IgContentPlanOutput
    if (!plan?.slots?.length) {
      return errorJson(c, 422, 'validation_error', 'Plano sem slots.')
    }

    const start = parsed.startDate
      ? new Date(`${parsed.startDate}T00:00:00.000Z`)
      : new Date()
    const stamp = now()
    const saved: EditorialSlot[] = []
    for (const slot of plan.slots) {
      const record: EditorialSlot = {
        id: randomUUID(),
        brandId,
        date: addDaysIso(start, slot.dayOffset),
        format: slot.format,
        mixPillar: slot.mixPillar,
        title: slot.title,
        angle: slot.angle,
        status: 'planned',
        sourceSkillId: 'ig_content_plan',
        createdAt: stamp,
        updatedAt: stamp,
      }
      saved.push(await deps.skills.saveEditorialSlot(record))
    }
    return c.json({ slots: saved })
  })

  app.post('/api/brands/:id/marketing-skills/apply/creative-test-matrix', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    const bodySchema = z.object({
      cells: z.array(z.object({
        hook: z.string(),
        format: z.enum(['feed_static', 'carousel', 'reel', 'tiktok', 'stories']),
        cta: z.string(),
        hypothesis: z.string(),
        priority: z.enum(['now', 'next', 'later']),
      })).min(1).max(36),
      campaignId: z.string().optional(),
    }).strict()

    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }

    const stamp = now()
    const saved: CreativeTestCell[] = []
    for (const cell of parsed.cells) {
      const record: CreativeTestCell = {
        id: randomUUID(),
        brandId,
        campaignId: parsed.campaignId,
        hook: cell.hook,
        format: cell.format,
        cta: cell.cta,
        hypothesis: cell.hypothesis,
        priority: cell.priority,
        status: 'hypothesis',
        createdAt: stamp,
        updatedAt: stamp,
      }
      saved.push(await deps.skills.saveCreativeTest(record))
    }
    return c.json({ cells: saved })
  })

  app.post('/api/brands/:id/marketing-skills/apply/insights-next-content', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    const bodySchema = z.object({
      output: z.unknown(),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }

    const output = parsed.output as InterpretOwnedInsightsOutput
    const stamp = now()
    const saved: NextContentIdea[] = []
    for (const idea of output.nextContentIdeas ?? []) {
      const record: NextContentIdea = {
        id: randomUUID(),
        brandId,
        title: idea.title,
        mixPillar: idea.mixPillar,
        format: idea.format,
        angle: idea.angle,
        source: 'insights',
        status: 'proposed',
        createdAt: stamp,
        updatedAt: stamp,
      }
      saved.push(await deps.skills.saveNextContentIdea(record))
    }
    return c.json({ ideas: saved })
  })

  app.post('/api/brands/:id/marketing-skills/apply/reel-script', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    const bodySchema = z.object({
      output: z.unknown(),
      exportToStudio: z.boolean().optional(),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }

    const o = parsed.output as {
      title: string
      platform: 'reel' | 'tiktok'
      hook: string
      beats: ReelScriptRecord['beats']
      cta: string
      audioTrendNotes?: string
      caption: string
      mixPillar: ReelScriptRecord['mixPillar']
    }
    const stamp = now()
    let pieceId: string | undefined
    if (parsed.exportToStudio !== false && deps.contentStudio) {
      const { createContentPiece } = await import('../content-studio/content-studio-service.js')
      const userId = deps.getUserId(c)
      const brandProfile = deps.brandProfiles
        ? await deps.brandProfiles.getByBrandId(userId, brandId)
        : null
      const voiceProfile = brandProfile ?? { forbiddenTerms: brand.forbiddenTerms ?? [] }
      try {
        const piece = createContentPiece({
          id: randomUUID(),
          brandId,
          argumentId: `reel-${Date.now()}`,
          format: o.platform === 'tiktok' ? 'tiktok' : 'reel',
          function: 'education',
          title: o.title,
          body: [o.hook, o.caption].filter(Boolean).join('\n\n'),
          cta: o.cta,
          nextStepLegitimate: true,
          visualDirection: o.beats.map((b) => `${b.atSeconds}s · ${b.visual}`).join('\n'),
          screens: o.beats.map((b, i) => ({
            index: i + 1,
            spokenOrWritten: b.spokenOrOnScreen,
            visualSuggestion: b.visual,
          })),
          mixPillar: o.mixPillar,
          profile: voiceProfile,
          now: stamp,
        })
        const savedPiece = await deps.contentStudio.saveContentPiece(piece)
        pieceId = savedPiece.id
      } catch (error) {
        return errorJson(c, 422, 'voice_lint', (error as Error).message)
      }
    }

    const record: ReelScriptRecord = {
      id: randomUUID(),
      brandId,
      title: o.title,
      platform: o.platform,
      hook: o.hook,
      beats: o.beats,
      cta: o.cta,
      audioTrendNotes: o.audioTrendNotes,
      caption: o.caption,
      mixPillar: o.mixPillar,
      pieceId,
      createdAt: stamp,
      updatedAt: stamp,
    }
    const saved = await deps.skills.saveReelScript(record)
    return c.json({ script: saved, pieceId })
  })

  app.post('/api/brands/:id/marketing-skills/apply/carousel-narrative', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    if (!deps.contentStudio) {
      return errorJson(c, 503, 'unavailable', 'Content Studio indisponível.')
    }

    const bodySchema = z.object({ output: z.unknown() }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }

    const o = parsed.output as {
      title: string
      promise: string
      caption: string
      cta?: string
      mixPillar: 'brand' | 'edu' | 'community'
      slides: Array<{
        index: number
        role: 'hook' | 'problem' | 'agitation' | 'solution' | 'feature' | 'cta'
        text: string
        visual: string
        retentionNote?: string
      }>
    }
    const { createContentPiece } = await import('../content-studio/content-studio-service.js')
    const userId = deps.getUserId(c)
    const brandProfile = deps.brandProfiles
      ? await deps.brandProfiles.getByBrandId(userId, brandId)
      : null
    const voiceProfile = brandProfile ?? { forbiddenTerms: brand.forbiddenTerms ?? [] }
    const stamp = now()
    try {
      const piece = createContentPiece({
        id: randomUUID(),
        brandId,
        argumentId: `carousel-${Date.now()}`,
        format: 'carousel',
        function: 'education',
        title: o.title,
        body: o.caption,
        cta: o.cta,
        nextStepLegitimate: true,
        visualDirection: o.slides.map((s) => `${s.index}. [${s.role}] ${s.visual}`).join('\n'),
        screens: o.slides.map((s) => ({
          index: s.index,
          spokenOrWritten: s.text,
          visualSuggestion: s.visual,
          intent: s.role,
        })),
        mixPillar: o.mixPillar,
        profile: voiceProfile,
        now: stamp,
      })
      const saved = await deps.contentStudio.saveContentPiece(piece)
      const existing = await deps.skills.listCarouselNarratives(brandId)
      const version = (existing[0]?.version ?? 0) + 1
      const narrative = await deps.skills.saveCarouselNarrative({
        id: randomUUID(),
        brandId,
        version,
        title: o.title,
        promise: o.promise,
        caption: o.caption,
        cta: o.cta || 'Salve este carrossel',
        mixPillar: o.mixPillar,
        slides: o.slides,
        pieceId: saved.id,
        learnings: [],
        createdAt: stamp,
        updatedAt: stamp,
      })
      return c.json({ piece: saved, narrative })
    } catch (error) {
      return errorJson(c, 422, 'voice_lint', (error as Error).message)
    }
  })

  app.get('/api/brands/:id/carousels', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    return c.json({ carousels: await deps.skills.listCarouselNarratives(brandId) })
  })

  app.post('/api/brands/:id/carousels/:carouselId/learnings', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const bodySchema = z.object({
      note: z.string().trim().min(1).max(800),
      metricHint: z.string().trim().max(200).optional(),
      source: z.enum(['manual', 'measured', 'creative_test']).default('manual'),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }
    const list = await deps.skills.listCarouselNarratives(brandId)
    const current = list.find((item) => item.id === c.req.param('carouselId'))
    if (!current) return errorJson(c, 404, 'not_found', 'Carrossel não encontrado.')
    const updated = await deps.skills.saveCarouselNarrative({
      ...current,
      learnings: [
        ...current.learnings,
        {
          at: now(),
          note: parsed.note,
          metricHint: parsed.metricHint,
          source: parsed.source,
        },
      ].slice(-40),
      updatedAt: now(),
    })
    return c.json({ narrative: updated })
  })

  app.post('/api/brands/:id/marketing-skills/apply/next-content-to-calendar', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    const bodySchema = z.object({
      ideaIds: z.array(z.string().trim().min(1)).min(1).max(24).optional(),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json().catch(() => ({})))
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }

    const ideas = await deps.skills.listNextContentIdeas(brandId)
    const selected = ideas.filter((idea) => {
      if (idea.status === 'dismissed') return false
      if (parsed.ideaIds?.length) return parsed.ideaIds.includes(idea.id)
      return idea.status === 'accepted' || idea.status === 'proposed'
    })
    if (!selected.length) {
      return errorJson(c, 422, 'validation_error', 'Nenhuma ideia elegível para o calendário.')
    }

    const start = parsed.startDate
      ? new Date(`${parsed.startDate}T00:00:00.000Z`)
      : new Date()
    const stamp = now()
    const saved: EditorialSlot[] = []
    for (const [index, idea] of selected.entries()) {
      const slot: EditorialSlot = {
        id: randomUUID(),
        brandId,
        date: addDaysIso(start, index),
        format: idea.format,
        mixPillar: idea.mixPillar,
        title: idea.title,
        angle: idea.angle,
        status: 'planned',
        sourceSkillId: 'interpret_owned_insights',
        createdAt: stamp,
        updatedAt: stamp,
      }
      saved.push(await deps.skills.saveEditorialSlot(slot))
      if (idea.status === 'proposed') {
        await deps.skills.saveNextContentIdea({
          ...idea,
          status: 'accepted',
          updatedAt: stamp,
        })
      }
    }
    return c.json({ slots: saved })
  })

  // --- Feature CRUD ----------------------------------------------------------

  app.get('/api/brands/:id/editorial-calendar', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const from = c.req.query('from') || undefined
    const to = c.req.query('to') || undefined
    const slots = await deps.skills.listEditorialSlots(brandId, from, to)
    return c.json({ slots })
  })

  app.put('/api/brands/:id/editorial-calendar/slots', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return errorJson(c, 400, 'invalid_json', 'JSON inválido.')
    }
    const parsed = editorialSlotUpsertSchema.safeParse(body)
    if (!parsed.success) {
      return errorJson(c, 422, 'validation_error', 'Slot inválido.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    }

    const stamp = now()
    const existingId = parsed.data.id
    const record: EditorialSlot = {
      id: existingId || randomUUID(),
      brandId,
      date: parsed.data.date,
      format: parsed.data.format,
      mixPillar: parsed.data.mixPillar,
      title: parsed.data.title,
      angle: parsed.data.angle,
      status: parsed.data.status ?? 'planned',
      pieceId: parsed.data.pieceId,
      campaignPostId: parsed.data.campaignPostId,
      campaignId: parsed.data.campaignId,
      hookId: parsed.data.hookId,
      createdAt: stamp,
      updatedAt: stamp,
    }
    if (existingId) {
      const all = await deps.skills.listEditorialSlots(brandId)
      const prev = all.find((s) => s.id === existingId)
      if (prev) record.createdAt = prev.createdAt
    }
    const saved = await deps.skills.saveEditorialSlot(record)
    return c.json({ slot: saved })
  })

  app.delete('/api/brands/:id/editorial-calendar/slots/:slotId', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const ok = await deps.skills.deleteEditorialSlot(brandId, c.req.param('slotId'))
    if (!ok) return errorJson(c, 404, 'not_found', 'Slot não encontrado.')
    return c.json({ ok: true })
  })

  app.get('/api/brands/:id/content-mix', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const windowDays = Number(c.req.query('windowDays') || 30)
    const slots = await deps.skills.listEditorialSlots(brandId)
    const pieces = deps.contentStudio
      ? await deps.contentStudio.listContentPieces(brandId)
      : []
    const snapshot = computeContentMixSnapshot({ brandId, windowDays, slots, pieces })
    return c.json({ mix: snapshot })
  })

  app.get('/api/brands/:id/aesthetic-guide', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const guide = await deps.skills.getAestheticGuide(brandId)
    return c.json({ guide })
  })

  app.put('/api/brands/:id/aesthetic-guide', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return errorJson(c, 400, 'invalid_json', 'JSON inválido.')
    }
    const parsed = brandAestheticGuideUpsertSchema.safeParse(body)
    if (!parsed.success) {
      return errorJson(c, 422, 'validation_error', 'Guide inválido.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    }

    const prev = await deps.skills.getAestheticGuide(brandId)
    const stamp = now()
    const guide: BrandAestheticGuide = {
      id: prev?.id || randomUUID(),
      brandId,
      version: (prev?.version ?? 0) + 1,
      palette: parsed.data.palette ?? prev?.palette ?? brand.palette ?? [],
      photographyStyle: parsed.data.photographyStyle
        ?? prev?.photographyStyle
        ?? brand.visualStyle
        ?? 'Estilo visual da marca',
      typographyNotes: parsed.data.typographyNotes ?? prev?.typographyNotes,
      gridDo: parsed.data.gridDo ?? prev?.gridDo ?? ['Manter contraste alto', 'Alternar texturas leves'],
      gridDont: parsed.data.gridDont ?? prev?.gridDont ?? ['Colagens genéricas', 'Texto excessivo no feed'],
      moodKeywords: parsed.data.moodKeywords ?? prev?.moodKeywords ?? [],
      createdAt: prev?.createdAt ?? stamp,
      updatedAt: stamp,
    }
    const saved = await deps.skills.saveAestheticGuide(guide)
    return c.json({ guide: saved })
  })

  app.get('/api/brands/:id/grid-preview', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const slots = await deps.skills.listEditorialSlots(brandId)
    const pieces = deps.contentStudio
      ? await deps.contentStudio.listContentPieces(brandId)
      : []
    const preview = gridPreviewSchema.parse(buildGridPreview({ brandId, slots, pieces }))
    return c.json({ grid: preview })
  })

  app.get('/api/brands/:id/hooks', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    return c.json({ hooks: await deps.skills.listHooks(brandId) })
  })

  app.put('/api/brands/:id/hooks', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return errorJson(c, 400, 'invalid_json', 'JSON inválido.')
    }
    const parsed = hookLibraryUpsertSchema.safeParse(body)
    if (!parsed.success) {
      return errorJson(c, 422, 'validation_error', 'Hook inválido.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    }

    const stamp = now()
    const prev = parsed.data.id
      ? (await deps.skills.listHooks(brandId)).find((h) => h.id === parsed.data.id)
      : undefined
    const item: HookLibraryItem = {
      id: parsed.data.id || randomUUID(),
      brandId,
      hook: parsed.data.hook,
      angle: parsed.data.angle,
      source: parsed.data.source,
      status: parsed.data.status ?? prev?.status ?? 'raw',
      mixPillar: parsed.data.mixPillar,
      notes: parsed.data.notes,
      createdAt: prev?.createdAt ?? stamp,
      updatedAt: stamp,
    }
    return c.json({ hook: await deps.skills.saveHook(item) })
  })

  app.delete('/api/brands/:id/hooks/:hookId', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const ok = await deps.skills.deleteHook(brandId, c.req.param('hookId'))
    if (!ok) return errorJson(c, 404, 'not_found', 'Hook não encontrado.')
    return c.json({ ok: true })
  })

  app.get('/api/brands/:id/reel-scripts', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    return c.json({ scripts: await deps.skills.listReelScripts(brandId) })
  })

  app.get('/api/brands/:id/creative-tests', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    return c.json({ cells: await deps.skills.listCreativeTests(brandId) })
  })

  app.patch('/api/brands/:id/creative-tests/:cellId', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const bodySchema = z.object({
      status: z.enum(['hypothesis', 'creative_ready', 'exported', 'published', 'measured']).optional(),
      learning: z.string().trim().max(1_200).optional(),
      winnerCriteria: z.string().trim().max(600).optional(),
      isWinner: z.boolean().optional(),
      postId: z.string().trim().min(1).max(128).optional(),
      creativeAssetId: z.string().trim().min(1).max(128).optional(),
      priority: z.enum(['now', 'next', 'later']).optional(),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }
    const cells = await deps.skills.listCreativeTests(brandId)
    const cell = cells.find((item) => item.id === c.req.param('cellId'))
    if (!cell) return errorJson(c, 404, 'not_found', 'Célula não encontrada.')
    const updated = await deps.skills.saveCreativeTest({
      ...cell,
      status: parsed.status ?? cell.status,
      learning: parsed.learning ?? cell.learning,
      winnerCriteria: parsed.winnerCriteria ?? cell.winnerCriteria,
      isWinner: parsed.isWinner ?? cell.isWinner,
      postId: parsed.postId ?? cell.postId,
      creativeAssetId: parsed.creativeAssetId ?? cell.creativeAssetId,
      priority: parsed.priority ?? cell.priority,
      updatedAt: now(),
    })
    return c.json({ cell: updated })
  })

  app.put('/api/brands/:id/creative-tests', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return errorJson(c, 400, 'invalid_json', 'JSON inválido.')
    }
    const parsed = creativeTestCellUpsertSchema.safeParse(body)
    if (!parsed.success) {
      return errorJson(c, 422, 'validation_error', 'Célula inválida.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    }

    const stamp = now()
    const prev = parsed.data.id
      ? (await deps.skills.listCreativeTests(brandId)).find((x) => x.id === parsed.data.id)
      : undefined
    const cell: CreativeTestCell = {
      id: parsed.data.id || randomUUID(),
      brandId,
      campaignId: parsed.data.campaignId,
      hook: parsed.data.hook,
      format: parsed.data.format,
      cta: parsed.data.cta,
      hypothesis: parsed.data.hypothesis,
      priority: parsed.data.priority,
      status: parsed.data.status ?? prev?.status ?? 'hypothesis',
      learning: parsed.data.learning,
      createdAt: prev?.createdAt ?? stamp,
      updatedAt: stamp,
    }
    return c.json({ cell: await deps.skills.saveCreativeTest(cell) })
  })

  app.get('/api/brands/:id/next-content', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    return c.json({ ideas: await deps.skills.listNextContentIdeas(brandId) })
  })

  app.patch('/api/brands/:id/next-content/:ideaId', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const bodySchema = z.object({
      status: z.enum(['proposed', 'accepted', 'dismissed']),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }
    const ideas = await deps.skills.listNextContentIdeas(brandId)
    const idea = ideas.find((i) => i.id === c.req.param('ideaId'))
    if (!idea) return errorJson(c, 404, 'not_found', 'Ideia não encontrada.')
    const updated = await deps.skills.saveNextContentIdea({
      ...idea,
      status: parsed.status,
      updatedAt: now(),
    })
    return c.json({ idea: updated })
  })

  /** Prompt Coach surface for Studio / creatives (never executes generation). */
  app.post('/api/brands/:id/prompt-coach', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const { promptCoachInputSchema } = await import('@forma/contracts')
    const { coachPrompt } = await import('../prompt-coach/prompt-coach-service.js')
    let parsed
    try {
      parsed = promptCoachInputSchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }
    const profile = deps.brandProfiles
      ? await deps.brandProfiles.getByBrandId(deps.getUserId(c), brandId)
      : null
    const output = coachPrompt({
      ...parsed,
      brandProfile: parsed.brandProfile ?? {
        voice: profile?.voice,
        preferredTerms: profile?.preferredTerms ?? brand.preferredTerms,
        forbiddenTerms: profile?.forbiddenTerms ?? brand.forbiddenTerms,
        synthesis: profile?.synthesis,
      },
    })
    return c.json({ coach: output })
  })

  /** Image Prompt Engineer — structured brief for Studio. */
  app.post('/api/brands/:id/craft-image-brief', async (c) => {
    const brandId = c.req.param('id')
    const brand = await requireBrand(c, brandId)
    if (!brand) return errorJson(c, 404, 'not_found', 'Marca não encontrada.')
    const bodySchema = z.object({
      direction: z.string().trim().min(1).max(2_000),
      format: z.enum(['feed_static', 'carousel', 'reel', 'tiktok', 'stories']).optional(),
      aspectRatio: z.string().trim().max(20).optional(),
    }).strict()
    let parsed
    try {
      parsed = bodySchema.parse(await c.req.json())
    } catch (error) {
      return errorJson(c, 422, 'validation_error', (error as Error).message)
    }
    const ctx = await buildContext(brandId, brand.name, deps.getUserId(c))
    try {
      const result = await deps.runner.run({
        skillId: 'craft_image_brief',
        rawInput: parsed,
        context: ctx,
        voiceIntent: 'draft',
      })
      return c.json(result)
    } catch (error) {
      const err = error as Error & { code?: string; status?: number }
      if (err.status === 422) {
        return errorJson(c, 422, err.code || 'skill_rejected', err.message)
      }
      return errorJson(c, 500, 'skill_failed', err.message || 'Falha ao montar brief de imagem.')
    }
  })
}
