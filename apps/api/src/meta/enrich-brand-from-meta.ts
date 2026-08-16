/**
 * Pull owned Meta Graph signals into Brand + BrandProfile + IG audit draft.
 * Deterministic fill first; optional LLM pass for voice + full audit scores.
 */
import { randomUUID } from 'node:crypto'
import type {
  BrandProfile,
  BrandProfileDraft,
  IgAudit,
  MetaConnection,
} from '@forma/contracts'
import type OpenAI from 'openai'
import { createBrandProfile } from '../brand-profile/brand-profile-service.js'
import type { BrandProfileRepository } from '../brand-profile/brand-profile-repository.js'
import type { BrandRecord, BrandWrite, DomainRepository } from '../domain-repository.js'
import type { GraphIgProfileClient, GraphIgProfileSnapshot } from '../ig-audit/graph-ig-profile-client.js'
import { createIgAudit } from '../ig-audit/ig-audit-service.js'
import type { IgAuditRepository } from '../ig-audit/ig-audit-repository.js'
import {
  buildGraphSeedNotes,
  seedIgAuditScoresFromGraph,
} from '../ig-audit/seed-ig-audit-from-graph.js'
import type { MetaConnectRepository } from './meta-connect-repository.js'
import type { GraphPageClient, GraphPageSnapshot } from './graph-page-client.js'
import {
  mergeAuditScores,
  runMetaLlmEnrichment,
  type MetaLlmEnrichment,
} from './llm-meta-enrichment.js'

export type MetaBrandEnrichmentResult = {
  brand: BrandRecord
  profile: BrandProfile | null
  audit: IgAudit | null
  applied: string[]
  llmUsed: boolean
  ig: GraphIgProfileSnapshot | null
  page: GraphPageSnapshot | null
}

export type EnrichBrandFromMetaDeps = {
  repository: DomainRepository
  metaConnectRepository: MetaConnectRepository
  igProfileClient: GraphIgProfileClient
  pageClient?: GraphPageClient
  brandProfileRepository?: BrandProfileRepository
  igAuditRepository?: IgAuditRepository
  openAI?: OpenAI
  openAIModel?: string
  now?: () => string
  newId?: () => string
}

function clip(value: string | undefined, max: number) {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) return ''
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed
}

function uniqueUrls(urls: string[], max = 12): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of urls) {
    const url = raw.trim()
    if (!url) continue
    const key = url.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(url)
    if (out.length >= max) break
  }
  return out
}

function instagramUrl(username?: string | null): string | null {
  const handle = username?.trim().replace(/^@+/, '')
  if (!handle) return null
  return `https://instagram.com/${handle}`
}

function facebookUrl(page: GraphPageSnapshot | null, pageId?: string | null): string | null {
  if (page?.link?.trim()) return page.link.trim()
  const id = pageId?.trim()
  if (!id) return null
  return `https://facebook.com/${id}`
}

function brandToWrite(brand: BrandRecord): BrandWrite {
  return {
    name: brand.name,
    website: brand.website,
    description: brand.description,
    socialLinks: brand.socialLinks,
    industry: brand.industry,
    audience: brand.audience,
    offer: brand.offer,
    voice: brand.voice,
    differentiators: brand.differentiators,
    proofPoints: brand.proofPoints,
    visualStyle: brand.visualStyle,
    guardrails: brand.guardrails,
    preferredTerms: brand.preferredTerms,
    forbiddenTerms: brand.forbiddenTerms,
    country: brand.country,
    language: brand.language,
    timezone: brand.timezone,
    channels: brand.channels,
    defaultCta: brand.defaultCta,
    palette: brand.palette,
  }
}

