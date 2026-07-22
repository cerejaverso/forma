import type { BrandResearchReport, BrandResearchReportV3 } from '@forma/contracts'

/** Markers of model scratchpad / JSON self-talk that must never reach the UI. */
const SCRATCHPAD_MARKERS: RegExp[] = [
  /\bNeed (?:not|to|final|check|ensure|craft|plan|restart|be|all|have)\b/i,
  /\bLet's (?:prepare|create|plan|fix|compose|shorten)\b/i,
  /\bWe need (?:final|produce|prepare|ensure|craft)\b/i,
  /\bI (?:accidentally|need craft|need to|have token)\b/i,
  /\bvalid JSON\b/i,
  /\btrailing commas?\b/i,
  /\bsnake[_\s-]?IDs?\b/i,
  /\bunescaped quotes?\b/i,
  /\btoken budget\b/i,
  /\bresponse format\b/i,
  /\bmade invalid\b/i,
  /\bJSON completely\b/i,
  /\bprevious final\b/i,
  /\boververbose\b/i,
  /\bschema[_ ]?version\b/i,
  /\bbuyingTriggers made invalid\b/i,
  /\baudienceSegments with accidental\b/i,
  /\bNeed ensure valid\b/i,
  /\bfinal must be whole\b/i,
  /\bno stray\b/i,
  /\baccidental ["'`]\b/i,
]

const JSON_DEBRIS = /(?:^\s*[\]}]\s*,?\s*)|(?:["']\s*]\s*,?\s*$)|(?:\}\s*,\s*$)/

export function looksLikeModelScratchpad(value: string): boolean {
  const text = value.trim()
  if (!text) return false
  if (SCRATCHPAD_MARKERS.some((marker) => marker.test(text))) return true
  const englishMeta = (
    /\b(?:JSON|schema|fields?|arrays?|quotes?|commas?|tokens?)\b/i.test(text)
    && /\b(?:need|ensure|valid|prepare|compose|fix|invalid|accidentally)\b/i.test(text)
  )
  return englishMeta
}

/** Cut user-facing text at the first scratchpad marker; drop debris. */
export function sanitizeUserFacingText(value: string, fallback = ''): string {
  let text = value.replace(/\u0000/g, '').trim()
  if (!text) return fallback

  let cutAt = -1
  for (const marker of SCRATCHPAD_MARKERS) {
    const match = marker.exec(text)
    if (match?.index !== undefined && (cutAt < 0 || match.index < cutAt)) {
      cutAt = match.index
    }
  }
  if (cutAt >= 0) text = text.slice(0, cutAt).trim()

  text = text
    .split(/\r?\n/)
    .filter((line) => !looksLikeModelScratchpad(line) && !JSON_DEBRIS.test(line))
    .join('\n')
    .replace(JSON_DEBRIS, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (!text || looksLikeModelScratchpad(text)) return fallback
  return text
}

export function sanitizeStringList(values: string[], maximum = values.length): string[] {
  return values
    .map((value) => sanitizeUserFacingText(value))
    .filter(Boolean)
    .slice(0, maximum)
}

export function sanitizeDraftMarkdown(markdown: string): string {
  const lines = markdown.replace(/\u0000/g, '').split(/\r?\n/)
  const kept: string[] = []
  for (const line of lines) {
    if (looksLikeModelScratchpad(line)) break
    if (JSON_DEBRIS.test(line) && !line.trim().startsWith('#')) continue
    kept.push(line)
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

function sanitizeInsight<T extends {
  statement: string
  implication?: string
}>(insight: T): T | null {
  const statement = sanitizeUserFacingText(insight.statement)
  if (!statement) return null
  const next = { ...insight, statement }
  if (insight.implication !== undefined) {
    const implication = sanitizeUserFacingText(insight.implication)
    if (implication) next.implication = implication
    else delete next.implication
  }
  return next
}

function sanitizeSection(section: BrandResearchReport['positioning']) {
  const summary = sanitizeUserFacingText(
    section.summary,
    'Conteúdo insuficiente ou inválido nesta seção; revisar com uma nova rodada.',
  )
  const insights = section.insights
    .map((insight) => sanitizeInsight(insight))
    .filter((insight): insight is NonNullable<typeof insight> => Boolean(insight))
    .slice(0, 3)
  return {
    summary,
    insights: insights.length > 0
      ? insights
      : [{
          statement: summary,
          evidence: 'inference' as const,
          sourceUrls: [] as string[],
          implication: 'Validar com evidência pública antes de usar em campanha.',
          confidence: 'low' as const,
        }],
  }
}

/** Returns how many user-facing strings still look like model scratchpad. */
export function countReportScratchpadHits(report: BrandResearchReport): number {
  const samples: string[] = [
    report.executiveSummary,
    report.positioning.summary,
    report.offers.summary,
    report.voiceAndContent.summary,
    report.visualIdentity.summary,
    report.competitorAnalysis.summary,
    ...report.watchouts,
    ...report.openQuestions,
    ...report.audienceSegments.flatMap((segment) => [
      segment.summary,
      ...segment.pains,
      ...segment.objections,
      ...segment.buyingTriggers,
    ]),
    ...report.priorities.map((priority) => priority.title),
  ]
  return samples.filter((sample) => looksLikeModelScratchpad(sample)).length
}

export function sanitizeBrandResearchReport(report: BrandResearchReport): BrandResearchReportV3 {
  return {
    ...report,
    schemaVersion: 3,
    executiveSummary: sanitizeUserFacingText(
      report.executiveSummary,
      'Brief parcial: a síntese automática continha material inválido e foi descartada.',
    ),
    positioning: sanitizeSection(report.positioning),
    offers: sanitizeSection(report.offers),
    voiceAndContent: sanitizeSection(report.voiceAndContent),
    visualIdentity: sanitizeSection(report.visualIdentity),
    audienceSegments: report.audienceSegments.slice(0, 3).map((segment) => ({
      ...segment,
      name: sanitizeUserFacingText(segment.name, 'Segmento'),
      summary: sanitizeUserFacingText(segment.summary, 'Segmento ainda sem síntese confiável.'),
      pains: sanitizeStringList(segment.pains, 6),
      objections: sanitizeStringList(segment.objections, 6),
      buyingTriggers: sanitizeStringList(segment.buyingTriggers, 6),
    })),
    competitorAnalysis: {
      summary: sanitizeUserFacingText(
        report.competitorAnalysis.summary,
        'Cenário competitivo ainda sem síntese confiável nesta rodada.',
      ),
      competitors: report.competitorAnalysis.competitors.slice(0, 5).map((competitor) => ({
        ...competitor,
        name: sanitizeUserFacingText(competitor.name, 'Concorrente'),
        positioning: sanitizeUserFacingText(competitor.positioning, 'Posicionamento não consolidado.'),
        whitespace: sanitizeStringList(competitor.whitespace, 4),
      })),
      whitespace: sanitizeStringList(report.competitorAnalysis.whitespace, 5),
    },
    channelAnalysis: report.channelAnalysis.slice(0, 6).map((channel) => ({
      ...channel,
      strategicRole: sanitizeUserFacingText(
        channel.strategicRole,
        'Papel estratégico do canal ainda sem síntese.',
      ),
      recommendedFormats: sanitizeStringList(channel.recommendedFormats, 6),
    })),
    priorities: report.priorities.slice(0, 5).map((priority) => ({
      ...priority,
      title: sanitizeUserFacingText(priority.title, 'Prioridade'),
      rationale: sanitizeUserFacingText(priority.rationale, 'Racional ainda não consolidado.'),
      nextStep: sanitizeUserFacingText(priority.nextStep, 'Definir próximo passo com o time.'),
      channels: priority.channels.slice(0, 6),
    })),
    watchouts: sanitizeStringList(report.watchouts, 5),
    openQuestions: sanitizeStringList(report.openQuestions, 5),
    sources: report.sources.slice(0, 40).map((source) => ({
      ...source,
      title: sanitizeUserFacingText(source.title, 'Fonte consultada'),
    })),
  }
}

/** @deprecated Prefer sanitizeBrandResearchReport */
export const sanitizeBrandResearchReportV2 = sanitizeBrandResearchReport

export function isHeavilyContaminatedReport(report: BrandResearchReport): boolean {
  return countReportScratchpadHits(report) >= 2
}
