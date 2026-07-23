import { randomUUID } from 'node:crypto'
import {
  bastidorStatusSchema,
  contentFormatSchema,
  contentFunctionSchema,
  contentPieceSchema,
  personaClaimSchema,
  storyScreenSchema,
  type BastidorItem,
  type ContentPiece,
  type PersonaMap,
} from '@forma/contracts'
import type { Context, Env, Hono } from 'hono'
import { z, type ZodType } from 'zod'
import type { BrandProfileRepository } from '../brand-profile/brand-profile-repository.js'
import type { DomainRepository } from '../domain-repository.js'
import {
  adaptArgumentToFormats,
  advanceBastidorStatus,
  createBastidor,
  createContentPiece,
  type ContentVoiceProfile,
} from './content-studio-service.js'
import type { ContentStudioRepository } from './content-studio-repository.js'
import { createPersonaMap } from './persona-service.js'

export type ContentStudioRouteDeps = {
  repository: Pick<DomainRepository, 'getBrand'>
  contentStudio: ContentStudioRepository
  brandProfiles?: Pick<BrandProfileRepository, 'getByBrandId'>
  /** Resolve authenticated user id (e.g. currentSession(c).user.id). */
  getUserId: (c: Context) => string
  now?: () => string
}

const personaCreateBodySchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1_500),
  context: z.array(personaClaimSchema).max(20).default([]),
  problems: z.array(personaClaimSchema).max(20).default([]),
  desires: z.array(personaClaimSchema).max(20).default([]),
  objections: z.array(personaClaimSchema).max(20).default([]),
  buyingBehavior: z.array(personaClaimSchema).max(20).default([]),
  languageNotes: z.array(personaClaimSchema).max(20).default([]),
  researchSegmentIds: z.array(z.string().trim().min(1).max(128)).max(20).optional(),
  centralMessage: z.string().trim().max(800).optional(),
}).strict()

const bastidorCreateBodySchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  category: z.enum(['work', 'personal', 'learning', 'inspiration', 'win']),
  scene: z.string().trim().min(1).max(2_000),
  whyItMatters: z.string().trim().max(800).optional(),
  detailsToCapture: z.array(z.string().trim().min(1).max(200)).max(12).default([]),
  exposureLimit: z.string().trim().max(400).optional(),
}).strict()

const bastidorStatusBodySchema = z.object({
  status: bastidorStatusSchema,
}).strict()

const contentPieceCreateBodySchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  argumentId: z.string().trim().min(1).max(128),
  format: contentFormatSchema,
  function: contentFunctionSchema,
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(8_000),
  screens: z.array(storyScreenSchema).max(30).optional(),
  cta: z.string().trim().max(400).optional(),
  nextStepLegitimate: z.boolean().optional(),
  visualDirection: z.string().trim().max(2_000).optional(),
  sourceBastidorId: z.string().trim().min(1).max(128).optional(),
  sourcePersonaId: z.string().trim().min(1).max(128).optional(),
}).strict()

const contentPieceAdaptBodySchema = z.object({
  argumentId: z.string().trim().min(1).max(128),
  argument: z.string().trim().min(1).max(4_000),
  function: contentFunctionSchema,
  sourceBastidorId: z.string().trim().min(1).max(128).optional(),
  sourcePersonaId: z.string().trim().min(1).max(128).optional(),
}).strict()

function requestIdFrom(c: Context) {
  return c.get('requestId') || randomUUID()
}