function applyDeterministicBrandPatch(
  brand: BrandRecord,
  connection: MetaConnection,
  ig: GraphIgProfileSnapshot | null,
  page: GraphPageSnapshot | null,
): { write: BrandWrite; applied: string[] } {
  const write = brandToWrite(brand)
  const applied: string[] = []

  const social = [...(write.socialLinks ?? [])]
  const igLink = instagramUrl(ig?.username ?? connection.assets.igUsername)
  if (igLink && !social.some((url) => /instagram\.com/i.test(url))) {
    social.push(igLink)
    applied.push('Perfil Instagram')
  }
  const fbLink = facebookUrl(page, connection.assets.pageId)
  if (fbLink && !social.some((url) => /facebook\.com|fb\.com/i.test(url))) {
    social.push(fbLink)
    applied.push('Página Facebook')
  }
  write.socialLinks = uniqueUrls(social)

  const website = ig?.website?.trim() || page?.website?.trim() || ''
  if (!write.website?.trim() && website) {
    write.website = website.slice(0, 2_048)
    applied.push('Site do perfil')
  }

  const descriptionSource = ig?.biography?.trim() || page?.about?.trim() || page?.description?.trim() || ''
  if (!write.description?.trim() && descriptionSource.length >= 10) {
    write.description = clip(descriptionSource, 4_000)
    applied.push('Descrição a partir da bio/about')
  }

  const channels = [...(write.channels ?? [])]
  if (ig && !channels.some((channel) => /instagram/i.test(channel))) {
    channels.push('Instagram')
    applied.push('Canal Instagram')
  }
  if ((page || connection.assets.pageId) && !channels.some((channel) => /facebook/i.test(channel))) {
    channels.push('Facebook')
    applied.push('Canal Facebook')
  }
  write.channels = [...new Set(channels)].slice(0, 12)

  if (!write.industry?.trim() && page?.category?.trim()) {
    write.industry = clip(page.category, 120)
    applied.push('Segmento (categoria da Page)')
  }

  return { write, applied }
}

function applyLlmBrandPatch(
  write: BrandWrite,
  llm: MetaLlmEnrichment,
  applied: string[],
): BrandWrite {
  const next = { ...write }
  if (!next.voice?.trim() && llm.voiceSummary) {
    next.voice = clip(
      [llm.formality, llm.rhythm, llm.contextLevel, llm.voiceSummary].filter(Boolean).join(' · '),
      1_500,
    )
    applied.push('Voz a partir das legendas (LLM)')
  }
  if (!next.offer?.trim() && llm.offerHint?.trim()) {
    next.offer = clip(llm.offerHint, 2_000)
    applied.push('Oferta inferida da presença (LLM)')
  }
  if (!next.audience?.trim() && llm.audienceHint?.trim()) {
    next.audience = clip(llm.audienceHint, 2_000)
    applied.push('Público inferido da presença (LLM)')
  }
  if (!(next.preferredTerms?.length) && llm.preferredTerms.length) {
    next.preferredTerms = llm.preferredTerms.slice(0, 50)
    applied.push('Termos preferidos (LLM)')
  }
  if (!(next.forbiddenTerms?.length) && llm.forbiddenTerms.length) {
    next.forbiddenTerms = llm.forbiddenTerms.slice(0, 50)
    applied.push('Termos a evitar (LLM)')
  }
  return next
}

