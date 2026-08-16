import type { BrandInput, BrandResearchReport } from './types'

function joinInsights(section: { summary: string; insights: Array<{ statement: string }> } | undefined) {
  if (!section) return ''
  const insights = section.insights.map((item) => item.statement.trim()).filter(Boolean)
  const parts = [section.summary.trim(), ...insights].filter(Boolean)
  return parts.join('\n\n')
}

function extractHexColors(text: string, max = 8): string[] {
  const matches = text.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) ?? []
  const normalized = matches.map((color) => {
    if (color.length === 4) {
      const [, r, g, b] = color
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
    }
    return color.toUpperCase()
  })
  return [...new Set(normalized)].slice(0, max)
}

/**
 * Preenche campos da marca a partir do relatório aprovado.
 * Só sobrescreve vazios (exceto channels, que recebe sugestão da pesquisa se vazio).
 */
export function applyBrandFromResearch(
  brand: BrandInput,
  report: BrandResearchReport | null | undefined,
): Partial<BrandInput> {
  if (!report) return {}

  const patch: Partial<BrandInput> = {}

  const channels = report.channelAnalysis.map((item) => item.channel.trim()).filter(Boolean)
  if (!(brand.channels?.length) && channels.length) {
    patch.channels = [...new Set(channels)].slice(0, 12)
  }

  const visual = joinInsights(report.visualIdentity)
  if (!(brand.visualStyle?.trim()) && visual) {
    patch.visualStyle = visual.slice(0, 2_000)
  }

  const hexFromVisual = extractHexColors(visual)
  if (!(brand.palette?.length) && hexFromVisual.length) {
    patch.palette = hexFromVisual
  }

  const guardrails = report.watchouts.map((item) => item.trim()).filter(Boolean).join('\n')
  if (!(brand.guardrails?.trim()) && guardrails) {
    patch.guardrails = guardrails.slice(0, 2_000)
  }

  const audience = report.audienceSegments[0]
  if (!(brand.audience?.trim()) && audience) {
    const pains = audience.pains.slice(0, 3).join('; ')
    patch.audience = [audience.summary, pains].filter(Boolean).join(' — ').slice(0, 2_000)
  }

  const voice = report.voiceAndContent.summary.trim()
  if (!(brand.voice?.trim()) && voice) {
    patch.voice = voice.slice(0, 1_500)
  }

  const offer = report.offers.summary.trim()
  if (!(brand.offer?.trim()) && offer) {
    patch.offer = offer.slice(0, 2_000)
  }

  const differentiators = joinInsights(report.positioning)
  if (!(brand.differentiators?.trim()) && differentiators) {
    patch.differentiators = differentiators.slice(0, 2_000)
  }

  return patch
}
