import type { AdLibraryCoverage } from '@forma/contracts'

/** EU + UK markets with stronger commercial Ad Library API coverage (DSA). */
const EU_COMMERCIAL = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU',
  'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES',
  'SE', 'GB', 'UK',
])

/** Markets where commercial ads_archive via API is weak; prefer assisted import. */
const ASSISTED_RECOMMENDED = new Set([
  'BR', 'US', 'CA', 'AU', 'MX', 'AR', 'CL', 'CO', 'PE',
])

/**
 * BR-first product policy: never claim full commercial API coverage outside EU/UK.
 * Returns one of: eu_commercial | political_issue | assisted_recommended | unsupported.
 */
export function resolveAdLibraryCoverage(countryCode: string): AdLibraryCoverage {
  const code = normalizeCountryCode(countryCode)
  if (!code) return 'unsupported'
  if (ASSISTED_RECOMMENDED.has(code)) return 'assisted_recommended'
  if (EU_COMMERCIAL.has(code)) return 'eu_commercial'
  // Most other regions: political/issue archive may exist; commercial better via assisted.
  return 'political_issue'
}

export function normalizeCountryCode(countryCode: string): string {
  return countryCode.trim().toUpperCase()
}

export function isEuCommercialCoverage(countryCode: string): boolean {
  return resolveAdLibraryCoverage(countryCode) === 'eu_commercial'
}

export function coverageBadgeLabel(coverage: AdLibraryCoverage): string {
  switch (coverage) {
    case 'eu_commercial':
      return 'Transparência pública (UE/UK)'
    case 'political_issue':
      return 'Arquivo político/issue (API)'
    case 'assisted_recommended':
      return 'Importação assistida recomendada'
    case 'unsupported':
      return 'Cobertura indisponível'
  }
}

/** Honest UI hint — never implies exact competitor spend. */
export function coverageHonestCopy(coverage: AdLibraryCoverage): string {
  switch (coverage) {
    case 'eu_commercial':
      return 'Dados públicos de transparência (UE/UK). Não inclui gasto exato do concorrente.'
    case 'political_issue':
      return 'Arquivo político/issue via API. Cobertura comercial limitada.'
    case 'assisted_recommended':
      return 'Cobertura limitada via API; use importação assistida.'
    case 'unsupported':
      return 'Região sem cobertura de Ad Library para este fluxo.'
  }
}