function errorJson(
  c: Context,
  status: 400 | 401 | 403 | 404 | 422 | 500,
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

function newId(prefix: string) {
  return `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 20)}`
}

async function resolveVoiceProfile(
  deps: ContentStudioRouteDeps,
  userId: string,
  brandId: string,
  brandForbiddenTerms: string[],
): Promise<ContentVoiceProfile> {
  if (deps.brandProfiles) {
    const profile = await deps.brandProfiles.getByBrandId(userId, brandId)
    if (profile) return profile
  }
  return { forbiddenTerms: brandForbiddenTerms }
}

/**
 * Registers Content Studio HTTP routes under `/api/brands/:id/...`.
 * Does not wire auth middleware — caller provides `getUserId` and ownership uses `repository.getBrand`.
 */
export function registerContentStudioRoutes<E extends Env>(
  app: Hono<E>,
  deps: ContentStudioRouteDeps,
): void {
  const now = deps.now ?? (() => new Date().toISOString())

  const requireBrand = async (c: Context) => {
    const userId = deps.getUserId(c)
    const brandId = c.req.param('id')
    if (!brandId) {
      return { error: await errorJson(c, 404, 'BRAND_NOT_FOUND', 'Marca não encontrada.') }
    }
    const brand = await deps.repository.getBrand(userId, brandId)
    if (!brand) {
      return { error: await errorJson(c, 404, 'BRAND_NOT_FOUND', 'Marca não encontrada.') }
    }
    return { userId, brand }
  }

  app.get('/api/brands/:id/personas', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error
    const personas = await deps.contentStudio.listPersonaMaps(owned.brand.id)
    return c.json({ personas })
  })

  app.post('/api/brands/:id/personas', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const parsed = await parseBody(c, personaCreateBodySchema)
    if (!parsed.ok) return parsed.response

    let persona: PersonaMap
    try {
      persona = createPersonaMap({
        ...parsed.data,
        id: parsed.data.id ?? newId('persona'),
        brandId: owned.brand.id,
        now: now(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Persona inválida.'
      return errorJson(c, 422, 'PERSONA_INVALID', message)
    }

    const saved = await deps.contentStudio.savePersonaMap(persona)
    return c.json({ persona: saved }, 201)
  })

  app.get('/api/brands/:id/personas/:personaId', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const persona = await deps.contentStudio.getPersonaMap(
      owned.brand.id,
      c.req.param('personaId'),
    )
    if (!persona) {
      return errorJson(c, 404, 'PERSONA_NOT_FOUND', 'Persona não encontrada.')
    }
    return c.json({ persona })
  })

  app.get('/api/brands/:id/bastidores', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const statusParam = c.req.query('status')
    let status: BastidorItem['status'] | undefined
    if (statusParam) {
      const parsed = bastidorStatusSchema.safeParse(statusParam)
      if (!parsed.success) {
        return errorJson(c, 400, 'VALIDATION_ERROR', 'status inválido.')
      }
      status = parsed.data
    }

    const bastidores = await deps.contentStudio.listBastidores(owned.brand.id, status)
    return c.json({ bastidores })
  })

  app.post('/api/brands/:id/bastidores', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const parsed = await parseBody(c, bastidorCreateBodySchema)
    if (!parsed.ok) return parsed.response

    let item: BastidorItem
    try {
      item = createBastidor({
        ...parsed.data,
        id: parsed.data.id ?? newId('bastidor'),
        brandId: owned.brand.id,
        now: now(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bastidor inválido.'
      return errorJson(c, 422, 'BASTIDOR_INVALID', message)
    }

    const saved = await deps.contentStudio.saveBastidor(item)
    return c.json({ bastidor: saved }, 201)
  })

  app.patch('/api/brands/:id/bastidores/:bastidorId/status', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const existing = await deps.contentStudio.getBastidor(
      owned.brand.id,
      c.req.param('bastidorId'),
    )
    if (!existing) {
      return errorJson(c, 404, 'BASTIDOR_NOT_FOUND', 'Bastidor não encontrado.')
    }

    const parsed = await parseBody(c, bastidorStatusBodySchema)
    if (!parsed.ok) return parsed.response

    let advanced: BastidorItem
    try {
      advanced = advanceBastidorStatus(existing, parsed.data.status, now())
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Transição de status inválida.'
      return errorJson(c, 422, 'BASTIDOR_STATUS_INVALID', message)
    }

    const saved = await deps.contentStudio.saveBastidor(advanced)
    return c.json({ bastidor: saved })
  })

  app.get('/api/brands/:id/content-pieces', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const argumentId = c.req.query('argumentId')?.trim() || undefined
    const pieces = await deps.contentStudio.listContentPieces(owned.brand.id, argumentId)
    return c.json({ pieces })
  })

  app.post('/api/brands/:id/content-pieces/adapt', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const parsed = await parseBody(c, contentPieceAdaptBodySchema)
    if (!parsed.ok) return parsed.response

    const profile = await resolveVoiceProfile(
      deps,
      owned.userId,
      owned.brand.id,
      owned.brand.forbiddenTerms,
    )

    let pieces: ContentPiece[]
    try {
      pieces = adaptArgumentToFormats({
        argumentId: parsed.data.argumentId,
        brandId: owned.brand.id,
        argument: parsed.data.argument,
        function: parsed.data.function,
        profile,
        now: now(),
        idFactory: (format) => newId(`piece_${format}`),
        sourceBastidorId: parsed.data.sourceBastidorId,
        sourcePersonaId: parsed.data.sourcePersonaId,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Adaptação inválida.'
      return errorJson(c, 422, 'CONTENT_PIECE_INVALID', message)
    }

    const saved: ContentPiece[] = []
    for (const piece of pieces) {
      saved.push(await deps.contentStudio.saveContentPiece(piece))
    }
    return c.json({ pieces: saved }, 201)
  })

  app.post('/api/brands/:id/content-pieces', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const parsed = await parseBody(c, contentPieceCreateBodySchema)
    if (!parsed.ok) return parsed.response

    const profile = await resolveVoiceProfile(
      deps,
      owned.userId,
      owned.brand.id,
      owned.brand.forbiddenTerms,
    )

    let piece: ContentPiece
    try {
      piece = createContentPiece({
        ...parsed.data,
        id: parsed.data.id ?? newId('piece'),
        brandId: owned.brand.id,
        profile,
        now: now(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Peça inválida.'
      return errorJson(c, 422, 'CONTENT_PIECE_INVALID', message)
    }

    const saved = await deps.contentStudio.saveContentPiece(contentPieceSchema.parse(piece))
    return c.json({ piece: saved }, 201)
  })
}
