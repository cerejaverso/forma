import {
  promptCoachInputSchema,
  promptCoachOutputSchema,
  type PromptCoachBrandVoice,
  type PromptCoachInput,
  type PromptCoachOutput,
} from '@forma/contracts'

const VAGUE_GOAL_PATTERN =
  /\b(melhorar|otimizar|engajar|viralizar|conte[uú]do|postar|fazer algo|sei l[aá]|talvez|qualquer|legal|bonito|interessante)\b/i

const AMBIGUITY_PATTERNS: Array<{ pattern: RegExp; risk: string }> = [
  {
    pattern: /\b(algo|algu[eé]m|coisa|isso|aquilo|etc\.?|bla bla)\b/i,
    risk: 'Ambiguidade: termos vagos (“algo/coisa/isso”) sem referente claro.',
  },
  {
    pattern: /\b(asap|urgente|o quanto antes)\b/i,
    risk: 'Prazo implícito sem critério mensurável — defina data ou prioridade.',
  },
  {
    pattern: /\b(v[aá]rios?|diversos?|alguns?|muitos?)\b/i,
    risk: 'Quantidade imprecisa — quantifique formatos, peças ou canais.',
  },
]

const CTA_PATTERN =
  /\b(cta|call to action|chame para|chame p\/|comente|salve|compartilhe|clique|acesse|compre|agende|inscreva|dm|link na bio|pr[oó]ximo passo)\b/i

const NEXT_STEP_PATTERN =
  /\b(pr[oó]ximo passo|next step|depois (disso|d(e|o|a))|ent[aã]o |para (comprar|agendar|falar|baixar|entrar))\b/i

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasClearGoal(goal: string | undefined, briefing: string): boolean {
  const text = (goal ?? '').trim() || briefing.trim()
  if (text.length < 24) return false
  if (VAGUE_GOAL_PATTERN.test(text) && text.length < 80) return false
  // Prefer an action + object: verb-ish start or explicit objective markers
  return (
    /\b(objetivo|meta|quero|gerar|lan[cç]ar|vender|captar|educar|converter|anunciar)\b/i.test(text)
    || text.split(/\s+/).length >= 8
  )
}

function detectCtaGaps(corpus: string): { hasCta: boolean; hasNextStep: boolean } {
  const hasCta = CTA_PATTERN.test(corpus)
  const hasNextStep = NEXT_STEP_PATTERN.test(corpus) || (
    hasCta && /\b(comente\s+\w+|link\s+na\s+bio|dm\s+aberta|acesse\s+\S+)\b/i.test(corpus)
  )
  return { hasCta, hasNextStep }
}

function voiceNotes(
  corpus: string,
  brand: PromptCoachBrandVoice | undefined,
  notes: string[],
  risks: string[],
): void {
  if (!brand) {
    notes.push('Sem BrandProfile — voz não foi validada; alinhe tom na revisão humana.')
    return
  }

  const formality = brand.voice?.formality?.trim()
  if (formality) {
    notes.push(`Voz da marca: formalidade “${formality}” — preserve no briefing melhorado.`)
  }

  const preferred = (brand.preferredTerms ?? []).map((t) => t.trim()).filter(Boolean)
  if (preferred.length) {
    const missing = preferred.filter((term) => {
      const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i')
      return !pattern.test(corpus)
    })
    if (missing.length) {
      notes.push(
        `Termos preferidos ainda ausentes no briefing: ${missing.slice(0, 6).join(', ')}.`,
      )
    } else {
      notes.push('Termos preferidos da marca já aparecem no briefing.')
    }
  }

  const forbidden = (brand.forbiddenTerms ?? []).map((t) => t.trim()).filter(Boolean)
  for (const term of forbidden) {
    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i')
    if (pattern.test(corpus)) {
      risks.push(`Voz: termo proibido pela marca presente no briefing (“${term}”).`)
    }
  }

  if (brand.synthesis?.trim()) {
    notes.push('Use a síntese do perfil como norte de posicionamento, sem inventar prova.')
  }
}

