import type { BrandProfile, VoiceLintIssue, VoiceLintResult } from '@forma/contracts'

const CLICHE_PATTERNS: Array<{ code: string; pattern: RegExp; message: string }> = [
  {
    code: 'cliche_not_x_but_y',
    pattern: /\bn[aã]o\s+[ée]\s+.+\s*[;,]\s*[ée]\s+/i,
    message: 'Evite a fórmula “não é X, é Y”.',
  },
  {
    code: 'cliche_descubra',
    pattern: /\bdescubra\b/i,
    message: 'Evite ganchos vazios com “descubra”.',
  },
  {
    code: 'cliche_revolucionario',
    pattern: /\brevolucion[aá]ri[oa]\b/i,
    message: 'Evite superlativos vazios como “revolucionário”.',
  },
  {
    code: 'cliche_extraordinario',
    pattern: /\bextraordin[aá]ri[oa]\b/i,
    message: 'Evite superlativos vazios como “extraordinário”.',
  },
]

export function lintBrandVoice(input: {
  text: string
  profile: Pick<BrandProfile, 'forbiddenTerms'>
  cta?: string
  nextStepLegitimate?: boolean
}): VoiceLintResult {
  const issues: VoiceLintIssue[] = []
  const text = input.text.trim()
  const cta = input.cta?.trim() ?? ''
  const corpus = cta ? `${text}\n${cta}` : text

  for (const term of input.profile.forbiddenTerms) {
    const normalized = term.trim()
    if (!normalized) continue
    const pattern = new RegExp(`\\b${escapeRegExp(normalized)}\\b`, 'i')
    if (pattern.test(corpus)) {
      issues.push({
        code: 'forbidden_term',
        severity: 'error',
        message: `Termo proibido pela marca: “${normalized}”.`,
        excerpt: normalized,
      })
    }
  }

  for (const cliche of CLICHE_PATTERNS) {
    if (cliche.pattern.test(corpus)) {
      issues.push({
        code: cliche.code,
        severity: 'warning',
        message: cliche.message,
      })
    }
  }

  if (cta && input.nextStepLegitimate !== true) {
    issues.push({
      code: 'cta_without_next_step',
      severity: 'warning',
      message: 'CTA presente sem próximo passo legítimo marcado.',
      excerpt: cta.slice(0, 120),
    })
  }

  return {
    ok: issues.every((issue) => issue.severity !== 'error'),
    issues,
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
