/**
 * Soft Prompt Coach warnings for Image Studio (client-side).
 * Never blocks generation — surfaces risks/notes for the marketer to review.
 */

export type PromptCoachBrandHints = {
  voice?: string
  preferredTerms?: string[]
  forbiddenTerms?: string[]
}

export type PromptSoftWarning = {
  kind: 'risk' | 'note'
  message: string
}

const VAGUE_PATTERN =
  /\b(melhorar|otimizar|engajar|viralizar|algo|coisa|legal|bonito|interessante|qualquer)\b/i

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Returns soft warnings for a free-form image prompt given optional brand hints.
 */
export function softWarnImagePrompt(
  prompt: string,
  brand?: PromptCoachBrandHints | null,
): PromptSoftWarning[] {
  const text = prompt.trim()
  if (!text) return []

  const warnings: PromptSoftWarning[] = []

  if (text.length < 24 || (VAGUE_PATTERN.test(text) && text.length < 80)) {
    warnings.push({
      kind: 'note',
      message: 'Prompt curto ou vago — descreva sujeito, ação e contexto com mais concreto.',
    })
  }

  if (!brand) {
    warnings.push({
      kind: 'note',
      message: 'Sem marca ativa — voz e termos proibidos não foram checados.',
    })
    return warnings.slice(0, 6)
  }

  const forbidden = (brand.forbiddenTerms ?? []).map((t) => t.trim()).filter(Boolean)
  for (const term of forbidden) {
    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i')
    if (pattern.test(text)) {
      warnings.push({
        kind: 'risk',
        message: `Termo proibido da marca no prompt: “${term}”.`,
      })
    }
  }

  const preferred = (brand.preferredTerms ?? []).map((t) => t.trim()).filter(Boolean)
  if (preferred.length) {
    const missing = preferred.filter((term) => {
      const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i')
      return !pattern.test(text)
    })
    if (missing.length === preferred.length) {
      warnings.push({
        kind: 'note',
        message: `Nenhum termo preferido aparece ainda (ex.: ${preferred.slice(0, 3).join(', ')}).`,
      })
    }
  }

  const voice = brand.voice?.trim()
  if (voice && text.length >= 24) {
    warnings.push({
      kind: 'note',
      message: `Lembrete de voz: preserve “${voice.slice(0, 80)}${voice.length > 80 ? '…' : ''}”.`,
    })
  }

  return warnings.slice(0, 6)
}
