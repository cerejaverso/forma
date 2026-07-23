import {
  IG_AUDIT_DIMENSIONS,
  igAuditSchema,
  type IgAudit,
  type IgAuditDraft,
  type IgAuditScoreItem,
  type IgAuditStatus,
} from '@forma/contracts'

export function computeOverallScore(scores: IgAuditScoreItem[]): number | null {
  if (scores.length === 0) return null
  const sum = scores.reduce((acc, item) => acc + item.score, 0)
  return Math.round((sum / scores.length) * 10) / 10
}

function assertNoDuplicateDimensions(scores: IgAuditScoreItem[]) {
  const seen = new Set<string>()
  for (const item of scores) {
    if (seen.has(item.dimension)) {
      throw new Error(`Dimensão duplicada: ${item.dimension}.`)
    }
    seen.add(item.dimension)
  }
}

function assertCompletedChecklist(scores: IgAuditScoreItem[]) {
  const present = new Set(scores.map((item) => item.dimension))
  const missing = IG_AUDIT_DIMENSIONS.filter((dimension) => !present.has(dimension))
  if (missing.length > 0) {
    throw new Error(`Auditoria completed exige scores em: ${missing.join(', ')}.`)
  }
}

export type CreateIgAuditInput = IgAuditDraft & {
  id: string
  brandId: string
  now: string
}

export function createIgAudit(input: CreateIgAuditInput): IgAudit {
  const scores = input.scores ?? []
  assertNoDuplicateDimensions(scores)

  const status: IgAuditStatus = input.status ?? 'draft'
  if (status === 'completed') {
    assertCompletedChecklist(scores)
  }

  return igAuditSchema.parse({
    id: input.id,
    brandId: input.brandId,
    status,
    scores,
    notes: input.notes,
    handle: input.handle,
    overallScore: computeOverallScore(scores),
    createdAt: input.now,
    updatedAt: input.now,
    ...(status === 'completed' ? { completedAt: input.now } : {}),
  })
}

export type UpdateIgAuditInput = {
  existing: IgAudit
  patch: Omit<IgAuditDraft, 'id'>
  now: string
}

export function updateIgAudit(input: UpdateIgAuditInput): IgAudit {
  const { existing, patch, now } = input
  const scores = patch.scores ?? existing.scores
  assertNoDuplicateDimensions(scores)

  const status: IgAuditStatus = patch.status ?? existing.status
  if (status === 'completed') {
    assertCompletedChecklist(scores)
  }

  const completedAt =
    status === 'completed'
      ? (existing.completedAt ?? now)
      : undefined

  return igAuditSchema.parse({
    id: existing.id,
    brandId: existing.brandId,
    status,
    scores,
    notes: patch.notes !== undefined ? patch.notes : existing.notes,
    handle: patch.handle !== undefined ? patch.handle : existing.handle,
    overallScore: computeOverallScore(scores),
    createdAt: existing.createdAt,
    updatedAt: now,
    ...(completedAt ? { completedAt } : {}),
  })
}
