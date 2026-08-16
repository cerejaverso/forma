import { randomUUID } from 'node:crypto'
import type { Context, Env, Hono } from 'hono'
import { z, type ZodType } from 'zod'
import {
  assertCampaignLifecycleTransition,
} from './campaign-lifecycle.js'
import type { BrandProfileRepository } from './brand-profile/brand-profile-repository.js'
import { persistProfileUpdateFromMeasured } from './brand-profile/persist-profile-from-measured.js'
import {
  buildProfileUpdateFromMeasured,
  type MeasuredCampaignSignal,
} from './brand-profile/profile-from-measured.js'
import type { DomainRepository } from './domain-repository.js'
import type { MarketingSkillsRepository } from './marketing-skills/repository.js'
import type { NextContentIdea } from '@forma/contracts'

export type CampaignLifecycleRouteDeps = {
  repository: Pick<DomainRepository, 'getCampaign' | 'updateCampaignLifecycle'>
  brandProfiles?: Pick<BrandProfileRepository, 'getByBrandId' | 'save'>
  skills?: Pick<MarketingSkillsRepository, 'saveNextContentIdea'>
  getUserId: (c: Context) => string
  now?: () => string
}

const lifecycleAdvanceTargetSchema = z.enum(['exported', 'published', 'measured'])

const patchLifecycleBodySchema = z.object({
  to: lifecycleAdvanceTargetSchema,
}).strict()

const measuredMetricsSchema = z.object({
  impressions: z.number().nonnegative().optional(),
  reach: z.number().nonnegative().optional(),
  clicks: z.number().nonnegative().optional(),
  spend: z.number().nonnegative().optional(),
  ctr: z.number().nonnegative().optional(),
  conversions: z.number().nonnegative().optional(),
}).strict()

const measuredProfileUpdateBodySchema = z.object({
  measuredAt: z.string().datetime({ offset: true }).optional(),
  source: z.enum(['manual', 'meta_insights']).default('manual'),
  metrics: measuredMetricsSchema.optional(),
  observations: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
  patternsObserved: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  evidenceId: z.string().trim().min(1).max(120).optional(),
  /** When true, persists a new provisional profile version (explicit apply). */
  persist: z.boolean().default(false),
}).strict()

function requestIdFrom(c: Context) {
  return c.get('requestId') || randomUUID()
}

function errorJson(
  c: Context,
  status: 400 | 401 | 403 | 404 | 422 | 503,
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
      ...(details ? { details } : {}),
    },
  }, status)
}

async function parseBody<T>(c: Context, schema: ZodType<T>): Promise<
  | { ok: true; data: T }
  | { ok: false; response: Response }
> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return { ok: false, response: await errorJson(c, 400, 'INVALID_JSON', 'Envie um corpo JSON válido.') }
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return {
      ok: false,
      response: await errorJson(c, 400, 'VALIDATION_ERROR', 'Revise os dados enviados.', parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))),
    }
  }
  return { ok: true, data: parsed.data }
}

/**
 * Registers Forma campaign lifecycle HTTP routes.
 *
 * - PATCH `/api/campaigns/:id/lifecycle` — advance one step (`exported|published|measured`)
 * - POST `/api/campaigns/:id/lifecycle/measured-profile-update` — proposal; persist with `persist:true`
 */
