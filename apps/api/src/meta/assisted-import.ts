import {
  competitorAdSnapshotSchema,
  type CompetitorAdSnapshot,
} from '@forma/contracts'
import { resolveAdLibraryCoverage } from './coverage-policy.js'

/**
 * Accepts common Ad Library share links (www / m / web, query order variants).
 * Captures numeric `id=` — never scrapes the page.
 */
const AD_LIBRARY_ID =
  /(?:^|[?&#])id=(\d{5,})/i

const AD_LIBRARY_HOST =
  /^(?:https?:\/\/)?(?:www\.|m\.|web\.)?facebook\.com\/ads\/library\/?/i

export type AssistedImportJson = {
  bodies?: string[]
  platforms?: string[]
  pageId?: string
  adArchiveId?: string
  deliveryStart?: string
  deliveryStop?: string | null
  active?: boolean
  notes?: string
  snapshotUrl?: string
}

export type AssistedImportInput = {
  brandId: string
  competitorName: string
  country: string
  now: string
  id: string
  url?: string
  json?: AssistedImportJson
}

export type ParsedAdLibraryUrl = {
  adArchiveId: string
  snapshotUrl: string
}

export function parseAdLibraryUrl(rawUrl: string): ParsedAdLibraryUrl {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new Error('URL da Ad Library vazia.')
  }

  let normalized = trimmed
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`
  }

  let parsed: URL
  try {
    parsed = new URL(normalized)
  } catch {
    throw new Error('URL da Ad Library inválida. Use o link com parâmetro id=.')
  }

  const hostPath = `${parsed.hostname}${parsed.pathname}`
  if (!AD_LIBRARY_HOST.test(hostPath) && !AD_LIBRARY_HOST.test(normalized)) {
    // Fallback: still require facebook.com/ads/library + id=
    if (!/facebook\.com\/ads\/library/i.test(normalized)) {
      throw new Error('URL da Ad Library inválida. Use o link com parâmetro id=.')
    }
  }

  const idFromSearch = parsed.searchParams.get('id')
  const idMatch = idFromSearch && /^\d{5,}$/.test(idFromSearch)
    ? idFromSearch
    : AD_LIBRARY_ID.exec(`${parsed.search}${parsed.hash}`)?.[1]

  if (!idMatch) {
    throw new Error('URL da Ad Library inválida. Use o link com parâmetro id=.')
  }

  return {
    adArchiveId: idMatch,
    snapshotUrl: normalized,
  }
}

/**
 * Normalizes URL or minimal JSON into CompetitorAdSnapshot.
 * Always tags source as assisted_import (never ads_archive_api).
 */
export function importAssistedCompetitorAd(input: AssistedImportInput): CompetitorAdSnapshot {
  const coverage = resolveAdLibraryCoverage(input.country)
  let adArchiveId: string | undefined
  let snapshotUrl: string | undefined

  if (input.url) {
    const parsed = parseAdLibraryUrl(input.url)
    adArchiveId = parsed.adArchiveId
    snapshotUrl = parsed.snapshotUrl
  }

  if (input.json?.adArchiveId) {
    const fromJson = input.json.adArchiveId.trim()
    if (!/^\d{5,}$/.test(fromJson)) {
      throw new Error('adArchiveId no JSON deve ser numérico.')
    }
    adArchiveId = adArchiveId ?? fromJson
  }

  if (input.json?.snapshotUrl) {
    snapshotUrl = snapshotUrl ?? input.json.snapshotUrl.trim()
  }

  const bodies = (input.json?.bodies ?? [])
    .map((body) => body.trim())
    .filter(Boolean)

  if (!adArchiveId && bodies.length === 0) {
    throw new Error('Informe uma URL válida ou JSON com bodies.')
  }

  return competitorAdSnapshotSchema.parse({
    id: input.id,
    brandId: input.brandId,
    competitorName: input.competitorName,
    pageId: input.json?.pageId,
    source: 'assisted_import',
    coverage,
    adArchiveId,
    snapshotUrl,
    bodies: bodies.length ? bodies : [`Anúncio importado ${adArchiveId}`],
    platforms: input.json?.platforms ?? [],
    deliveryStart: input.json?.deliveryStart,
    deliveryStop: input.json?.deliveryStop ?? null,
    active: input.json?.active ?? true,
    importedAt: input.now,
    notes: input.json?.notes,
  })
}
