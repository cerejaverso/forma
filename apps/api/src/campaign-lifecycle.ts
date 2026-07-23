import {
  formaCampaignLifecycleSchema,
  type FormaCampaignLifecycle,
} from '@forma/contracts'

export const FORMA_CAMPAIGN_LIFECYCLE_ORDER = [
  'draft',
  'exported',
  'published',
  'measured',
] as const satisfies readonly FormaCampaignLifecycle[]

export type CampaignLifecycleTransitionResult =
  | { ok: true }
  | { ok: false; code: string; message: string }

function lifecycleIndex(status: FormaCampaignLifecycle): number {
  return FORMA_CAMPAIGN_LIFECYCLE_ORDER.indexOf(status)
}

/** Next status in the Forma pipeline, or null when already measured. */
export function nextCampaignLifecycle(
  status: FormaCampaignLifecycle,
): FormaCampaignLifecycle | null {
  const index = lifecycleIndex(status)
  if (index < 0 || index >= FORMA_CAMPAIGN_LIFECYCLE_ORDER.length - 1) return null
  return FORMA_CAMPAIGN_LIFECYCLE_ORDER[index + 1] ?? null
}

/**
 * Asserts a Wave 3 lifecycle advance: only one step forward
 * (`draft → exported → published → measured`). Same state, skip, or regress = fail.
 */
export function assertCampaignLifecycleTransition(
  from: FormaCampaignLifecycle,
  to: FormaCampaignLifecycle,
): CampaignLifecycleTransitionResult {
  const fromParsed = formaCampaignLifecycleSchema.safeParse(from)
  const toParsed = formaCampaignLifecycleSchema.safeParse(to)
  if (!fromParsed.success || !toParsed.success) {
    return {
      ok: false,
      code: 'campaign_lifecycle_invalid_status',
      message: 'Status de ciclo Forma inválido. Use draft | exported | published | measured.',
    }
  }

  if (from === to) {
    return {
      ok: false,
      code: 'campaign_lifecycle_noop',
      message: `Ciclo já está em ${from}; não há avanço.`,
    }
  }

  const expected = nextCampaignLifecycle(from)
  if (!expected) {
    return {
      ok: false,
      code: 'campaign_lifecycle_terminal',
      message: 'Campanha já está em measured; não há próximo status no ciclo Forma.',
    }
  }

  if (to !== expected) {
    const fromIndex = lifecycleIndex(from)
    const toIndex = lifecycleIndex(to)
    if (toIndex < fromIndex) {
      return {
        ok: false,
        code: 'campaign_lifecycle_regress',
        message: `Não é possível regredir o ciclo de ${from} para ${to}.`,
      }
    }
    return {
      ok: false,
      code: 'campaign_lifecycle_skip',
      message: `Avanço inválido de ${from} para ${to}. Próximo status permitido: ${expected}.`,
    }
  }

  return { ok: true }
}
