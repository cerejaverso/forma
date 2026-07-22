import {
  META_CONNECT_V1_SCOPES,
  metaForbiddenScopeSchema,
  type MetaConnectScope,
  type MetaForbiddenScope,
} from '@forma/contracts'

/** Exact read-only scopes for Forma Meta Connect v1. */
export const META_CONNECT_DEFAULT_SCOPES: MetaConnectScope[] = [...META_CONNECT_V1_SCOPES]

const ALLOWED = new Set<string>(META_CONNECT_V1_SCOPES)

/**
 * Validates and normalizes requested scopes for Meta Connect v1.
 * Rejects ads_management and publish permissions; rejects unknown scopes.
 */
export function assertReadOnlyScopes(scopes: string[]): MetaConnectScope[] {
  if (!Array.isArray(scopes) || scopes.length === 0) {
    throw new Error('Informe ao menos um escopo Meta Connect v1.')
  }

  const forbidden: MetaForbiddenScope[] = []
  for (const scope of scopes) {
    const parsed = metaForbiddenScopeSchema.safeParse(scope)
    if (parsed.success) forbidden.push(parsed.data)
  }
  if (forbidden.length) {
    throw new Error(`Escopos proibidos no Meta Connect v1: ${[...new Set(forbidden)].join(', ')}`)
  }

  const unknown = scopes.filter((scope) => !ALLOWED.has(scope))
  if (unknown.length) {
    throw new Error(`Escopos não suportados no v1: ${[...new Set(unknown)].join(', ')}`)
  }

  // Deduplicate while preserving first-seen order.
  const seen = new Set<string>()
  const normalized: MetaConnectScope[] = []
  for (const scope of scopes) {
    if (seen.has(scope)) continue
    seen.add(scope)
    normalized.push(scope as MetaConnectScope)
  }
  return normalized
}

export function isMetaConnectV1Scope(scope: string): scope is MetaConnectScope {
  return ALLOWED.has(scope)
}

export function isForbiddenMetaScope(scope: string): scope is MetaForbiddenScope {
  return metaForbiddenScopeSchema.safeParse(scope).success
}
