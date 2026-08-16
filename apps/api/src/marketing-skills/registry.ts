import {
  brandConsistencyCheckInputSchema,
  brandConsistencyCheckOutputSchema,
  carouselNarrativeInputSchema,
  carouselNarrativeOutputSchema,
  craftImageBriefInputSchema,
  craftImageBriefOutputSchema,
  creativeTestMatrixInputSchema,
  creativeTestMatrixOutputSchema,
  draftContentPieceInputSchema,
  draftContentPieceOutputSchema,
  igContentPlanInputSchema,
  igContentPlanOutputSchema,
  interpretOwnedInsightsInputSchema,
  interpretOwnedInsightsOutputSchema,
  marketingSkillMetaSchema,
  personaWalkthroughInputSchema,
  personaWalkthroughOutputSchema,
  reelScriptInputSchema,
  reelScriptOutputSchema,
  socialCampaignBriefInputSchema,
  socialCampaignBriefOutputSchema,
  trendTimedAnglesInputSchema,
  trendTimedAnglesOutputSchema,
  type MarketingSkillId,
  type MarketingSkillMeta,
} from '@forma/contracts'
import type { ZodType } from 'zod'

export type SkillDefinition = {
  meta: MarketingSkillMeta
  inputSchema: ZodType
  outputSchema: ZodType
  systemPrompt: string
  formatName: string
}