export function registerCampaignLifecycleRoutes<E extends Env>(
  app: Hono<E>,
  deps: CampaignLifecycleRouteDeps,
): void {
  const now = deps.now ?? (() => new Date().toISOString())

  app.patch('/api/campaigns/:id/lifecycle', async (c) => {
    const userId = deps.getUserId(c)
    const campaignId = c.req.param('id')
    const bundle = await deps.repository.getCampaign(userId, campaignId)
    if (!bundle) {
      return errorJson(c, 404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    }

    const parsed = await parseBody(c, patchLifecycleBodySchema)
    if (!parsed.ok) return parsed.response

    const from = bundle.campaign.lifecycle
    const to = parsed.data.to
    const transition = assertCampaignLifecycleTransition(from, to)
    if (!transition.ok) {
      return errorJson(c, 422, transition.code, transition.message)
    }

    const updated = await deps.repository.updateCampaignLifecycle(userId, campaignId, to)
    if (!updated) {
      return errorJson(c, 404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    }

    return c.json({
      campaignId: updated.campaign.id,
      from,
      to: updated.campaign.lifecycle,
      lifecycle: updated.campaign.lifecycle,
    })
  })

  app.post('/api/campaigns/:id/lifecycle/measured-profile-update', async (c) => {
    const userId = deps.getUserId(c)
    const campaignId = c.req.param('id')
    const bundle = await deps.repository.getCampaign(userId, campaignId)
    if (!bundle) {
      return errorJson(c, 404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    }

    if (bundle.campaign.lifecycle !== 'measured') {
      return errorJson(
        c,
        422,
        'campaign_lifecycle_not_measured',
        `Campanha precisa estar em measured para propor update de perfil (atual: ${bundle.campaign.lifecycle}).`,
      )
    }

    if (!deps.brandProfiles) {
      return errorJson(c, 503, 'DATABASE_NOT_CONFIGURED', 'Repositório de perfil não está configurado.')
    }

    const parsed = await parseBody(c, measuredProfileUpdateBodySchema)
    if (!parsed.ok) return parsed.response

    const profile = await deps.brandProfiles.getByBrandId(userId, bundle.campaign.brandId)
    if (!profile) {
      return errorJson(
        c,
        404,
        'BRAND_PROFILE_NOT_FOUND',
        'Crie um Brand Profile antes de propor evidência a partir de measured.',
      )
    }

    const measured: MeasuredCampaignSignal = {
      campaignId: bundle.campaign.id,
      campaignTitle: bundle.campaign.title,
      measuredAt: parsed.data.measuredAt ?? now(),
      source: parsed.data.source,
      metrics: parsed.data.metrics,
      observations: parsed.data.observations,
      patternsObserved: parsed.data.patternsObserved,
    }

    const proposal = buildProfileUpdateFromMeasured({
      profile,
      measured,
      evidenceId: parsed.data.evidenceId,
    })

    if (!parsed.data.persist) {
      return c.json({
        campaignId: bundle.campaign.id,
        brandId: bundle.campaign.brandId,
        lifecycle: bundle.campaign.lifecycle,
        persisted: false,
        proposal,
      })
    }

    const stamped = persistProfileUpdateFromMeasured({
      profile,
      proposal,
      now: now(),
    })
    const saved = await deps.brandProfiles.save(userId, stamped)

    return c.json({
      campaignId: bundle.campaign.id,
      brandId: bundle.campaign.brandId,
      lifecycle: bundle.campaign.lifecycle,
      persisted: true,
      proposal,
      profile: saved,
    })
  })

  /**
   * Measured → next content ideas with origin metrics (closes the learning loop).
   */
  app.post('/api/campaigns/:id/lifecycle/measured-next-content', async (c) => {
    const userId = deps.getUserId(c)
    const campaignId = c.req.param('id')
    const bundle = await deps.repository.getCampaign(userId, campaignId)
    if (!bundle) {
      return errorJson(c, 404, 'CAMPAIGN_NOT_FOUND', 'Campanha não encontrada.')
    }
    if (bundle.campaign.lifecycle !== 'measured') {
      return errorJson(
        c,
        422,
        'campaign_lifecycle_not_measured',
        `Campanha precisa estar em measured (atual: ${bundle.campaign.lifecycle}).`,
      )
    }
    if (!deps.skills) {
      return errorJson(c, 503, 'DATABASE_NOT_CONFIGURED', 'Fila de próximo conteúdo indisponível.')
    }

    const bodySchema = measuredProfileUpdateBodySchema.extend({
      ideas: z.array(z.object({
        title: z.string().trim().min(1).max(200),
        mixPillar: z.enum(['brand', 'edu', 'community']),
        format: z.enum(['feed_static', 'carousel', 'reel', 'tiktok', 'stories']),
        angle: z.string().trim().min(1).max(800),
      }).strict()).min(1).max(8).optional(),
    }).strict()

    const parsed = await parseBody(c, bodySchema)
    if (!parsed.ok) return parsed.response

    const stamp = now()
    const defaults = parsed.data.ideas ?? [
      {
        title: `Dobrar o que performou em ${bundle.campaign.title}`,
        mixPillar: 'brand' as const,
        format: 'reel' as const,
        angle: parsed.data.observations?.[0]
          || `Repetir o ângulo vencedor da campanha ${bundle.campaign.title} com prova nova.`,
      },
      {
        title: 'Educar a partir do aprendizado measured',
        mixPillar: 'edu' as const,
        format: 'carousel' as const,
        angle: parsed.data.patternsObserved?.[0]
          || 'Transformar o insight measured em carrossel educativo.',
      },
      {
        title: 'Conversa com a comunidade',
        mixPillar: 'community' as const,
        format: 'stories' as const,
        angle: 'Pergunta aberta a partir do que a campanha mostrou.',
      },
    ]

    const ideas: NextContentIdea[] = []
    for (const draft of defaults) {
      const idea: NextContentIdea = {
        id: randomUUID(),
        brandId: bundle.campaign.brandId,
        title: draft.title,
        mixPillar: draft.mixPillar,
        format: draft.format,
        angle: draft.angle,
        source: 'measured',
        originCampaignId: campaignId,
        originMetrics: parsed.data.metrics,
        status: 'proposed',
        createdAt: stamp,
        updatedAt: stamp,
      }
      ideas.push(await deps.skills.saveNextContentIdea(idea))
    }

    return c.json({
      campaignId,
      brandId: bundle.campaign.brandId,
      ideas,
    }, 201)
  })
}
