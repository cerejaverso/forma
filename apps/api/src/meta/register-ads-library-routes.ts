import { randomUUID } from 'node:crypto'
import {
  apiErrorResponseSchema,
  competitorAdSnapshotSchema,
} from '@forma/contracts'
import type { Context, Env, Hono } from 'hono'
import { z } from 'zod'
import type { AdsLibraryClient } from './ads-library-client.js'
import { searchAndImportAdsLibrary } from './ads-library-search.js'
import type { CompetitorAdsRepository } from './competitor-ads-repository.js'

const adsLibrarySearchBodySchema = z.object({
  pageIds: z.array(z.string().trim().min(1).max(64)).min(1).max(25),
  countries: z.array(z.string().trim().min(2).max(8)).min(1).max(20),
  competitorName: z.string().trim().min(1).max(200),
}).strict()

/**
 * Deps for registerAdsLibraryRoutes.
 * Wire from CreateAppOptions: `adsLibraryClient?` (+ competitorAdsRepository / brand + token resolvers).
 */
export type AdsLibraryRoutesDeps = {
  adsLibraryClient?: AdsLibraryClient
  competitorAdsRepository?: CompetitorAdsRepository
  getUserId: (c: Context) => string | null | Promise<string | null>
  getBrandForUser: (userId: string, brandId: string) => Promise<{ id: string } | null>
  getAccessToken: (input: { brandId: string; userId: string }) => Promise<string | null>
  now?: () => string
  idFactory?: (index: number) => string
}

function errorJson(
  c: Context,
  status: 400 | 401 | 403 | 404 | 422 | 503,
  code: string,
  message: string,
  details?: Array<{ path: string; message: string }>,
) {
  const body = apiErrorResponseSchema.parse({
    error: {
      code,
      message,
      retryable: false,
      requestId: c.req.header('x-request-id') ?? randomUUID(),
      details,
    },
  })
  return c.json(body, status)
}

/**
 * POST /api/brands/:id/meta/competitor-ads/ads-library/search
 * Body: { pageIds, countries, competitorName }. 503 when adsLibraryClient missing.
 */
export function registerAdsLibraryRoutes<E extends Env>(
  app: Hono<E>,
  deps: AdsLibraryRoutesDeps,
): void {
  app.post('/api/brands/:id/meta/competitor-ads/ads-library/search', async (c) => {
    if (!deps.adsLibraryClient) {
      return errorJson(
        c,
        503,
        'ADS_LIBRARY_CLIENT_NOT_CONFIGURED',
        'Cliente Ad Library não está configurado.',
      )
    }
    if (!deps.competitorAdsRepository) {
      return errorJson(
        c,
        503,
        'DATABASE_NOT_CONFIGURED',
        'O banco não está configurado.',
      )
    }

    const userId = await deps.getUserId(c)
    if (!userId) {
      return errorJson(c, 401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.')
    }

    const brandId = c.req.param('id')
    const brand = await deps.getBrandForUser(userId, brandId)
    if (!brand) {
      return errorJson(c, 404, 'BRAND_NOT_FOUND', 'Marca não encontrada.')
    }

    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      return errorJson(c, 400, 'INVALID_JSON', 'Envie um corpo JSON válido.')
    }

    const parsed = adsLibrarySearchBodySchema.safeParse(raw)
    if (!parsed.success) {
      return errorJson(c, 400, 'VALIDATION_ERROR', 'Revise os dados enviados.', parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })))
    }

    const accessToken = await deps.getAccessToken({ brandId: brand.id, userId })
    if (!accessToken) {
      return errorJson(
        c,
        403,
        'META_TOKEN_MISSING',
        'Token Meta ausente. Reconecte a conta.',
      )
    }

    const now = deps.now?.() ?? new Date().toISOString()
    const idFactory = deps.idFactory
      ?? ((index: number) => `cad_${randomUUID().replaceAll('-', '').slice(0, 24)}_${index}`)

    try {
      const result = await searchAndImportAdsLibrary({
        client: deps.adsLibraryClient,
        repository: deps.competitorAdsRepository,
        brandId: brand.id,
        competitorName: parsed.data.competitorName,
        pageIds: parsed.data.pageIds,
        countries: parsed.data.countries,
        accessToken,
        now,
        idFactory,
      })

      return c.json({
        ads: result.ads.map((ad) => competitorAdSnapshotSchema.parse(ad)),
        imported: result.imported,
      })
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'Falha na busca da Ad Library.'
      return errorJson(c, 422, 'ADS_LIBRARY_SEARCH_FAILED', message)
    }
  })
}
