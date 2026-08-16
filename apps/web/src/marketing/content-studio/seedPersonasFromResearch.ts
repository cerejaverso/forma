import type { BrandResearchReport, PersonaMap } from '@forma/contracts'
import { marketingApi } from '../api'
import { proposePersonasFromResearch } from './proposePersonasFromResearch'

/**
 * Cria personas a partir dos segmentos da pesquisa quando a marca ainda não tem nenhuma.
 * Idempotente: se já existem personas, não cria de novo.
 */
export async function seedPersonasFromResearch(
  brandId: string,
  report: BrandResearchReport | null | undefined,
): Promise<PersonaMap[]> {
  const existing = await marketingApi.listPersonas(brandId)
  if (existing.length > 0) return existing

  const suggestions = proposePersonasFromResearch(report)
  if (!suggestions.length) return []

  const created: PersonaMap[] = []
  for (const suggestion of suggestions) {
    const persona = await marketingApi.createPersona(brandId, {
      name: suggestion.name,
      summary: suggestion.summary,
      centralMessage: suggestion.centralMessage,
      problems: suggestion.problems,
      objections: suggestion.objections,
      desires: suggestion.desires,
      buyingBehavior: suggestion.buyingBehavior,
      researchSegmentIds: suggestion.researchSegmentIds,
      context: [],
      languageNotes: [],
    })
    created.push(persona)
  }
  return created
}
