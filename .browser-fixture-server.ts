import { serve } from '@hono/node-server'
import type { BrandResearchReport } from '@forma/contracts'
import { AuthService } from './apps/api/src/auth.js'
import { createApp } from './apps/api/src/app.js'
import type { BrandResearchService } from './apps/api/src/brand-research-service.js'
import { createPreviewCampaignService } from './apps/api/src/campaign-service.js'
import { createDatabase, migrateDatabase } from './apps/api/src/database.js'

const sourceUrl = 'https://example.com/'
const competitorUrl = 'https://example.org/'

const insight = (statement: string, evidence: 'fact' | 'signal' | 'inference' = 'fact', sourceUrls = [sourceUrl]) => ({
  statement,
  evidence,
  sourceUrls,
  implication: 'Transformar este achado em uma decisão explícita de mensagem, canal ou oferta.',
  confidence: sourceUrls.length ? 'high' as const : 'low' as const,
})

const section = (summary: string) => ({ summary, insights: [insight(summary)] })

const report: BrandResearchReport = {
  schemaVersion: 3,
  executiveSummary: 'A Aurora combina origem rastreável, linguagem acolhedora e uma oportunidade clara de transformar prova de produto em narrativa recorrente.',
  positioning: section('O posicionamento une café de origem, ritual cotidiano e proximidade com pequenos produtores.'),
  offers: section('A oferta central combina cafés de origem, kits de descoberta e assinatura recorrente.'),
  voiceAndContent: section('A voz é calorosa, didática e sensorial, com espaço para tornar benefícios e provas mais concretos.'),
  visualIdentity: section('A identidade usa tons quentes, fotografia de produto próxima e composições editoriais de baixa saturação.'),
  audienceSegments: [{
    id: 'exploradores_de_sabor',
    name: 'Exploradores de sabor',
    summary: 'Pessoas curiosas que querem experimentar cafés especiais sem dominar o vocabulário técnico.',
    pains: ['Descrições técnicas demais.', 'Dúvida sobre qual produto combina com seu método.'],
    objections: ['Preço percebido como alto.', 'Receio de não notar diferença no sabor.'],
    buyingTriggers: ['Kit de entrada.', 'Guia de escolha simples.', 'Recomendação por perfil sensorial.'],
    sourceUrls: [sourceUrl],
  }],
  competitorAnalysis: {
    summary: 'Concorrentes enfatizam origem e qualidade; há espaço para a Aurora assumir uma educação menos técnica e mais ligada ao ritual.',
    competitors: [{
      id: 'casa_origem',
      name: 'Casa Origem',
      website: competitorUrl,
      kind: 'direct',
      positioning: 'Cafés especiais selecionados para consumo doméstico.',
      whitespace: ['Traduzir especialidade em escolhas simples e cotidianas.'],
      sourceUrls: [competitorUrl],
    }],
    whitespace: ['Transformar descoberta de sabor em jornada guiada e acolhedora.'],
  },
  channelAnalysis: [{
    id: 'instagram',
    channel: 'Instagram',
    funnelRole: 'multi-stage',
    strategicRole: 'Gerar descoberta, ensinar escolha e levar para kits de entrada.',
    recommendedFormats: ['Carrossel de escolha guiada', 'Reel de ritual', 'Stories com prova e oferta'],
  }],
  priorities: [{
    id: 'guia_primeira_escolha',
    title: 'Lançar um guia de primeira escolha',
    rationale: 'Reduzir a insegurança de entrada cria uma ponte mais clara entre conteúdo e oferta.',
    horizon: 'now',
    nextStep: 'Definir três perfis sensoriais e ligar cada um a um produto, prova e CTA.',
    channels: ['Instagram', 'E-mail'],
  }],
  watchouts: ['Usar linguagem genérica de propósito sem provas concretas pode reduzir confiança.'],
  openQuestions: ['Qual produto tem maior recompra em 60 dias?', 'Quais provas de produtores podem ser publicadas?', 'Que objeção mais aparece antes da primeira compra?'],
  sources: [
    { title: 'Site oficial da Aurora', url: sourceUrl, type: 'official-site' },
    { title: 'Casa Origem', url: competitorUrl, type: 'market' },
  ],
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const researchService: BrandResearchService = {
  async start() { return { status: 'ready', providerResponseId: 'fixture-start', report } },
  async poll(providerResponseId) { return { status: 'ready', providerResponseId, report } },
  async stream(_context, emit) {
    await emit({ type: 'stage.changed', data: { stage: 'official-presence', label: 'Mapeando presença oficial', progress: 14 } })
    await delay(500)
    await emit({ type: 'search.started', data: { label: 'Busca consultada: Aurora Café origem produtos', query: 'Aurora Café origem produtos' } })
    await emit({ type: 'source.discovered', data: { source: report.sources[0]! } })
    await delay(400)
    await emit({ type: 'stage.changed', data: { stage: 'competitors', label: 'Comparando concorrentes', progress: 58 } })
    await emit({ type: 'source.discovered', data: { source: report.sources[1]! } })
    await delay(400)
    await emit({ type: 'stage.changed', data: { stage: 'synthesis', label: 'Montando o brief', progress: 82 } })
    await emit({
      type: 'draft.delta',
      data: {
        section: 'executiveSummary',
        field: 'markdown',
        delta: '## Resumo executivo\nA Aurora une origem rastreável e ritual cotidiano.\n',
      },
    })
    await delay(300)
    await emit({ type: 'batch.ready', data: { batch: 'core', label: 'Núcleo do brief', readyCount: 1, totalCount: 4 } })
    await emit({ type: 'batch.ready', data: { batch: 'audience', label: 'Público e cuidados', readyCount: 2, totalCount: 4 } })
    await emit({ type: 'batch.ready', data: { batch: 'competition', label: 'Concorrência', readyCount: 3, totalCount: 4 } })
    await emit({ type: 'batch.ready', data: { batch: 'action', label: 'Canais e prioridades', readyCount: 4, totalCount: 4 } })
    return { status: 'ready', providerResponseId: 'fixture-stream', report }
  },
}

async function main() {
  const database = createDatabase(':memory:')
  await migrateDatabase(database)
  const authService = new AuthService({ database, secret: 'fixture-secret', bcryptCost: 4 })
  const app = createApp({
    database,
    authService,
    campaignService: createPreviewCampaignService(),
    brandResearchService: researchService,
    allowedOrigins: ['http://localhost:5173'],
  })
  serve({ fetch: app.fetch, port: 8787 }, () => {
    console.log('fixture server on http://127.0.0.1:8787')
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
