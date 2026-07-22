import type { BrandProfile, BrandProfileDraft } from '@forma/contracts'

export const NOW = '2026-07-22T15:00:00.000Z'

export function minimalDraft(overrides: Partial<BrandProfileDraft> = {}): BrandProfileDraft {
  return {
    brandId: 'brand_1',
    synthesis: 'Estúdio de cerâmica autoral para mesas cotidianas.',
    business: {
      offer: 'Peças de cerâmica sob encomenda',
      audience: 'Pessoas que montam casa com intenção',
      stage: 'validação',
    },
    voice: {
      formality: 'próxima',
      rhythm: 'frases médias, orais',
      contextLevel: 'explica o porquê sem didatismo excessivo',
      vocabulary: ['esmalte', 'torno', 'mesa'],
      colloquialisms: ['na real'],
    },
    preferredTerms: ['feito à mão'],
    forbiddenTerms: ['luxo acessível', 'revolucionário'],
    exposureLimits: ['não expor clientes sem autorização'],
    evidenceSamples: [
      {
        id: 'ev1',
        kind: 'caption',
        text: 'Esse esmalte quebrou três vezes até eu aceitar o acaso.',
        patternsObserved: ['processo', 'vulnerabilidade técnica'],
        evidence: 'fact',
      },
      {
        id: 'ev2',
        kind: 'bio',
        text: 'Cerâmica para o dia a dia. Pedidos sob encomenda.',
        patternsObserved: ['direta', 'sem hype'],
        evidence: 'fact',
      },
    ],
    soundsLike: [{
      example: 'O prato só ficou bom depois que eu parei de forçar o acabamento.',
      why: 'Processo real, sem marketing de perfeição.',
    }],
    doesNotSoundLike: [{
      example: 'Descubra o luxo acessível revolucionário da sua casa.',
      why: 'Hype genérico e termos proibidos.',
    }],
    ...overrides,
  }
}

export function asProfile(partial: BrandProfile): BrandProfile {
  return partial
}
