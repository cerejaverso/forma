import type { BrandResearchReport, PersonaClaim } from '@forma/contracts'

export type PersonaSuggestion = {
  name: string
  summary: string
  centralMessage?: string
  problems: PersonaClaim[]
  objections: PersonaClaim[]
  desires: PersonaClaim[]
  buyingBehavior: PersonaClaim[]
  researchSegmentIds: string[]
}

function claim(
  text: string,
  status: PersonaClaim['status'] = 'hypothesis',
  evidenceNote?: string,
): PersonaClaim {
  const note = evidenceNote?.trim().slice(0, 400)
  return {
    text: text.trim().slice(0, 800),
    status,
    ...(status === 'supported' && note ? { evidenceNote: note } : {}),
  }
}

/**
 * Personas candidatas a partir dos segmentos ICP da pesquisa (sem LLM extra).
 * O relatório já é o levantamento; isto só materializa personas editáveis.
 */
export function proposePersonasFromResearch(
  report: BrandResearchReport | null | undefined,
): PersonaSuggestion[] {
  if (!report?.audienceSegments?.length) return []

  return report.audienceSegments.slice(0, 3).map((segment) => {
    const evidence = `Segmento “${segment.name}” da pesquisa aprovada.`
    const problems = segment.pains.filter((text) => text.trim()).slice(0, 6).map((text) => claim(text, 'supported', evidence))
    const objections = segment.objections.filter((text) => text.trim()).slice(0, 6).map((text) => claim(text, 'supported', evidence))
    const desires = segment.buyingTriggers.filter((text) => text.trim()).slice(0, 6).map((text) => claim(text, 'hypothesis'))
    const buyingBehavior = segment.buyingTriggers.filter((text) => text.trim()).slice(0, 4).map((text) => claim(text, 'hypothesis'))
    if (!problems.length && !objections.length && !desires.length && !buyingBehavior.length) {
      desires.push(claim(segment.summary || segment.name, 'hypothesis'))
    }

    return {
      name: segment.name.trim().slice(0, 160) || 'Persona',
      summary: segment.summary.trim().slice(0, 1_500),
      centralMessage: segment.buyingTriggers[0]?.trim().slice(0, 800) || undefined,
      problems,
      objections,
      desires,
      buyingBehavior,
      researchSegmentIds: [segment.id],
    }
  })
}
