import { randomUUID } from 'node:crypto'
import {
  igAuditDraftSchema,
  igAuditStatusSchema,
  type IgAudit,
} from '@forma/contracts'
import type { Context, Env, Hono } from 'hono'
import type { ZodType } from 'zod'
import type { DomainRepository } from '../domain-repository.js'
import { createIgAudit, updateIgAudit } from './ig-audit-service.js'
import type { IgAuditRepository } from './ig-audit-repository.js'

export type IgAuditRouteDeps = {
  repository: Pick<DomainRepository, 'getBrand'>
  igAudits: IgAuditRepository
  /** Resolve authenticated user id (e.g. currentSession(c).user.id). */
  getUserId: (c: Context) => string
  now?: () => string
}

const createBodySchema = igAuditDraftSchema
const updateBodySchema = igAuditDraftSchema.omit({ id: true }).strict()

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

function newId() {
  return `igaudit_${randomUUID().replaceAll('-', '').slice(0, 20)}`
}

/**
 * Registers IG audit HTTP routes under `/api/brands/:id/ig-audits`.
 * Does not wire auth middleware — caller provides `getUserId` and ownership uses `repository.getBrand`.
 */
export function registerIgAuditRoutes<E extends Env>(
  app: Hono<E>,
  deps: IgAuditRouteDeps,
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

  app.get('/api/brands/:id/ig-audits', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const statusParam = c.req.query('status')
    let status: IgAudit['status'] | undefined
    if (statusParam) {
      const parsed = igAuditStatusSchema.safeParse(statusParam)
      if (!parsed.success) {
        return errorJson(c, 400, 'VALIDATION_ERROR', 'status inválido.')
      }
      status = parsed.data
    }

    const audits = await deps.igAudits.list(owned.brand.id, status)
    return c.json({ audits })
  })

  app.post('/api/brands/:id/ig-audits', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const parsed = await parseBody(c, createBodySchema)
    if (!parsed.ok) return parsed.response

    let audit: IgAudit
    try {
      audit = createIgAudit({
        ...parsed.data,
        id: parsed.data.id ?? newId(),
        brandId: owned.brand.id,
        now: now(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Auditoria inválida.'
      return errorJson(c, 422, 'IG_AUDIT_INVALID', message)
    }

    const saved = await deps.igAudits.save(audit)
    return c.json({ audit: saved }, 201)
  })

  app.get('/api/brands/:id/ig-audits/:auditId', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const audit = await deps.igAudits.get(owned.brand.id, c.req.param('auditId'))
    if (!audit) {
      return errorJson(c, 404, 'IG_AUDIT_NOT_FOUND', 'Auditoria não encontrada.')
    }
    return c.json({ audit })
  })

  app.patch('/api/brands/:id/ig-audits/:auditId', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const existing = await deps.igAudits.get(owned.brand.id, c.req.param('auditId'))
    if (!existing) {
      return errorJson(c, 404, 'IG_AUDIT_NOT_FOUND', 'Auditoria não encontrada.')
    }

    const parsed = await parseBody(c, updateBodySchema)
    if (!parsed.ok) return parsed.response

    let audit: IgAudit
    try {
      audit = updateIgAudit({
        existing,
        patch: parsed.data,
        now: now(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Auditoria inválida.'
      return errorJson(c, 422, 'IG_AUDIT_INVALID', message)
    }

    const saved = await deps.igAudits.save(audit)
    return c.json({ audit: saved })
  })

  app.delete('/api/brands/:id/ig-audits/:auditId', async (c) => {
    const owned = await requireBrand(c)
    if ('error' in owned) return owned.error

    const deleted = await deps.igAudits.delete(owned.brand.id, c.req.param('auditId'))
    if (!deleted) {
      return errorJson(c, 404, 'IG_AUDIT_NOT_FOUND', 'Auditoria não encontrada.')
    }
    return c.json({ ok: true })
  })
}
