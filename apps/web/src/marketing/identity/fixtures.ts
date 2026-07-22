import type {
  BrandProfile,
  CompetitorAdSnapshot,
  MetaConnection,
  MetaInsightSyncResult,
} from './types'
import { META_CONNECT_V1_SCOPES } from './types'

const now = '2026-07-22T15:00:00.000Z'

export function fixtureBrandProfile(brandId: string): BrandProfile {
  return {
    id: `bp_${brandId}`,
    brandId,
    version: 1,
    status: 'validated',
    synthesis:
      'Marca direta que fala com donos de e-commerce no tom de consultoria prática, sem jargão de agência.',
    business: {
      offer: 'Studio de criativos e calendário de conteúdo para marcas DTC.',
      audience: 'Fundadores e heads de marketing de marcas digitais no Brasil.',
      stage: 'growth',
      differentiators: 'Voz evidenciada + Meta Connect read-only.',
      constraints: 'Sem prometer ROAS de terceiros.',
    },
    voice: {
      formality: 'semi-formal',
      rhythm: 'frases curtas, verbos no imperativo suave',
      contextLevel: 'assume que o leitor já roda ads',
      vocabulary: ['criativo', 'conta Meta', 'transparência'],
      colloquialisms: ['na prática', 'sem enrolação'],
      humor: 'leve',
      emojiPolicy: 'raro',
    },
    preferredTerms: ['conta conectada', 'importação assistida'],
    forbiddenTerms: ['ROAS do concorrente', 'gasto exato do rival'],
    exposureLimits: ['Não expor números de clientes sem consentimento.'],
    evidenceSamples: [
      {
        id: 'ev1',
        kind: 'caption',
        text: 'Métricas da sua conta Meta — não inventamos performance de terceiros.',
        patternsObserved: ['honestidade de fonte'],
        evidence: 'fact',
      },
    ],
    soundsLike: [
      {
        example: 'Conecte a conta para ver CTR e spend reais.',
        why: 'Diferencia métricas próprias de transparência pública.',
      },
    ],
    doesNotSoundLike: [
      {
        example: 'O ROAS do concorrente está em 4,2x.',
        why: 'Inventaria métrica que a Ad Library não entrega.',
      },
    ],
    instructionsForAgents: 'Sempre rotular a fonte dos dados. Nunca inventar ROAS de concorrente.',
    createdAt: now,
    updatedAt: now,
  }
}

export function fixtureMetaConnection(brandId: string, userId = 'user_identity'): MetaConnection {
  return {
    id: `mc_${brandId}`,
    brandId,
    userId,
    status: 'connected',
    scopes: [...META_CONNECT_V1_SCOPES],
    assets: {
      pageId: 'page_demo',
      pageName: 'Forma Demo',
      igUserId: 'ig_demo',
      igUsername: 'forma.demo',
      adAccountIds: ['act_demo_1'],
    },
    connectedAt: now,
    updatedAt: now,
    lastError: null,
  }
}

export function fixtureOwnedInsights(brandId: string): MetaInsightSyncResult {
  const connectionId = `mc_${brandId}`
  return {
    connectionId,
    syncedAt: now,
    rows: [
      {
        id: `ins_${brandId}_1`,
        connectionId,
        accountScope: 'owned',
        level: 'campaign',
        externalId: 'camp_owned_1',
        dateStart: '2026-07-01',
        dateStop: '2026-07-21',
        impressions: 42_000,
        reach: 28_500,
        clicks: 1_260,
        spend: 3_450.5,
        cpc: 2.74,
        cpm: 82.15,
        ctr: 3.0,
        purchases: 87,
        currency: 'BRL',
        rawMissing: [],
      },
    ],
    warnings: [],
  }
}

export function fixturePublicCompetitorAd(brandId: string): CompetitorAdSnapshot {
  return {
    id: `ad_public_${brandId}_1`,
    brandId,
    competitorName: 'Rival UE Demo',
    pageId: 'page_rival_eu',
    source: 'ads_archive_api',
    coverage: 'eu_commercial',
    adArchiveId: 'archive_eu_1',
    snapshotUrl: 'https://www.facebook.com/ads/library/?id=archive_eu_1',
    bodies: ['Frete grátis esta semana. Termos no site.'],
    platforms: ['facebook', 'instagram'],
    deliveryStart: '2026-06-01',
    deliveryStop: null,
    euTotalReach: 120_000,
    active: true,
    importedAt: now,
    notes: 'Reach UE de transparência — não é ROAS nem spend confirmado.',
  }
}

export function fixtureAssistedCompetitorAd(brandId: string): CompetitorAdSnapshot {
  return {
    id: `ad_assisted_${brandId}_1`,
    brandId,
    competitorName: 'Rival BR Demo',
    pageId: 'page_rival_br',
    source: 'assisted_import',
    coverage: 'assisted_recommended',
    snapshotUrl: 'https://www.facebook.com/ads/library/?id=assisted_br_1',
    bodies: ['Workshop online para lojistas. Vagas limitadas.'],
    platforms: ['instagram'],
    deliveryStart: '2026-07-10',
    deliveryStop: null,
    active: true,
    importedAt: now,
    notes: 'Importado manualmente — cobertura BR via API limitada.',
  }
}
