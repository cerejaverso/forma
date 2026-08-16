import 'dotenv/config'
import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { AuthService, resolveAuthSecret } from './auth.js'
import { createOpenAIBrandResearchService } from './brand-research-service.js'
import {
  createOpenAICampaignService,
  createPreviewCampaignService,
} from './campaign-service.js'
import { createDatabase, migrateDatabase } from './database.js'
import { createOpenAIClient, createOpenAIImageService } from './image-service.js'
import { createOpenAILogoDescribeService } from './logo-describe-service.js'
import { createGraphAdsLibraryClient } from './meta/graph-ads-library-client.js'
import { createGraphBusinessDiscoveryClient } from './meta/business-discovery-client.js'
import { createGraphIgInsightsClient } from './meta/ig-insights-client.js'
import { createGraphInsightsClient } from './meta/graph-insights-client.js'
import { createGraphIgProfileClient } from './ig-audit/graph-ig-profile-client.js'

function readInteger(name: string, fallback: number, minimum: number, maximum: number) {
  const rawValue = process.env[name]
  if (rawValue === undefined || rawValue === '') return fallback

  const value = Number(rawValue)
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} deve ser um inteiro entre ${minimum} e ${maximum}.`)
  }
  return value
}

function readAllowedOrigins(production: boolean) {
  const value = process.env.WEB_ORIGINS ?? '*'
  if (production && value.trim() === '*') {
    throw new Error('WEB_ORIGINS deve listar origens explícitas em produção.')
  }
  return value.trim() === '*'
    ? '*' as const
    : value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
}

async function main() {
  const production = process.env.NODE_ENV === 'production'
  const port = readInteger('PORT', 8787, 1, 65_535)
  const hostname = process.env.HOST ?? '127.0.0.1'
  const timeoutMs = readInteger('OPENAI_TIMEOUT_MS', 180_000, 1_000, 600_000)
  const generationRateLimitMax = readInteger('GENERATION_RATE_LIMIT_MAX', 30, 1, 1_000)
  const generationRateLimitWindowMs = readInteger(
    'GENERATION_RATE_LIMIT_WINDOW_MS',
    60_000,
    1_000,
    3_600_000,
  )
  const brandResearchMaxToolCalls = readInteger(
    'OPENAI_BRAND_RESEARCH_MAX_TOOL_CALLS',
    20,
    1,
    100,
  )
  const databaseUrl = process.env.TURSO_URL?.trim() || (production ? '' : ':memory:')
  if (!databaseUrl) throw new Error('TURSO_URL é obrigatório em produção.')
  if (databaseUrl === ':memory:') {
    console.warn('TURSO_URL não configurado; usando banco em memória sem persistência.')
  }

  const database = createDatabase({
    url: databaseUrl,
    authToken: process.env.TURSO_TOKEN,
  })
  await migrateDatabase(database)

  const authSecret = resolveAuthSecret({
    configuredSecret: process.env.AUTH_SECRET,
    nodeEnv: process.env.NODE_ENV,
  })
  const authService = new AuthService({
    database,
    secret: authSecret,
  })

  const openAIClient = process.env.OPENAI_API_KEY
    ? createOpenAIClient({
        apiKey: process.env.OPENAI_API_KEY,
        timeoutMs,
      })
    : undefined
  const imageService = openAIClient ? createOpenAIImageService(openAIClient) : undefined
  const campaignService = openAIClient
    ? createOpenAICampaignService({
        client: openAIClient,
        model: process.env.OPENAI_CAMPAIGN_MODEL?.trim() || 'gpt-5.6-terra',
      })
    : createPreviewCampaignService()
  const brandResearchService = openAIClient
    ? createOpenAIBrandResearchService({
        client: openAIClient,
        model: process.env.OPENAI_BRAND_RESEARCH_MODEL?.trim() || 'gpt-5.5',
        maxToolCalls: brandResearchMaxToolCalls,
      })
    : undefined
  const logoDescribeService = openAIClient
    ? createOpenAILogoDescribeService({
        client: openAIClient,
        model: process.env.OPENAI_LOGO_DESCRIBE_MODEL?.trim() ||
          process.env.OPENAI_BRAND_RESEARCH_MODEL?.trim() ||
          'gpt-5.5',
      })
    : undefined

  const app = createApp({
    database,
    authService,
    imageService,
    campaignService,
    brandResearchService,
    logoDescribeService,
    metaTokenEncryptionKey:
      process.env.META_TOKEN_ENCRYPTION_KEY?.trim() || authSecret,
    insightsClient: createGraphInsightsClient(),
    igInsightsClient: createGraphIgInsightsClient(),
    businessDiscoveryClient: createGraphBusinessDiscoveryClient(),
    adsLibraryClient: createGraphAdsLibraryClient(),
    igProfileClient: createGraphIgProfileClient(),
    openAIClient,
    openAIMetaEnrichModel:
      process.env.OPENAI_META_ENRICH_MODEL?.trim() ||
      process.env.OPENAI_BRAND_RESEARCH_MODEL?.trim() ||
      'gpt-5.5',
    openAIMarketingSkillsModel:
      process.env.OPENAI_MARKETING_SKILLS_MODEL?.trim() ||
      process.env.OPENAI_BRAND_RESEARCH_MODEL?.trim() ||
      'gpt-5.5',
    allowedOrigins: readAllowedOrigins(production),
    production,
    generationRateLimit: {
      maxRequests: generationRateLimitMax,
      windowMs: generationRateLimitWindowMs,
    },
  })

  const server = serve({
    fetch: app.fetch,
    hostname,
    port,
  }, (info) => {
    console.log(`Forma API listening on http://${info.address}:${info.port}`)
    if (!imageService) {
      console.warn('OPENAI_API_KEY não configurada; campanhas usam preview e criativos retornam 503.')
    }
  })

  const shutdown = () => {
    server.close(() => {
      database.close()
      process.exit(0)
    })
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

void main().catch((error) => {
  console.error('Não foi possível iniciar a Forma API.', error)
  process.exitCode = 1
})
