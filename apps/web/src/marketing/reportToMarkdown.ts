import type { BrandResearchReport, BrandResearchSection } from './types'

export type ReadingTabId = 'overview' | 'audience' | 'brand' | 'market' | 'action' | 'sources'

export const readingTabs: Array<{ id: ReadingTabId; label: string }> = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'audience', label: 'Público' },
  { id: 'brand', label: 'Oferta e voz' },
  { id: 'market', label: 'Concorrência' },
  { id: 'action', label: 'Prioridades' },
  { id: 'sources', label: 'Fontes' },
]

function lines(items: string[]) {
  return items.map((item) => `- ${item}`).join('\n')
}

function sectionMarkdown(title: string, section: BrandResearchSection) {
  const blocks = [
    `## ${title}`,
    '',
    section.summary,
  ]
  for (const insight of section.insights) {
    blocks.push('', `### ${insight.statement}`)
    if (insight.implication) blocks.push('', `*Implicação:* ${insight.implication}`)
  }
  return blocks.join('\n')
}

function joinParts(parts: Array<string | false | null | undefined>) {
  return parts.filter((part): part is string => Boolean(part)).join('\n\n').trim()
}

function audienceSegmentsMarkdown(report: BrandResearchReport) {
  if (!report.audienceSegments.length) return ''
  const parts = ['## Segmentos de público']
  for (const segment of report.audienceSegments) {
    parts.push(
      joinParts([
        `### ${segment.name}`,
        segment.summary,
        segment.pains.length ? '**Dores**' : null,
        segment.pains.length ? lines(segment.pains) : null,
        segment.objections.length ? '**Objeções**' : null,
        segment.objections.length ? lines(segment.objections) : null,
        segment.buyingTriggers.length ? '**Gatilhos**' : null,
        segment.buyingTriggers.length ? lines(segment.buyingTriggers) : null,
      ]),
    )
  }
  return parts.join('\n\n')
}

function competitorsMarkdown(report: BrandResearchReport) {
  const parts = ['## Concorrentes', report.competitorAnalysis.summary]
  for (const competitor of report.competitorAnalysis.competitors) {
    parts.push(joinParts([
      `### ${competitor.name}`,
      competitor.positioning,
      competitor.whitespace.length ? '**Espaço em branco**' : null,
      competitor.whitespace.length ? lines(competitor.whitespace) : null,
    ]))
  }
  if (report.competitorAnalysis.whitespace.length) {
    parts.push(joinParts([
      '### Espaço em branco',
      lines(report.competitorAnalysis.whitespace),
    ]))
  }
  return joinParts(parts)
}

function channelsMarkdown(report: BrandResearchReport) {
  if (!report.channelAnalysis.length) return ''
  const parts = ['## Canais']
  for (const channel of report.channelAnalysis) {
    parts.push(joinParts([
      `### ${channel.channel}`,
      `*Funil:* ${channel.funnelRole}`,
      `*Papel:* ${channel.strategicRole}`,
      channel.recommendedFormats.length ? `*Formatos:* ${channel.recommendedFormats.join(', ')}` : null,
    ]))
  }
  return joinParts(parts)
}

function prioritiesMarkdown(report: BrandResearchReport) {
  if (!report.priorities.length) return ''
  const parts = ['## Prioridades']
  for (const priority of report.priorities) {
    parts.push(joinParts([
      `### ${priority.title}`,
      priority.rationale,
      `*Horizonte:* ${priority.horizon === 'now' ? 'agora' : 'em seguida'}`,
      `*Próximo passo:* ${priority.nextStep}`,
    ]))
  }
  return joinParts(parts)
}

function watchoutsMarkdown(report: BrandResearchReport) {
  if (!report.watchouts.length) return ''
  return joinParts(['## Cuidados', lines(report.watchouts)])
}

function openQuestionsMarkdown(report: BrandResearchReport) {
  if (!report.openQuestions.length) return ''
  return joinParts(['## Perguntas abertas', lines(report.openQuestions)])
}

function sourcesMarkdown(report: BrandResearchReport) {
  if (!report.sources.length) return ''
  return joinParts([
    '## Fontes',
    report.sources.map((source) => `- [${source.title}](${source.url})`).join('\n'),
  ])
}

export function reportTabToMarkdown(report: BrandResearchReport, tab: ReadingTabId) {
  switch (tab) {
    case 'overview':
      return joinParts([
        report.executiveSummary,
        sectionMarkdown('Posicionamento', report.positioning),
      ])
    case 'audience':
      return audienceSegmentsMarkdown(report)
    case 'brand':
      return joinParts([
        sectionMarkdown('Oferta', report.offers),
        sectionMarkdown('Voz e conteúdo', report.voiceAndContent),
        sectionMarkdown('Expressão visual', report.visualIdentity),
      ])
    case 'market':
      return competitorsMarkdown(report)
    case 'action':
      return joinParts([
        channelsMarkdown(report),
        prioritiesMarkdown(report),
        watchoutsMarkdown(report),
        openQuestionsMarkdown(report),
      ])
    case 'sources':
      return sourcesMarkdown(report)
  }
}

export function reportToMarkdown(report: BrandResearchReport) {
  return joinParts(readingTabs.map((tab) => reportTabToMarkdown(report, tab.id)))
}