function buildProfileDraftFromMeta(input: {
  brandId: string
  brand: BrandRecord
  ig: GraphIgProfileSnapshot | null
  page: GraphPageSnapshot | null
  llm: MetaLlmEnrichment | null
  existing: BrandProfile | null
}): BrandProfileDraft {
  const captions = (input.ig?.media ?? [])
    .map((item) => item.caption?.trim())
    .filter((caption): caption is string => Boolean(caption))
    .slice(0, 6)

  const bio = input.ig?.biography?.trim() || input.page?.about?.trim() || ''
  const evidenceSamples = [
    bio
      ? {
          id: input.existing?.evidenceSamples.find((item) => item.kind === 'bio')?.id ?? `ev_meta_bio_${input.brandId}`,
          kind: 'bio' as const,
          text: clip(bio, 2_000),
          patternsObserved: ['bio_meta'],
          evidence: 'fact' as const,
        }
      : null,
    ...captions.slice(0, 3).map((caption, index) => ({
      id: `ev_meta_caption_${index}_${input.brandId}`,
      kind: 'caption' as const,
      text: clip(caption, 2_000),
      patternsObserved: ['caption_meta'],
      evidence: 'fact' as const,
    })),
  ].filter(Boolean) as BrandProfileDraft['evidenceSamples']

  const synthesisParts = [
    input.existing?.synthesis,
    input.brand.description,
    bio ? `Presença IG/FB: ${clip(bio, 400)}` : null,
    input.ig?.followersCount != null ? `${input.ig.followersCount} seguidores no Instagram (Graph).` : null,
    input.page?.fanCount != null ? `${input.page.fanCount} curtidas na Page (Graph).` : null,
  ].filter(Boolean)

  const voice = input.llm
    ? {
        formality: input.llm.formality,
        rhythm: input.llm.rhythm,
        contextLevel: input.llm.contextLevel,
        vocabulary: [],
        colloquialisms: [],
      }
    : input.existing?.voice ?? {
        formality: 'próxima',
        rhythm: 'frases médias',
        contextLevel: 'assume contexto geral do mercado',
        vocabulary: [],
        colloquialisms: [],
      }

  return {
    brandId: input.brandId,
    synthesis: clip(synthesisParts.join(' '), 2_000) || `Marca ${input.brand.name}`,
    business: {
      offer: input.llm?.offerHint?.trim() || input.brand.offer || input.existing?.business.offer || 'Oferta a detalhar',
      audience: input.llm?.audienceHint?.trim() || input.brand.audience || input.existing?.business.audience || 'Público a detalhar',
      stage: input.existing?.business.stage || 'awareness',
      differentiators: input.brand.differentiators || input.existing?.business.differentiators,
    },
    voice,
    preferredTerms: input.llm?.preferredTerms?.length
      ? input.llm.preferredTerms
      : input.brand.preferredTerms?.length
        ? input.brand.preferredTerms
        : input.existing?.preferredTerms ?? [],
    forbiddenTerms: input.llm?.forbiddenTerms?.length
      ? input.llm.forbiddenTerms
      : input.brand.forbiddenTerms?.length
        ? input.brand.forbiddenTerms
        : input.existing?.forbiddenTerms ?? [],
    evidenceSamples,
    soundsLike: input.llm
      ? [{ example: input.llm.soundsLikeExample, why: input.llm.soundsLikeWhy }]
      : captions[0]
        ? [{ example: clip(captions[0], 500), why: 'Legenda recente do Instagram conectado.' }]
        : input.existing?.soundsLike ?? [],
    doesNotSoundLike: input.llm
      ? [{ example: input.llm.doesNotSoundLikeExample, why: input.llm.doesNotSoundLikeWhy }]
      : input.existing?.doesNotSoundLike ?? [],
    repertoireNotes: input.existing?.repertoireNotes,
    exposureLimits: input.existing?.exposureLimits ?? [],
  }
}