const definitions: SkillDefinition[] = [
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'brand_consistency_check',
      title: 'Checagem de consistência de marca',
      description: 'Avalia textos e peças contra o Perfil de Marca (voz, termos, limites).',
      when: ['revisar copy', 'pré-export', 'validar voz'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: brandConsistencyCheckInputSchema,
    outputSchema: brandConsistencyCheckOutputSchema,
    formatName: 'brand_consistency_check',
    systemPrompt: [
      'Você é Brand Guardian da Forma.',
      'Avalie consistência de voz, termos preferidos/proibidos e limites do perfil.',
      'Responda em português do Brasil. Não invente fatos de mercado.',
      'score 0–100. violations com severity error|warning|info e fixes acionáveis.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'draft_content_piece',
      title: 'Rascunhar peça de conteúdo',
      description: 'Gera peça (feed/carrossel/reel/stories) alinhada a persona e voice brief.',
      when: ['criar post', 'adaptar argumento', 'preencher calendário'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: draftContentPieceInputSchema,
    outputSchema: draftContentPieceOutputSchema,
    formatName: 'draft_content_piece',
    systemPrompt: [
      'Você é Content Creator da Forma.',
      'Escreva peças nativas do formato pedido, com CTA só se o próximo passo for legítimo.',
      'Classifique mixPillar: brand | edu | community (regra ~1/3).',
      'Responda em português do Brasil. Respeite voice brief e termos do perfil.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'ig_content_plan',
      title: 'Plano de conteúdo Instagram',
      description: 'Plano 7–30 dias com mix 1/3, aesthetic e slots por formato.',
      when: ['planejar grade', 'após auditoria IG', 'calendário editorial'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: igContentPlanInputSchema,
    outputSchema: igContentPlanOutputSchema,
    formatName: 'ig_content_plan',
    systemPrompt: [
      'Você é Instagram Curator da Forma.',
      'Planeje grade com mix aproximado 1/3 brand / edu / community.',
      'Inclua aestheticNotes e slots acionáveis (título + ângulo + formato).',
      'Responda em português do Brasil. Sem scrapes nem métricas inventadas.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'craft_image_brief',
      title: 'Brief fotográfico para imagem',
      description: 'Brief estruturado (sujeito, luz, lente, restrições, negatives) para geração.',
      when: ['gerar criativo', 'Image Studio', 'direção visual'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: craftImageBriefInputSchema,
    outputSchema: craftImageBriefOutputSchema,
    formatName: 'craft_image_brief',
    systemPrompt: [
      'Você é Image Prompt Engineer da Forma.',
      'Produza brief fotográfico técnico: subject, environment, lighting, camera, style.',
      'brandConstraints e negatives explícitos. compiledPrompt pronto para modelo de imagem.',
      'Responda em português do Brasil nos textos; termos técnicos de foto podem ficar em inglês.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'creative_test_matrix',
      title: 'Matriz de testes criativos',
      description: 'Matriz hook × formato × CTA com hipóteses priorizadas.',
      when: ['testar criativos', 'campanha', 'measured loop'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: creativeTestMatrixInputSchema,
    outputSchema: creativeTestMatrixOutputSchema,
    formatName: 'creative_test_matrix',
    systemPrompt: [
      'Você é Ad Creative Strategist da Forma.',
      'Monte matriz de testes (hook × format × CTA) com hipóteses claras e prioridade now|next|later.',
      'Responda em português do Brasil. Não invente ROAS.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'interpret_owned_insights',
      title: 'Interpretar insights owned',
      description: 'Diagnóstico frequency/fatigue/funnel só com dados da conta conectada.',
      when: ['após sync Meta', 'próximo conteúdo', 'otimizar grade'],
      requires: ['brandProfile', 'metaInsights'],
      tools: [],
    }),
    inputSchema: interpretOwnedInsightsInputSchema,
    outputSchema: interpretOwnedInsightsOutputSchema,
    formatName: 'interpret_owned_insights',
    systemPrompt: [
      'Você é Paid Social Strategist (somente leitura) da Forma.',
      'Use APENAS os insights owned fornecidos. Nunca rotule Ad Library como ROAS de concorrente.',
      'Inclua honestyNote. Proponha nextContentIdeas acionáveis.',
      'Responda em português do Brasil. evidence: fact|signal|inference.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'persona_walkthrough',
      title: 'Walkthrough por persona',
      description: 'Simula fricções da persona em cada tela/trecho da peça.',
      when: ['revisar peça', 'stories', 'carrossel'],
      requires: ['brandProfile', 'personas'],
      tools: [],
    }),
    inputSchema: personaWalkthroughInputSchema,
    outputSchema: personaWalkthroughOutputSchema,
    formatName: 'persona_walkthrough',
    systemPrompt: [
      'Você é Persona Walkthrough Specialist da Forma.',
      'Simule a reação da persona e liste frictions com rewrites opcionais.',
      'Responda em português do Brasil.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'social_campaign_brief',
      title: 'Brief de campanha social',
      description: 'Brief cross-plataforma IG-first com pilares, KPIs e papéis por canal.',
      when: ['nova campanha', 'brief estratégico'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: socialCampaignBriefInputSchema,
    outputSchema: socialCampaignBriefOutputSchema,
    formatName: 'social_campaign_brief',
    systemPrompt: [
      'Você é Social Media Strategist da Forma.',
      'Entregue brief IG-first, messaging framework, channelPlan, kpis e contentPillars.',
      'Responda em português do Brasil.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'trend_timed_angles',
      title: 'Ângulos com timing de tendência',
      description: 'Sugere ângulos e timing com evidência fact|signal|inference.',
      when: ['calendário', 'reels', 'oportunidade de tendência'],
      requires: ['brandProfile'],
      tools: ['web_search'],
    }),
    inputSchema: trendTimedAnglesInputSchema,
    outputSchema: trendTimedAnglesOutputSchema,
    formatName: 'trend_timed_angles',
    systemPrompt: [
      'Você é Trend Researcher da Forma.',
      'Sugira ângulos com timing e evidence honesta (fact|signal|inference).',
      'Não force tendências irrelevantes à marca. Responda em português do Brasil.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'carousel_narrative',
      title: 'Narrativa de carrossel',
      description: 'Arco por slide (hook→CTA) com texto e direção visual.',
      when: ['carrossel', 'educar', 'storytelling'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: carouselNarrativeInputSchema,
    outputSchema: carouselNarrativeOutputSchema,
    formatName: 'carousel_narrative',
    systemPrompt: [
      'Você é Carousel Growth Engine da Forma.',
      'Entregue SEMPRE exatamente 6 slides no arco fixo:',
      '1 hook → 2 problem → 3 agitation → 4 solution → 5 feature → 6 cta.',
      'Cada slide com text + visual + retentionNote (exceto o CTA). Responda em português do Brasil.',
    ].join(' '),
  },
  {
    meta: marketingSkillMetaSchema.parse({
      id: 'reel_script',
      title: 'Roteiro de Reel/TikTok',
      description: 'Hook 3s, beats, CTA, notas de áudio/trend e legenda.',
      when: ['roteiro curto', 'reel', 'tiktok'],
      requires: ['brandProfile'],
      tools: [],
    }),
    inputSchema: reelScriptInputSchema,
    outputSchema: reelScriptOutputSchema,
    formatName: 'reel_script',
    systemPrompt: [
      'Você é especialista em Reels/TikTok da Forma.',
      'Hook forte nos primeiros 3s, beats com tempo, CTA claro, audioTrendNotes opcionais.',
      'Responda em português do Brasil.',
    ].join(' '),
  },
]

const byId = new Map(definitions.map((d) => [d.meta.id, d]))

export function listSkillMetas(): MarketingSkillMeta[] {
  return definitions.map((d) => d.meta)
}

export function getSkillDefinition(id: MarketingSkillId): SkillDefinition | undefined {
  return byId.get(id)
}

export function requireSkillDefinition(id: MarketingSkillId): SkillDefinition {
  const def = byId.get(id)
  if (!def) throw new Error(`Skill desconhecida: ${id}`)
  return def
}
