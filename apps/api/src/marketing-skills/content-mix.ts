import {
  contentMixSnapshotSchema,
  type ContentMixPillar,
  type ContentMixSnapshot,
  type ContentPiece,
  type EditorialSlot,
} from '@forma/contracts'

const DEFAULT_TARGETS = { brand: 34, edu: 33, community: 33 }

export function computeContentMixSnapshot(input: {
  brandId: string
  windowDays?: number
  slots?: EditorialSlot[]
  pieces?: ContentPiece[]
  targets?: { brand: number; edu: number; community: number }
}): ContentMixSnapshot {
  const windowDays = input.windowDays ?? 30
  const targets = input.targets ?? DEFAULT_TARGETS
  const counts: Record<ContentMixPillar, number> = { brand: 0, edu: 0, community: 0 }

  const cutoff = Date.now() - windowDays * 86_400_000

  for (const slot of input.slots ?? []) {
    const t = Date.parse(`${slot.date}T00:00:00.000Z`)
    if (!Number.isFinite(t) || t < cutoff) continue
    if (slot.status === 'skipped') continue
    counts[slot.mixPillar] += 1
  }

  // Pieces without a matching slot still count toward mix if tagged.
  for (const piece of input.pieces ?? []) {
    if (!piece.mixPillar) continue
    const t = Date.parse(piece.createdAt)
    if (!Number.isFinite(t) || t < cutoff) continue
    counts[piece.mixPillar] += 1
  }

  const total = counts.brand + counts.edu + counts.community
  const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 1000) / 10)

  const actual = {
    brand: pct(counts.brand),
    edu: pct(counts.edu),
    community: pct(counts.community),
    total,
  }

  const gaps = (['brand', 'edu', 'community'] as const)
    .map((mixPillar) => {
      const deltaPercent = Math.round((targets[mixPillar] - actual[mixPillar]) * 10) / 10
      if (deltaPercent <= 5) return null
      const labels = { brand: 'marca', edu: 'educação', community: 'comunidade' }
      return {
        mixPillar,
        deltaPercent,
        suggestion: `Gere ~${Math.ceil(deltaPercent / 10)} peça(s) de ${labels[mixPillar]} esta semana.`,
      }
    })
    .filter((g): g is NonNullable<typeof g> => Boolean(g))

  return contentMixSnapshotSchema.parse({
    brandId: input.brandId,
    windowDays,
    targets,
    actual,
    gaps,
  })
}

export function buildGridPreview(input: {
  brandId: string
  slots: EditorialSlot[]
  pieces: ContentPiece[]
  notes?: string
}) {
  const feedSlots = input.slots
    .filter((s) => s.format === 'feed_static' || s.format === 'carousel')
    .filter((s) => s.status !== 'skipped')
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 9)

  if (feedSlots.length) {
    return {
      brandId: input.brandId,
      items: feedSlots.map((slot) => ({
        slotId: slot.id,
        pieceId: slot.pieceId,
        title: slot.title,
        mixPillar: slot.mixPillar,
        format: slot.format,
        visualHint: slot.angle,
      })),
      notes: input.notes,
    }
  }

  const pieces = input.pieces
    .filter((p) => p.format === 'feed_static' || p.format === 'carousel')
    .slice(-9)
    .reverse()

  return {
    brandId: input.brandId,
    items: pieces.map((piece) => ({
      pieceId: piece.id,
      title: piece.title,
      mixPillar: piece.mixPillar ?? 'brand',
      format: piece.format,
      visualHint: piece.visualDirection,
    })),
    notes: input.notes ?? 'Grid montado a partir das peças recentes do Content Studio.',
  }
}