export async function enrichBrandFromMeta(
  userId: string,
  brandId: string,
  deps: EnrichBrandFromMetaDeps,
): Promise<MetaBrandEnrichmentResult> {
  const now = deps.now?.() ?? new Date().toISOString()
  const newId = deps.newId ?? (() => randomUUID())
  const applied: string[] = []

  const brand = await deps.repository.getBrand(userId, brandId)
  if (!brand) throw new Error('Marca não encontrada.')

  const connection = await deps.metaConnectRepository.getConnectionForBrand(brandId)
  if (!connection || connection.status !== 'connected') {
    throw Object.assign(new Error('Conecte a Meta antes de enriquecer a marca.'), { code: 'META_CONNECTION_NOT_READY' })
  }
  if (connection.userId !== userId) {
    throw Object.assign(new Error('Conexão Meta não pertence a este usuário.'), { code: 'FORBIDDEN' })
  }

  const token = await deps.metaConnectRepository.get(connection.id)
  if (!token?.accessToken) {
    throw Object.assign(new Error('Token Meta ausente. Reconecte a conta.'), { code: 'META_TOKEN_MISSING' })
  }

  let ig: GraphIgProfileSnapshot | null = null
  const igUserId = connection.assets.igUserId?.trim()
  if (igUserId) {
    ig = await deps.igProfileClient.fetchOwnedProfile({
      igUserId,
      accessToken: token.accessToken,
    })
    applied.push('Perfil Instagram lido do Graph')
  }

  let page: GraphPageSnapshot | null = null
  const pageId = connection.assets.pageId?.trim()
  if (pageId && deps.pageClient) {
    try {
      page = await deps.pageClient.fetchOwnedPage({
        pageId,
        accessToken: token.accessToken,
      })
      applied.push('Página Facebook lida do Graph')
    } catch {
      // Page fields optional — IG alone is enough.
    }
  }

  if (!ig && !page) {
    throw Object.assign(
      new Error('Conexão Meta sem Instagram Business nem Page utilizável para enriquecimento.'),
      { code: 'META_ASSETS_EMPTY' },
    )
  }

  let { write, applied: brandApplied } = applyDeterministicBrandPatch(brand, connection, ig, page)
  applied.push(...brandApplied)

  let llm: MetaLlmEnrichment | null = null
  let llmUsed = false
  if (deps.openAI) {
    try {
      llm = await runMetaLlmEnrichment({
        client: deps.openAI,
        model: deps.openAIModel?.trim() || 'gpt-5.5',
        brandName: brand.name,
        ig,
        page,
      })
      llmUsed = true
      write = applyLlmBrandPatch(write, llm, applied)
      applied.push('Análise LLM da presença Meta')
    } catch {
      // Graph fill still valuable without LLM.
    }
  }

  const updatedBrand = await deps.repository.updateBrand(userId, brandId, write)
  if (!updatedBrand) throw new Error('Falha ao salvar marca enriquecida.')

  let profile: BrandProfile | null = null
  if (deps.brandProfileRepository) {
    const existing = await deps.brandProfileRepository.getByBrandId(userId, brandId)
    const draft = buildProfileDraftFromMeta({
      brandId,
      brand: updatedBrand,
      ig,
      page,
      llm,
      existing,
    })
    const next = createBrandProfile(draft, {
      id: existing?.id ?? newId(),
      now,
      previousVersion: existing?.version ?? null,
      previousEvidence: existing?.evidenceSamples,
      validate: false,
    })
    const stamped = existing
      ? { ...next, createdAt: existing.createdAt, updatedAt: now }
      : next
    profile = await deps.brandProfileRepository.save(userId, stamped)
    applied.push(existing ? 'Perfil atualizado com evidências Meta' : 'Perfil criado com evidências Meta')
  }

  let audit: IgAudit | null = null
  if (deps.igAuditRepository && ig) {
    const heuristic = seedIgAuditScoresFromGraph(ig)
    const scores = llm
      ? mergeAuditScores(llm.auditScores, heuristic)
      : [
          ...heuristic,
          {
            dimension: 'voice_consistency' as const,
            score: 4,
            note: 'Sem LLM — revise consistência de voz nas legendas recentes.',
          },
          {
            dimension: 'highlights' as const,
            score: 2,
            note: 'Graph não expõe highlights — revise manualmente no app.',
          },
        ]
    const handle = ig.username
      ? `@${ig.username.replace(/^@+/, '')}`
      : connection.assets.igUsername
        ? `@${connection.assets.igUsername.replace(/^@+/, '')}`
        : undefined
    const notes = llm?.auditNotes
      ?? buildGraphSeedNotes(ig)
    audit = await deps.igAuditRepository.save(createIgAudit({
      id: newId(),
      brandId,
      handle,
      scores,
      notes,
      status: 'draft',
      now,
    }))
    applied.push(llmUsed ? 'Auditoria IG gerada (LLM + Graph)' : 'Auditoria IG gerada (Graph)')
  }

  return {
    brand: updatedBrand,
    profile,
    audit,
    applied: [...new Set(applied)],
    llmUsed,
    ig,
    page,
  }
}
