import {
  scaleSignalSchema,
  type CompetitorAdSnapshot,
  type ScaleSignal,
} from '@forma/contracts'

const LONG_RUNNING_DAYS = 14

/**
 * Proxy scale signals from public/assisted snapshots.
 * Always confidence: proxy — never confirmed_spend, never ROAS claims.
 */
export function computeScaleSignals(
  ads: CompetitorAdSnapshot[],
  now = new Date(),
): ScaleSignal[] {
  const signals: ScaleSignal[] = []
  const active = ads.filter((ad) => ad.active)

  signals.push(scaleSignalSchema.parse({
    kind: 'active_ad_count',
    label: 'Anúncios ativos observados',
    value: active.length,
    confidence: 'proxy',
    explanation:
      'Contagem de criativos ativos na amostra. É um sinal de presença, não gasto confirmado.',
  }))

  const longRunning = active.filter((ad) => {
    if (!ad.deliveryStart) return false
    const start = Date.parse(ad.deliveryStart)
    if (!Number.isFinite(start)) return false
    const days = (now.getTime() - start) / (1000 * 60 * 60 * 24)
    return days >= LONG_RUNNING_DAYS
  }).length

  signals.push(scaleSignalSchema.parse({
    kind: 'long_running',
    label: 'Anúncios ativos há 14+ dias',
    value: longRunning,
    confidence: 'proxy',
    explanation:
      'Duração longa pode indicar criativo sustentado. Não implica retorno pago confirmado nem eficiência.',
  }))

  const bodies = new Set(
    ads.flatMap((ad) =>
      ad.bodies
        .map((body) => body.trim().toLocaleLowerCase('pt-BR'))
        .filter(Boolean),
    ),
  )
  signals.push(scaleSignalSchema.parse({
    kind: 'creative_variants',
    label: 'Variações de copy na amostra',
    value: bodies.size,
    confidence: 'proxy',
    explanation:
      'Diversidade de textos observados. Proxy de teste criativo, sem métricas de performance.',
  }))

  assertHonestScaleCopy(signals)
  return signals
}

/** Forbidden competitor performance claims in user-facing scale copy. */
const DISHONEST_SCALE_COPY =
  /\b(roas|gasto\s+exato|escala\s+confirmada|confirmed[_\s-]?spend)\b/i

export function scaleSignalsMentionRoas(signals: ScaleSignal[]): boolean {
  return signals.some((signal) =>
    /\broas\b/i.test(`${signal.label} ${signal.explanation}`),
  )
}

export function scaleSignalsHaveDishonestCopy(signals: ScaleSignal[]): boolean {
  return signals.some((signal) =>
    DISHONEST_SCALE_COPY.test(`${signal.label} ${signal.explanation}`),
  )
}

function assertHonestScaleCopy(signals: ScaleSignal[]): void {
  if (scaleSignalsHaveDishonestCopy(signals)) {
    throw new Error(
      'Scale signals must stay proxy-honest (no ROAS / exact spend / confirmed scale).',
    )
  }
  if (!signals.every((signal) => signal.confidence === 'proxy')) {
    throw new Error('Scale signals confidence must be proxy.')
  }
}