function buildImprovedBrief(input: PromptCoachInput): string {
  const goal = input.goal?.trim()
  const briefing = input.briefing.trim()
  const constraints = (input.constraints ?? []).map((c) => c.trim()).filter(Boolean)
  const voice = input.brandProfile?.voice

  const sections: string[] = []

  sections.push('## Objetivo')
  if (goal) {
    sections.push(goal)
  } else if (hasClearGoal(undefined, briefing)) {
    sections.push(briefing.split(/\n+/).find((line) => line.trim())?.trim() || briefing)
  } else {
    sections.push(
      '[Definir objetivo mensurável: o que deve acontecer e para quem — ex.: captar leads X com peça Y.]',
    )
  }

  sections.push('')
  sections.push('## Briefing refinado')
  sections.push(briefing)

  sections.push('')
  sections.push('## CTA e próximo passo')
  const { hasCta, hasNextStep } = detectCtaGaps(`${goal ?? ''}\n${briefing}`)
  if (hasCta && hasNextStep) {
    sections.push('Manter CTA existente e deixar o próximo passo explícito na peça final.')
  } else if (hasCta) {
    sections.push(
      'Há indício de CTA — completar com próximo passo legítimo (o que a pessoa faz depois do clique/comentário).',
    )
  } else {
    sections.push(
      '[Adicionar CTA + próximo passo legítimo — ex.: “Comente QUIZ” → DM com link do diagnóstico.]',
    )
  }

  if (constraints.length) {
    sections.push('')
    sections.push('## Restrições')
    for (const item of constraints) {
      sections.push(`- ${item}`)
    }
  }

  if (voice?.formality || voice?.rhythm || voice?.contextLevel) {
    sections.push('')
    sections.push('## Voz (BrandProfile)')
    if (voice.formality) sections.push(`- Formalidade: ${voice.formality}`)
    if (voice.rhythm) sections.push(`- Ritmo: ${voice.rhythm}`)
    if (voice.contextLevel) sections.push(`- Contexto: ${voice.contextLevel}`)
  }

  sections.push('')
  sections.push('## Escopo do coach')
  sections.push(
    'Este output apenas melhora o briefing. Nenhuma geração, publicação ou execução foi disparada.',
  )

  return sections.join('\n')
}

/**
 * Prompt Coach (Wave 3): light heuristic briefing refiner for internal pipelines.
 * Prefer `coachCreativeDirection` for campaign creatives — this never executes generation.
 */
export function coachPrompt(raw: PromptCoachInput): PromptCoachOutput {
  const input = promptCoachInputSchema.parse(raw)
  const coachingNotes: string[] = []
  const risks: string[] = []

  const corpus = [input.goal, input.briefing, ...(input.constraints ?? [])]
    .filter(Boolean)
    .join('\n')

  if (hasClearGoal(input.goal, input.briefing)) {
    coachingNotes.push('Objetivo com clareza suficiente para orientar a peça.')
  } else {
    risks.push('Objetivo pouco claro — falta ação concreta, público ou resultado desejado.')
    coachingNotes.push('Esclareça o objetivo em uma frase: verbo + público + resultado.')
  }

  const { hasCta, hasNextStep } = detectCtaGaps(corpus)
  if (!hasCta) {
    risks.push('CTA ausente ou implícito demais.')
    coachingNotes.push('Inclua um CTA explícito com verbo de ação.')
  } else if (!hasNextStep) {
    risks.push('CTA sem próximo passo claro depois da ação.')
    coachingNotes.push('Amarre o CTA a um próximo passo legítimo (o que acontece após clicar/comentar).')
  } else {
    coachingNotes.push('CTA com indício de próximo passo — bom para conversão.')
  }

  for (const item of AMBIGUITY_PATTERNS) {
    if (item.pattern.test(corpus)) {
      risks.push(item.risk)
    }
  }

  if ((input.constraints ?? []).length === 0) {
    coachingNotes.push('Nenhuma restrição explícita — considere prazo, canal, tom e o que não fazer.')
  } else {
    coachingNotes.push(`${input.constraints!.length} restrição(ões) preservada(s) no brief melhorado.`)
  }

  voiceNotes(corpus, input.brandProfile, coachingNotes, risks)

  coachingNotes.push('Prompt Coach não executa a tarefa — apenas devolve briefing melhorado.')

  const output: PromptCoachOutput = {
    improvedBrief: buildImprovedBrief(input),
    coachingNotes,
    risks,
    didNotExecute: true,
  }

  return promptCoachOutputSchema.parse(output)
}
