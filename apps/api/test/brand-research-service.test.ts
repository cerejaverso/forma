import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BrandResearchReport } from '@forma/contracts'
import OpenAI from 'openai'
import type { Response } from 'openai/resources/responses/responses'
import {
  createOpenAIBrandResearchService,
  type BrandResearchProgressEvent,
} from '../src/brand-research-service.js'
import type { BrandRecord } from '../src/domain-repository.js'

const actualUrl = 'https://example.com/about'
const inventedUrl = 'https://invented.invalid/source'

function v3Section(summary: string, sourceUrl = actualUrl) {
  return {
    summary,
    insights: [{
      statement: summary,
      evidence: 'fact' as const,
      sourceUrls: [sourceUrl],
      implication: 'Transformar o achado em uma hipótese de campanha.',
      confidence: 'high' as const,
    }],
  }
}

function untrustedReport(): BrandResearchReport {
  return {
    schemaVersion: 3,
    executiveSummary: 'Resumo baseado em pesquisa pública.',
    positioning: {
      summary: 'Posicionamento observado e hipótese ainda sem suporte.',
      insights: [
        {
          statement: 'Alegação sem fonte consultada.',
          evidence: 'fact',
          sourceUrls: [inventedUrl],
          implication: null,
          confidence: null,
        },
        {
          statement: 'Alegação com fonte consultada.',
          evidence: 'fact',
          sourceUrls: [actualUrl],
          implication: null,
          confidence: null,
        },
      ],
    },
    offers: v3Section('Oferta observada.'),
    voiceAndContent: v3Section('Voz observada.'),
    visualIdentity: v3Section('Visual observado.'),
    audienceSegments: [],
    competitorAnalysis: {
      summary: 'Cenário competitivo ainda em construção.',
      competitors: [],
      whitespace: [],
    },
    channelAnalysis: [],
    priorities: [],
    watchouts: ['Não transformar hipótese em claim.'],
    openQuestions: ['Qual é a taxa de conversão atual?'],
    sources: [
      { title: 'Título sugerido', url: actualUrl, type: 'other' },
      { title: 'Fonte inventada', url: inventedUrl, type: 'press' },
    ],
  } as BrandResearchReport
}

function untrustedV3Report(): BrandResearchReport {
  return {
    schemaVersion: 3,
    executiveSummary: 'A marca tem sinais públicos úteis, mas ainda precisa validar algumas hipóteses.',
    positioning: {
      summary: 'Posicionamento observado e hipótese ainda sem suporte.',
      insights: [
        {
          statement: 'Alegação sem fonte realmente consultada.',
          evidence: 'fact',
          sourceUrls: [inventedUrl],
          implication: 'Não transformar esta alegação em claim antes de validá-la.',
          confidence: 'high',
        },
        {
          statement: 'Alegação sustentada pela página oficial.',
          evidence: 'fact',
          sourceUrls: [actualUrl],
          implication: 'Explorar o posicionamento confirmado nas campanhas.',
          confidence: 'high',
        },
      ],
    },
    offers: v3Section('Oferta observada.'),
    voiceAndContent: v3Section('Voz editorial observada.'),
    visualIdentity: v3Section('Sistema visual observado.'),
    audienceSegments: [{
      id: 'times_marketing',
      name: 'Times de marketing',
      summary: 'Equipes que precisam produzir com consistência.',
      pains: ['Retrabalho entre briefing e produção.'],
      objections: ['Receio de resultados genéricos.'],
      buyingTriggers: ['Volume crescente de campanhas.'],
      sourceUrls: [actualUrl, inventedUrl],
    }],
    competitorAnalysis: {
      summary: 'Há uma alternativa identificável, mas seu domínio sugerido não foi consultado.',
      competitors: [{
        id: 'alternativa_a',
        name: 'Alternativa A',
        website: inventedUrl,
        kind: 'direct',
        positioning: 'Automação de marketing visual.',
        whitespace: ['Contexto estratégico mais profundo.'],
        sourceUrls: [actualUrl, inventedUrl],
      }],
      whitespace: ['Há espaço para combinar pesquisa e execução.'],
    },
    channelAnalysis: [{
      id: 'instagram',
      channel: 'Instagram',
      funnelRole: 'multi-stage',
      strategicRole: 'Educação e prova visual.',
      recommendedFormats: ['Carrossel educativo'],
    }],
    priorities: [{
      id: 'validar_prova',
      title: 'Validar e organizar prova pública',
      rationale: 'Claims confiáveis reduzem risco na comunicação.',
      horizon: 'now',
      nextStep: 'Reunir estudos de caso e publicar uma página verificável.',
      channels: ['Instagram'],
    }],
    watchouts: ['Não transformar hipótese em claim sem validação.'],
    openQuestions: ['Quais provas podem ser publicadas?'],
    sources: [
      { title: 'Título sugerido', url: actualUrl, type: 'other' },
      { title: 'Fonte inventada', url: inventedUrl, type: 'press' },
    ],
  }
}

