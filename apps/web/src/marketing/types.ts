import type {
  BrandResearchEvidence,
  BrandResearchInsight,
  BrandResearchReport,
  BrandResearchReportV2,
  BrandResearchSection,
  BrandResearchSnapshot,
  BrandResearchSource,
  BrandResearchSourceType,
  BrandResearchStage,
  BrandResearchStatus,
  BrandResearchStreamEvent,
  FormaCampaignLifecycle,
} from '@forma/contracts'

export type {
  BrandResearchEvidence,
  BrandResearchInsight,
  BrandResearchReport,
  BrandResearchReportV2,
  BrandResearchSection,
  BrandResearchSnapshot,
  BrandResearchSource,
  BrandResearchSourceType,
  BrandResearchStage,
  BrandResearchStatus,
  BrandResearchStreamEvent,
}

export type UserRole = 'user' | 'admin'

export type User = {
  id: string
  name: string
  email: string
  role: UserRole
}

export type AdminOverview = {
  users: number
  admins: number
  usersLast7Days: number
  usersLast30Days: number
  brands: number
  campaigns: number
  assets: number
  creatives: number
  activeSessions: number
  research: {
    idle: number
    running: number
    ready: number
    failed: number
  }
}

export type AdminUserSummary = {
  id: string
  email: string
  name: string
  role: UserRole
  createdAt: string
  brandCount: number
  campaignCount: number
  assetCount: number
  creativeCount: number
}

export type AssetKind = 'product' | 'reference' | 'logo' | 'generated' | 'logo-variation' | 'campaign-creative'

export type Asset = {
  id: string
  brandId: string
  name: string
  kind: AssetKind
  mimeType?: string
  dataUrl?: string
  url?: string
  contentUrl?: string
  notes?: string
  width?: number
  height?: number
  createdAt?: string
}

export type Brand = {
  id: string
  name: string
  website?: string
  socialLinks?: string[]
  description?: string
  industry?: string
  audience?: string
  offer?: string
  voice?: string
  differentiators?: string
  proofPoints?: string
  visualStyle?: string
  guardrails?: string
  preferredTerms?: string[]
  forbiddenTerms?: string[]
  country?: string
  language?: string
  timezone?: string
  channels?: string[]
  defaultCta?: string
  palette?: string[]
  research?: BrandResearchSnapshot
  assets?: Asset[]
  createdAt?: string
  updatedAt?: string
}

export type BrandInput = Omit<Brand, 'id' | 'research' | 'assets' | 'createdAt' | 'updatedAt'>

export type CampaignAsset = Pick<Asset, 'id' | 'name' | 'kind' | 'dataUrl' | 'url' | 'contentUrl' | 'mimeType'>

export type GenerationAspectRatio = '1:1' | '16:9' | '9:16' | '4:5' | '2:3' | '4:3' | '3:4'

export type CampaignPlacement =
  | 'instagram-feed'
  | 'instagram-story'
  | 'instagram-reels'
  | 'linkedin-feed-square'
  | 'linkedin-feed-landscape'
  | 'tiktok-video'
  | 'facebook-feed'
  | 'facebook-story'
  | 'pinterest-pin'
  | 'youtube-video'
  | 'youtube-shorts'
  | 'social-feed'
  | 'custom'

export type CampaignPlacementPreset = {
  placement: CampaignPlacement
  label: string
  channel: string
  aspectRatio: GenerationAspectRatio
  width: number
  height: number
}

export type CampaignCreativeVariant = {
  id: string
  placement: CampaignPlacement
  aspectRatio: GenerationAspectRatio
  assetId: string
  url: string
  width?: number
  height?: number
  includeLogo: boolean
  createdAt?: string
  updatedAt?: string
}

export type CampaignResource = {
  assetId: string
  role: 'product' | 'reference' | 'logo' | 'creative'
  notes?: string
}

export type CampaignPost = {
  contentPieceId?: string
  id: string
  assetIds?: string[]
  title?: string
  channel?: string
  scheduledAt?: string
  date?: string
  time?: string
  status?: string
  format?: string
  copy?: string
  caption?: string
  cta?: string
  hashtags?: string[] | string
  creativeBrief?: string
  briefing?: string
  pillar?: string
  hook?: string
  altText?: string
  utm?: string | Record<string, string>
  creativeUrl?: string
  creativeAssetId?: string
  creativeAsset?: CampaignAsset
  creativeVariants?: CampaignCreativeVariant[]
  suggestedPlacements?: CampaignPlacementPreset[]
}

export type CampaignPlan = {
  summary?: string
  strategy?: string
  rationale?: string
  bigIdea?: string
  audienceInsight?: string
  conversionStrategy?: string
  cadenceRationale?: string
  creativeDirection?: string
  kpis?: string[] | Record<string, string> | string
  pillars?: Array<string | { name?: string; title?: string; description?: string }>
  posts?: CampaignPost[]
  schedule?: CampaignPost[]
}

export type Campaign = {
  id: string
  brandId: string
  name: string
  title?: string
  objective?: string
  theme?: string
  offer?: string
  channels?: string[]
  startDate?: string
  endDate?: string
  frequency?: string
  notes?: string
  /** Structured social brief that seeds plan generation. */
  strategyBrief?: {
    bigIdea: string
    audienceInsight: string
    messagingFramework: string[]
    channelPlan: Array<{ channel: string; role: string; formats: string[] }>
    kpis: string[]
    contentPillars: string[]
    watchouts: string[]
  }
  status?: string
  /** Forma performance lifecycle — orthogonal to planning `status`. */
  lifecycle?: FormaCampaignLifecycle
  assetIds?: string[]
  resources?: CampaignResource[]
  assets?: CampaignAsset[]
  brand?: Brand
  plan?: CampaignPlan | null
  posts?: CampaignPost[]
  createdAt?: string
  updatedAt?: string
}

export type CampaignInput = Omit<Campaign, 'id' | 'brand' | 'assets' | 'plan' | 'createdAt' | 'updatedAt' | 'status'>

export type ApiList<T> = T[] | { items?: T[]; data?: T[] }

export const CHANNELS = ['Instagram', 'LinkedIn', 'TikTok', 'Facebook', 'Pinterest', 'YouTube'] as const

export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  product: 'Produto',
  reference: 'Referência',
  logo: 'Logo',
  generated: 'Gerado no estúdio',
  'logo-variation': 'Variação de logo',
  'campaign-creative': 'Criativo de campanha',
}
