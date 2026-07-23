import { randomUUID } from 'node:crypto'
import {
  apiErrorResponseSchema,
  promptCoachInputSchema,
  promptCoachOutputSchema,
} from '@forma/contracts'
import type { Context, Env, Hono } from 'hono'
import { coachPrompt } from './prompt-coach-service.js'

/**
 * Optional deps for Prompt Coach HTTP surface.
 * Wire later from app.ts — routes are not registered until then.
 */
export type PromptCoachRouteDeps = {
  /** Resolve authenticated user id; omit/return null → 401. */
  getUserId?: (c: Context) => string | null | Promise<string | null>
}

function errorJson(
  c: Context,
  status: 400 | 401 | 422,
  code: string,
  message: string,
  details?: Array<{ path: string; message: string }>,
) {
  const body = apiErrorResponseSchema.parse({
    error: {
      code,
      message,
      retryable: false,
      requestId: c.req.header('x-request-id') ?? c.get('requestId') ?? randomUUID(),
      details,
    },
  })
  return c.json(body, status)
}

/**
 * Optional HTTP entry for Prompt Coach.
 * POST /api/prompt-coach — body: promptCoachInputSchema → promptCoachOutputSchema.
 * Always returns didNotExecute: true (coach never runs the task).
 */
export function registerPromptCoachRoutes<E extends Env>(
  app: Hono<E>,
  deps: PromptCoachRouteDeps = {},
): void {
  app.post('/api/prompt-coach', async (c) => {
    if (deps.getUserId) {
      const userId = await deps.getUserId(c)
      if (!userId) {
        return errorJson(c, 401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.')
      }
    }

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return errorJson(c, 400, 'INVALID_JSON', 'Corpo JSON inválido.')
    }

    const parsed = promptCoachInputSchema.safeParse(body)
    if (!parsed.success) {
      return errorJson(
        c,
        422,
        'VALIDATION_ERROR',
        'Briefing inválido para o Prompt Coach.',
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || '(root)',
          message: issue.message,
        })),
      )
    }

    const result = coachPrompt(parsed.data)
    return c.json(promptCoachOutputSchema.parse(result), 200)
  })
}