function untrustedV3Batches() {
  const report = untrustedV3Report()
  return {
    core: {
      executiveSummary: report.executiveSummary,
      positioning: report.positioning,
      offers: report.offers,
      voiceAndContent: report.voiceAndContent,
      visualIdentity: report.visualIdentity,
    },
    audience: {
      audienceSegments: report.audienceSegments,
      watchouts: report.watchouts,
    },
    competition: {
      competitorAnalysis: report.competitorAnalysis,
    },
    action: {
      channelAnalysis: report.channelAnalysis,
      priorities: report.priorities,
      openQuestions: report.openQuestions,
    },
  }
}

function synthesisBatchResponse(body: Record<string, unknown>) {
  const batches = untrustedV3Batches()
  const metadata = (body.metadata ?? {}) as Record<string, unknown>
  const batch = String(metadata.synthesis_batch || '')
  const payload = batch === 'core' || batch === 'audience' || batch === 'competition' || batch === 'action'
    ? batches[batch]
    : batches.core
  return {
    id: `resp_synthesis_${batch || 'core'}`,
    status: 'completed',
    output_text: JSON.stringify(payload),
    output: [],
  } as unknown as Response
}

function brand(): BrandRecord {
  return {
    id: 'brand-1',
    userId: 'user-1',
    name: 'Example',
    website: 'https://example.com/',
    description: 'Descrição fornecida pela pessoa usuária.',
    socialLinks: ['https://instagram.com/example'],
    industry: 'Software',
    audience: 'Times de marketing',
    offer: 'Plataforma de campanhas',
    voice: 'Direta e útil',
    differentiators: 'Contexto de marca integrado',
    proofPoints: '',
    visualStyle: 'Editorial limpo',
    guardrails: '',
    preferredTerms: [],
    forbiddenTerms: [],
    country: 'BR',
    language: 'pt-BR',
    timezone: 'America/Sao_Paulo',
    channels: ['Instagram'],
    defaultCta: 'Saiba mais',
    palette: ['#111111'],
    research: {
      status: 'idle',
      report: null,
      error: null,
      startedAt: null,
      generatedAt: null,
      revision: 0,
      reviewStatus: 'pending',
      reviewedAt: null,
      editedAt: null,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function completedResponse(report: BrandResearchReport): Response {
  return {
    id: 'resp_research_1',
    status: 'completed',
    output_text: JSON.stringify(report),
    output: [
      {
        id: 'ws_1',
        type: 'web_search_call',
        status: 'completed',
        action: {
          type: 'search',
          queries: ['Example marca'],
          sources: [{ type: 'url', url: actualUrl }],
        },
      },
      {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        status: 'completed',
        content: [{
          type: 'output_text',
          text: JSON.stringify(report),
          annotations: [{
            type: 'url_citation',
            start_index: 0,
            end_index: 1,
            title: 'Página oficial da Example',
            url: actualUrl,
          }],
        }],
      },
    ],
  } as Response
}

describe('OpenAI brand research service', () => {
  it('mantém a pesquisa legada recuperável e persiste somente fontes realmente consultadas', async () => {
    let request: Record<string, unknown> | undefined
    const response = completedResponse(untrustedReport())
    const client = {
      responses: {
        async create(body: Record<string, unknown>) {
          request = body
          return response
        },
        async retrieve() {
          return response
        },
      },
    } as unknown as OpenAI
    const service = createOpenAIBrandResearchService({
      client,
      model: 'gpt-5.5',
      maxToolCalls: 17,
    })

    const result = await service.start({ userId: 'user-1', brand: brand() })
    assert.equal(result.status, 'ready')
    if (result.status !== 'ready') return

    assert.equal(request?.background, true)
    assert.equal(request?.store, true)
    assert.equal(request?.tool_choice, 'required')
    assert.equal(request?.max_tool_calls, 17)
    assert.deepEqual(request?.include, ['web_search_call.action.sources'])
    assert.deepEqual(request?.tools, [{ type: 'web_search', search_context_size: 'high' }])
    assert.doesNotMatch(JSON.stringify(request?.text), /"format":"uri"/)

    assert.deepEqual(result.report.sources, [{
      title: 'Página oficial da Example',
      url: actualUrl,
      type: 'official-site',
    }])
    assert.deepEqual(result.report.positioning.insights[0], {
      statement: 'Alegação sem fonte consultada.',
      evidence: 'inference',
      sourceUrls: [],
    })
    assert.deepEqual(result.report.positioning.insights[1], {
      statement: 'Alegação com fonte consultada.',
      evidence: 'fact',
      sourceUrls: [actualUrl],
    })
  })

  it('transmite buscas e rascunho legíveis antes de reconciliar o brief v3', async () => {
    const markdown = [
      '## executiveSummary',
      'A marca conecta contexto estratégico e produção criativa.',
      '## competitorAnalysis',
      'A categoria enfatiza velocidade, mas há espaço para aprofundar o contexto.',
      '## Cuidados',
      'A principal ameaça é transformar hipótese em claim sem validação.',
    ].join('\n')
    const webSearchItem = {
      id: 'ws_stream_1',
      type: 'web_search_call',
      status: 'completed',
      action: {
        type: 'search',
        queries: ['Example marca concorrentes'],
        sources: [{ type: 'url', url: actualUrl }],
      },
    } as const
    const discoveryResponse = {
      id: 'resp_discovery_1',
      status: 'completed',
      output_text: markdown,
      output: [
        webSearchItem,
        {
          id: 'msg_discovery_1',
          type: 'message',
          role: 'assistant',
          status: 'completed',
          content: [{
            type: 'output_text',
            text: markdown,
            annotations: [{
              type: 'url_citation',
              start_index: 0,
              end_index: 1,
              title: 'Página oficial da Example',
              url: actualUrl,
            }],
          }],
        },
      ],
    } as Response
    const providerEvents = [
      {
        type: 'response.created',
        sequence_number: 0,
        response: { ...discoveryResponse, status: 'in_progress' },
      },
      {
        type: 'response.in_progress',
        sequence_number: 1,
        response: { ...discoveryResponse, status: 'in_progress' },
      },
      {
        type: 'response.output_item.done',
        sequence_number: 2,
        output_index: 0,
        item: webSearchItem,
      },
      {
        type: 'response.output_text.delta',
        sequence_number: 3,
        item_id: 'msg_discovery_1',
        output_index: 1,
        content_index: 0,
        logprobs: [],
        delta: markdown.slice(0, 72),
      },
      {
        type: 'response.output_text.delta',
        sequence_number: 4,
        item_id: 'msg_discovery_1',
        output_index: 1,
        content_index: 0,
        logprobs: [],
        delta: markdown.slice(72),
      },
      {
        type: 'response.completed',
        sequence_number: 5,
        response: discoveryResponse,
      },
    ]
    const requests: Record<string, unknown>[] = []
    const client = {
      responses: {
        async create(body: Record<string, unknown>) {
          requests.push(body)
          if (body.stream === true) {
            return {
              async *[Symbol.asyncIterator]() {
                for (const event of providerEvents) yield event
              },
            }
          }
          return synthesisBatchResponse(body)
        },
        async retrieve() {
          return discoveryResponse
        },
      },
    } as unknown as OpenAI
    const service = createOpenAIBrandResearchService({
      client,
      model: 'gpt-5.5',
      maxToolCalls: 23,
    })
    const progress: BrandResearchProgressEvent[] = []

    assert.ok(service.stream)
    const result = await service.stream(
      { userId: 'user-1', brand: brand() },
      (event) => { progress.push(event) },
    )

    assert.equal(result.status, 'ready')
    if (result.status !== 'ready') return
    assert.equal(requests.length, 5)
    assert.equal(requests[0]?.stream, true)
    assert.equal(requests[0]?.background, false)
    assert.equal(requests[0]?.store, false)
    assert.equal(requests[0]?.max_tool_calls, 23)
    assert.deepEqual(requests[0]?.include, ['web_search_call.action.sources'])
    assert.equal(requests[1]?.stream, undefined)
    assert.equal(requests[1]?.background, false)
    assert.equal(requests[1]?.store, false)
    assert.equal(requests[1]?.tools, undefined)
    assert.equal(requests[1]?.max_output_tokens, 28_000)
    assert.deepEqual(requests[1]?.reasoning, { effort: 'medium' })
    assert.match(JSON.stringify(requests[1]?.text), /"verbosity":"low"/)
    assert.doesNotMatch(JSON.stringify(requests[1]?.text), /"format":"uri"/)
    assert.ok(requests.slice(1).every((request) => (
      String((request.metadata as Record<string, unknown> | undefined)?.purpose || '')
        .includes('synthesis_batch')
    )))
    assert.equal(progress.filter((event) => event.type === 'batch.ready').length, 4)

    const search = progress.find((event) => event.type === 'search.started')
    assert.equal(search?.type, 'search.started')
    if (search?.type === 'search.started') {
      assert.equal(search.data.query, 'Example marca concorrentes')
    }
    const discovered = progress.find((event) => event.type === 'source.discovered')
    assert.equal(discovered?.type, 'source.discovered')
    if (discovered?.type === 'source.discovered') {
      assert.deepEqual(discovered.data.source, {
        title: 'example.com',
        url: actualUrl,
        type: 'official-site',
      })
    }
    const streamedDraft = progress.flatMap((event) => (
      event.type === 'draft.delta' ? [event.data.delta] : []
    )).join('')
    assert.match(streamedDraft, /## executiveSummary/)
    assert.match(streamedDraft, /contexto estratégico e produção criativa/)
    assert.match(streamedDraft, /## competitorAnalysis/)
    assert.ok(progress.some((event) => (
      event.type === 'stage.changed' && event.data.stage === 'finalizing'
    )))

    assert.equal('schemaVersion' in result.report, true)
    if (!('schemaVersion' in result.report)) return
    assert.equal(result.report.schemaVersion, 3)
    assert.deepEqual(result.report.sources, [{
      title: 'Página oficial da Example',
      url: actualUrl,
      type: 'official-site',
    }])
    assert.deepEqual(result.report.positioning.insights[0], {
      statement: 'Alegação sem fonte realmente consultada.',
      evidence: 'inference',
      sourceUrls: [],
      implication: 'Não transformar esta alegação em claim antes de validá-la.',
      confidence: 'low',
    })
    assert.equal(result.report.positioning.insights[1]?.evidence, 'fact')
    assert.deepEqual(result.report.positioning.insights[1]?.sourceUrls, [actualUrl])
    assert.ok(result.report.watchouts.length > 0)
    assert.equal(result.report.competitorAnalysis.competitors[0]?.website, null)
    assert.deepEqual(
      result.report.competitorAnalysis.competitors[0]?.sourceUrls,
      [actualUrl],
    )
    assert.equal(result.report.priorities[0]?.horizon, 'now')
  })

  it('retenta lote de síntese quando estoura max_output_tokens', async () => {
    const markdown = [
      '## executiveSummary',
      'A Example tem presença pública útil para campanhas.',
      '## competitorAnalysis',
      'Há concorrentes observados no mercado.',
    ].join('\n')
    const discoveryResponse = {
      id: 'resp_discovery_retry',
      status: 'completed',
      output_text: markdown,
      output: [
        {
          id: 'ws_1',
          type: 'web_search_call',
          status: 'completed',
          action: {
            type: 'search',
            queries: ['Example marca'],
            sources: [{ type: 'url', url: actualUrl }],
          },
        },
        {
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          status: 'completed',
          content: [{
            type: 'output_text',
            text: markdown,
            annotations: [{
              type: 'url_citation',
              start_index: 0,
              end_index: 1,
              title: 'Página oficial da Example',
              url: actualUrl,
            }],
          }],
        },
      ],
    } as Response
    const requests: Record<string, unknown>[] = []
    const incompleteAttempts = new Set<string>()
    const client = {
      responses: {
        async create(body: Record<string, unknown>) {
          requests.push(body)
          if (body.stream === true) {
            return {
              async *[Symbol.asyncIterator]() {
                yield {
                  type: 'response.created',
                  sequence_number: 1,
                  response: { id: 'resp_discovery_retry', status: 'in_progress' },
                }
                yield {
                  type: 'response.output_text.delta',
                  sequence_number: 2,
                  item_id: 'msg_1',
                  output_index: 1,
                  content_index: 0,
                  logprobs: [],
                  delta: markdown,
                }
                yield {
                  type: 'response.completed',
                  sequence_number: 3,
                  response: discoveryResponse,
                }
              },
            }
          }
          const batch = String(((body.metadata as Record<string, unknown> | undefined)?.synthesis_batch) || '')
          if (batch === 'competition' && !incompleteAttempts.has(batch)) {
            incompleteAttempts.add(batch)
            return {
              id: 'resp_competition_incomplete',
              status: 'incomplete',
              incomplete_details: { reason: 'max_output_tokens' },
              output_text: '',
              output: [],
              usage: { output_tokens: 8_000, output_tokens_details: { reasoning_tokens: 7_900 } },
            } as unknown as Response
          }
          return synthesisBatchResponse(body)
        },
        async retrieve() {
          return discoveryResponse
        },
      },
    } as unknown as OpenAI
    const service = createOpenAIBrandResearchService({ client, model: 'gpt-5.5' })

    assert.ok(service.stream)
    const result = await service.stream(
      { userId: 'user-1', brand: brand() },
      () => undefined,
    )

    assert.equal(result.status, 'ready')
    assert.equal(incompleteAttempts.has('competition'), true)
    assert.ok(requests.length >= 6)
    const competitionRequests = requests.filter((request) => (
      String((request.metadata as Record<string, unknown> | undefined)?.synthesis_batch || '') === 'competition'
    ))
    assert.equal(competitionRequests.length, 2)
    assert.equal(competitionRequests[0]?.max_output_tokens, 28_000)
    assert.equal(competitionRequests[1]?.max_output_tokens, 36_000)
    assert.deepEqual(competitionRequests[1]?.reasoning, { effort: 'low' })
  })

  it('sintetiza relatório quando a descoberta termina incomplete com rascunho parcial', async () => {
    const markdown = [
      '## Resumo executivo',
      'Sinais públicos parciais da marca Example.',
      '## Posicionamento',
      'Posicionamento ainda em consolidação.',
    ].join('\n')
    const incompleteDiscovery = {
      id: 'resp_discovery_incomplete',
      status: 'incomplete',
      incomplete_details: { reason: 'max_output_tokens' },
      output_text: markdown,
      output: [
        {
          id: 'ws_1',
          type: 'web_search_call',
          status: 'completed',
          action: {
            type: 'search',
            query: 'Example marca',
            queries: ['Example marca'],
            sources: [{ url: actualUrl }],
          },
        },
        {
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          status: 'incomplete',
          content: [{
            type: 'output_text',
            text: markdown,
            annotations: [{
              type: 'url_citation',
              start_index: 0,
              end_index: 1,
              title: 'Página oficial da Example',
              url: actualUrl,
            }],
          }],
        },
      ],
    } as Response
    const requests: Record<string, unknown>[] = []
    const client = {
      responses: {
        async create(body: Record<string, unknown>) {
          requests.push(body)
          if (body.stream === true) {
            return {
              async *[Symbol.asyncIterator]() {
                yield {
                  type: 'response.created',
                  sequence_number: 1,
                  response: { id: 'resp_discovery_incomplete', status: 'in_progress' },
                }
                yield {
                  type: 'response.output_item.done',
                  sequence_number: 2,
                  output_index: 0,
                  item: {
                    id: 'ws_1',
                    type: 'web_search_call',
                    status: 'completed',
                    action: {
                      type: 'search',
                      query: 'Example marca',
                      queries: ['Example marca'],
                      sources: [{ type: 'url', url: actualUrl }],
                    },
                  },
                }
                yield {
                  type: 'response.output_text.delta',
                  sequence_number: 3,
                  item_id: 'msg_1',
                  output_index: 1,
                  content_index: 0,
                  logprobs: [],
                  delta: markdown,
                }
                yield {
                  type: 'response.incomplete',
                  sequence_number: 4,
                  response: incompleteDiscovery,
                }
              },
            }
          }
          return synthesisBatchResponse(body)
        },
        async retrieve() {
          return incompleteDiscovery
        },
      },
    } as unknown as OpenAI
    const service = createOpenAIBrandResearchService({ client, model: 'gpt-5.5' })

    assert.ok(service.stream)
    const result = await service.stream(
      { userId: 'user-1', brand: brand() },
      () => undefined,
    )

    assert.equal(result.status, 'ready')
    assert.equal(requests.length, 5)
    assert.match(JSON.stringify(requests[1]?.metadata), /synthesis_fallback/)
    assert.match(String(requests[1]?.input), /interruptionNote/)
  })

  it('entrega relatório de emergência quando descoberta e síntese falham', async () => {
    const client = {
      responses: {
        async create(body: Record<string, unknown>) {
          if (body.stream === true) {
            return {
              async *[Symbol.asyncIterator]() {
                yield {
                  type: 'response.created',
                  sequence_number: 1,
                  response: { id: 'resp_discovery_drop', status: 'in_progress' },
                }
                yield {
                  type: 'response.output_text.delta',
                  sequence_number: 2,
                  item_id: 'msg_drop',
                  output_index: 0,
                  content_index: 0,
                  logprobs: [],
                  delta: '## Resumo executivo\nMaterial parcial antes da queda.\n',
                }
                throw Object.assign(new Error('stream aborted'), { name: 'APIUserAbortError' })
              },
            }
          }
          throw new Error('synthesis unavailable')
        },
        async retrieve() {
          throw new Error('not found')
        },
      },
    } as unknown as OpenAI
    const service = createOpenAIBrandResearchService({ client, model: 'gpt-5.5' })

    assert.ok(service.stream)
    const result = await service.stream(
      { userId: 'user-1', brand: brand() },
      () => undefined,
    )

    assert.equal(result.status, 'ready')
    if (result.status !== 'ready') return
    assert.equal('schemaVersion' in result.report && result.report.schemaVersion, 3)
    if (!('schemaVersion' in result.report)) return
    assert.match(result.report.executiveSummary, /parcial|Example/i)
    assert.ok(result.report.openQuestions.length > 0)
    assert.equal(result.report.priorities[0]?.id, 'retomar_pesquisa')
  })
})
