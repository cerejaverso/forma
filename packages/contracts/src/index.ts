import { z } from 'zod'

export const IMAGE_MODEL = 'gpt-image-2' as const
export const MAX_INPUTS = 16
export const MAX_INPUT_IMAGE_BYTES = 12 * 1024 * 1024
export const MAX_TOTAL_IMAGE_BYTES = 48 * 1024 * 1024

export const referenceRoleSchema = z.enum([
  'include',
  'reference',
  'style',
  'background',
])

export type ReferenceRole = z.infer<typeof referenceRoleSchema>

export const generationAspectRatioSchema = z.enum([
  '1:1',
  '16:9',
  '9:16',
  '4:5',
  '2:3',
  '4:3',
  '3:4',
])

export type GenerationAspectRatio = z.infer<typeof generationAspectRatioSchema>

const roleInstructions: Record<ReferenceRole, string> = {
  include: 'o elemento principal desta imagem deve aparecer no resultado',
  reference: 'usar como referência visual e contextual, sem copiar literalmente',
  style: 'transferir a linguagem visual, paleta, luz e materialidade',
  background: 'usar o cenário e a composição como fundo da imagem final',
}

const dataUrlPattern = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/

function estimateDataUrlBytes(dataUrl: string) {
  const payload = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0
  return Math.floor((payload.length * 3) / 4) - padding
}

function cameraDepthToMeters(depth: number) {
  const normalized = Math.min(100, Math.max(0, depth)) / 100
  return 0.5 + normalized * 9.5
}

function cameraShotLabel(depth: number) {
  if (depth <= 18) return 'extreme close-up / macro framing'
  if (depth <= 35) return 'close shot'
  if (depth <= 58) return 'medium shot'
  if (depth <= 78) return 'wide shot'
  return 'very wide establishing shot'
}

export const imageSizeSchema = z.string().regex(/^\d{2,4}x\d{2,4}$/).superRefine((value, context) => {
  const [width, height] = value.split('x').map(Number)
  const longEdge = Math.max(width, height)
  const shortEdge = Math.min(width, height)
  const pixels = width * height

  if (
    width % 16 !== 0 ||
    height % 16 !== 0 ||
    longEdge > 3840 ||
    longEdge / shortEdge > 3 ||
    pixels < 655_360 ||
    pixels > 8_294_400
  ) {
    context.addIssue({
      code: 'custom',
      message: 'Tamanho inválido para o GPT Image 2.',
    })
  }
})

export const generationInputSchema = z.object({
  key: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/),
  role: referenceRoleSchema,
  instruction: z.string().trim().max(1_000),
  image: z.string().refine((value) => dataUrlPattern.test(value), {
    message: 'Use uma data URL PNG, JPEG ou WebP.',
  }).refine((value) => estimateDataUrlBytes(value) <= MAX_INPUT_IMAGE_BYTES, {
    message: 'A imagem excede o limite de 12 MB.',
  }),
}).strict()

export const imageGenerationRequestSchema = z.object({
  version: z.literal(1),
  model: z.literal(IMAGE_MODEL),
  prompt: z.string().trim().min(1).max(32_000),
  compiledPrompt: z.string().max(32_000).optional(),
  size: imageSizeSchema,
  quality: z.enum(['low', 'medium', 'high', 'auto']),
  output: z.object({
    format: z.enum(['png', 'jpeg', 'webp']),
    compression: z.number().int().min(0).max(100).optional(),
    aspectRatio: generationAspectRatioSchema.optional(),
  }).strict(),
  camera: z.object({
    yaw: z.number().min(-180).max(180),
    pitch: z.number().min(-55).max(55),
    depth: z.number().min(0).max(100),
  }).strict().optional(),
  lighting: z.object({
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    angle: z.number().min(-360).max(360),
    distance: z.number().min(0).max(100),
    intensity: z.number().min(0).max(100),
    softness: z.number().min(0).max(100),
  }).strict().optional(),
  inputs: z.array(generationInputSchema).max(MAX_INPUTS),
}).strict().superRefine((value, context) => {
  const seenKeys = new Set<string>()

  value.inputs.forEach((input, index) => {
    if (seenKeys.has(input.key)) {
      context.addIssue({
        code: 'custom',
        path: ['inputs', index, 'key'],
        message: 'Cada imagem precisa ter uma chave única.',
      })
    }
    seenKeys.add(input.key)
  })

  const totalBytes = value.inputs.reduce(
    (total, input) => total + estimateDataUrlBytes(input.image),
    0,
  )
  if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
    context.addIssue({
      code: 'custom',
      path: ['inputs'],
      message: 'As imagens excedem o limite total de 48 MB.',
    })
  }

  if (compileImagePrompt(value).length > 32_000) {
    context.addIssue({
      code: 'custom',
      path: ['prompt'],
      message: 'O prompt compilado excede 32.000 caracteres.',
    })
  }
})

export type ImageGenerationRequest = z.infer<typeof imageGenerationRequestSchema>

export const imageGenerationResponseSchema = z.object({
  requestId: z.string().min(1),
  providerRequestId: z.string().min(1).optional(),
  model: z.literal(IMAGE_MODEL),
  operation: z.enum(['generate', 'edit']),
  imageBase64: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  format: z.enum(['PNG', 'JPEG', 'WEBP']),
})

export type ImageGenerationResponse = z.infer<typeof imageGenerationResponseSchema>

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryable: z.boolean(),
    requestId: z.string(),
    details: z.array(z.object({
      path: z.string(),
      message: z.string(),
    })).optional(),
  }),
})

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>

export function compileImagePrompt(
  request: Pick<ImageGenerationRequest, 'prompt' | 'inputs'> & Partial<
    Pick<ImageGenerationRequest, 'camera' | 'lighting' | 'output' | 'size'>
  >,
) {
  const inputGuide = request.inputs.map((input, index) => {
    const specificInstruction = input.instruction
      ? ` Instrução específica: ${input.instruction}`
      : ''

    return `${index + 1}. [${input.key}] ${roleInstructions[input.role]}.${specificInstruction}`
  }).join('\n')

  const cameraGuide = request.camera
    ? (() => {
      const distanceMeters = cameraDepthToMeters(request.camera.depth)

      return [
        '<CAMERA_CONTROL>',
        'MANDATORY: Treat these camera controls as hard scene constraints, not style suggestions.',
        `Horizontal orbit around the subject: ${Math.round(request.camera.yaw)} degrees. Move the virtual camera around the object to this azimuth; do not rotate the object to fake the angle.`,
        `Vertical camera angle: ${Math.round(request.camera.pitch)} degrees. Negative pitch means the camera is above the subject looking down. Positive pitch means the camera is below the subject looking up.`,
        `Camera distance from the main object: ${distanceMeters.toFixed(1)} meters. This should read as a ${cameraShotLabel(request.camera.depth)}.`,
        'Depth/framing must visibly change with distance: near distances crop tighter and emphasize perspective; far distances show more environment around the object.',
        'Interpret these as camera and framing instructions, not as instructions to rotate the subject.',
        'If the source image conflicts with the requested camera, the requested camera wins.',
        '</CAMERA_CONTROL>',
      ].join('\n')
    })()
    : ''

  const lightingGuide = request.lighting
    ? [
        '<LIGHTING_CONTROL>',
        'MANDATORY: Treat these lighting controls as hard scene constraints, not mood suggestions.',
        `Primary light direction around the subject: ${Math.round(request.lighting.angle)} degrees. The brightest highlights must come from this direction and the main cast shadow must fall away from it.`,
        `Primary light color: ${request.lighting.color.toUpperCase()}. Tint highlights and lit surfaces with this color; do not replace it with generic white/purple/blue lighting unless requested by the text brief.`,
        `Primary light distance: ${Math.round(request.lighting.distance)}%. Lower values mean close light with stronger falloff; higher values mean more distant/parallel light.`,
        `Primary light intensity: ${Math.round(request.lighting.intensity)}%.`,
        `Primary light softness: ${Math.round(request.lighting.softness)}%.`,
        'Match shadow direction, shadow hardness, highlight falloff, and contrast to these lighting controls. The light position and color must be visible in the final image.',
        '</LIGHTING_CONTROL>',
      ].join('\n')
    : ''

  const outputGuide = request.output?.aspectRatio
    ? [
        '<OUTPUT_CONTROL>',
        `Aspect ratio: ${request.output.aspectRatio}.`,
        request.size ? `Exact output canvas size requested by the API: ${request.size} pixels.` : '',
        'MANDATORY: Fill the entire output canvas in this aspect ratio. Do not return a cropped preview, letterboxed image, square composition, border, collage, split layout, or UI mockup.',
        'Return one polished final image with no watermark, no UI overlays, no border, and no split layout.',
        '</OUTPUT_CONTROL>',
      ].filter(Boolean).join('\n')
    : ''

  return [
    request.prompt,
    inputGuide ? `Como usar as imagens de entrada:\n${inputGuide}` : '',
    cameraGuide,
    lightingGuide,
    outputGuide,
  ].filter(Boolean).join('\n\n')
}

// Marketing workspace contracts -------------------------------------------------

const identifierSchema = z.string().trim().min(1, 'Identificador inválido.').max(128)
const shortLabelSchema = z.string().trim().min(1, 'Preencha este campo.').max(120)
const optionalShortLabelSchema = z.string().trim().min(1, 'Não use um valor vazio.').max(120).optional()
const isoDateSchema = z.string().regex(
  /^\d{4}-\d{2}-\d{2}$/,
  'Use uma data no formato AAAA-MM-DD.',
).refine((value) => {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
}, 'Informe uma data válida.')
const isoDateTimeSchema = z.string().datetime({
  offset: true,
  message: 'Use uma data e hora ISO 8601 com fuso horário.',
})

function hasUniqueStrings(values: string[]) {
  return new Set(values.map((value) => value.trim().toLocaleLowerCase('pt-BR'))).size === values.length
}

function isKnownTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: value }).format()
    return true
  } catch {
    return false
  }
}

function validateCampaignAliases(
  value: {
    name?: string
    title?: string
    frequency?: string
    postsPerWeek?: number
    startDate: string
    endDate: string
  },
  context: z.RefinementCtx,
) {
  if (!value.name && !value.title) {
    context.addIssue({
      code: 'custom',
      path: ['name'],
      message: 'Informe o nome da campanha.',
    })
  }

  if (!value.frequency && value.postsPerWeek === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['frequency'],
      message: 'Informe a frequência ou a quantidade de posts por semana.',
    })
  }

  if (value.endDate < value.startDate) {
    context.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: 'A data final deve ser igual ou posterior à data inicial.',
    })
  }
}

export const passwordSchema = z.string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.')

export const registerRequestSchema = z.object({
  name: z.string().trim()
    .min(2, 'Informe seu nome com pelo menos 2 caracteres.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
  email: z.string().trim().toLowerCase()
    .email('Informe um e-mail válido.')
    .max(254, 'O e-mail deve ter no máximo 254 caracteres.'),
  password: passwordSchema,
}).strict()

export type RegisterRequest = z.infer<typeof registerRequestSchema>
export const authRegisterRequestSchema = registerRequestSchema
export type AuthRegisterRequest = RegisterRequest

export const loginRequestSchema = z.object({
  email: z.string().trim().toLowerCase()
    .email('Informe um e-mail válido.')
    .max(254, 'O e-mail deve ter no máximo 254 caracteres.'),
  password: z.string().min(1, 'Informe sua senha.').max(72, 'A senha deve ter no máximo 72 caracteres.'),
}).strict()

export type LoginRequest = z.infer<typeof loginRequestSchema>
export const authLoginRequestSchema = loginRequestSchema
export type AuthLoginRequest = LoginRequest

export const userRoleSchema = z.enum(['user', 'admin'])

export type UserRole = z.infer<typeof userRoleSchema>

export const userSchema = z.object({
  id: identifierSchema,
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  role: userRoleSchema.default('user'),
  createdAt: isoDateTimeSchema.optional(),
  updatedAt: isoDateTimeSchema.optional(),
})

export type User = z.infer<typeof userSchema>

export const authResponseSchema = z.object({
  user: userSchema,
})

export type AuthResponse = z.infer<typeof authResponseSchema>

export const adminOverviewSchema = z.object({
  users: z.number().int().nonnegative(),
  admins: z.number().int().nonnegative(),
  usersLast7Days: z.number().int().nonnegative(),
  usersLast30Days: z.number().int().nonnegative(),
  brands: z.number().int().nonnegative(),
  campaigns: z.number().int().nonnegative(),
  assets: z.number().int().nonnegative(),
  creatives: z.number().int().nonnegative(),
  activeSessions: z.number().int().nonnegative(),
  research: z.object({
    idle: z.number().int().nonnegative(),
    running: z.number().int().nonnegative(),
    ready: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
  }).strict(),
}).strict()

export type AdminOverview = z.infer<typeof adminOverviewSchema>

export const adminUserSummarySchema = z.object({
  id: identifierSchema,
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(1).max(80),
  role: userRoleSchema,
  createdAt: isoDateTimeSchema,
  brandCount: z.number().int().nonnegative(),
  campaignCount: z.number().int().nonnegative(),
  assetCount: z.number().int().nonnegative(),
  creativeCount: z.number().int().nonnegative(),
}).strict()

export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>

export const adminSetRoleRequestSchema = z.object({
  role: userRoleSchema,
}).strict()

export type AdminSetRoleRequest = z.infer<typeof adminSetRoleRequestSchema>

export const brandPaletteColorSchema = z.string().trim().toUpperCase().regex(
  /^#[0-9A-F]{6}$/,
  'Use uma cor hexadecimal com 6 dígitos, como #FF3366.',
)

export const marketingChannelSchema = z.string().trim()
  .min(1, 'Informe o canal de publicação.')
  .max(40, 'O canal deve ter no máximo 40 caracteres.')

export const brandSocialLinkSchema = z.string().trim()
  .url('Informe a URL completa da rede social, incluindo https://.')
  .max(2_048, 'A URL da rede social é muito longa.')
  .refine((value) => value.startsWith('https://') || value.startsWith('http://'), {
    message: 'A rede social deve começar com http:// ou https://.',
  })

export const brandResearchEvidenceSchema = z.enum(['fact', 'signal', 'inference'])
export type BrandResearchEvidence = z.infer<typeof brandResearchEvidenceSchema>

export const brandResearchConfidenceSchema = z.enum(['high', 'medium', 'low'])
export type BrandResearchConfidence = z.infer<typeof brandResearchConfidenceSchema>

export const brandResearchSourceTypeSchema = z.enum([
  'official-site',
  'social',
  'press',
  'directory',
  'market',
  'other',
])
export type BrandResearchSourceType = z.infer<typeof brandResearchSourceTypeSchema>

export const brandResearchSourceSchema = z.object({
  title: z.string().trim().min(1).max(300),
  url: brandSocialLinkSchema,
  type: brandResearchSourceTypeSchema,
}).strict()
export type BrandResearchSource = z.infer<typeof brandResearchSourceSchema>

export const brandResearchInsightSchema = z.object({
  statement: z.string().trim().min(1).max(800),
  evidence: brandResearchEvidenceSchema,
  sourceUrls: z.array(brandSocialLinkSchema).max(4),
  implication: z.string().trim().min(1).max(800).optional(),
  confidence: brandResearchConfidenceSchema.optional(),
}).strict()
export type BrandResearchInsight = z.infer<typeof brandResearchInsightSchema>

/** Compact section for campaign/creative briefing — not a strategy essay. */
export const brandResearchSectionSchema = z.object({
  summary: z.string().trim().min(1).max(1_500),
  insights: z.array(brandResearchInsightSchema).max(3),
}).strict()
export type BrandResearchSection = z.infer<typeof brandResearchSectionSchema>

const brandResearchItemIdSchema = z.string().trim().min(1).max(128)
const brandResearchShortTextSchema = z.string().trim().min(1).max(500)
const brandResearchListItemSchema = z.string().trim().min(1).max(500)

export const brandResearchAudienceSegmentSchema = z.object({
  id: brandResearchItemIdSchema,
  name: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1_000),
  pains: z.array(brandResearchListItemSchema).max(6),
  objections: z.array(brandResearchListItemSchema).max(6),
  buyingTriggers: z.array(brandResearchListItemSchema).max(6),
  sourceUrls: z.array(brandSocialLinkSchema).max(4),
}).strict()
export type BrandResearchAudienceSegment = z.infer<typeof brandResearchAudienceSegmentSchema>

export const brandResearchCompetitorKindSchema = z.enum(['direct', 'indirect', 'aspirational'])
export type BrandResearchCompetitorKind = z.infer<typeof brandResearchCompetitorKindSchema>

export const brandResearchCompetitorSchema = z.object({
  id: brandResearchItemIdSchema,
  name: z.string().trim().min(1).max(200),
  website: brandSocialLinkSchema.nullable(),
  kind: brandResearchCompetitorKindSchema,
  positioning: z.string().trim().min(1).max(800),
  whitespace: z.array(brandResearchListItemSchema).max(4),
  sourceUrls: z.array(brandSocialLinkSchema).max(4),
}).strict()
export type BrandResearchCompetitor = z.infer<typeof brandResearchCompetitorSchema>

export const brandResearchCompetitorAnalysisSchema = z.object({
  summary: z.string().trim().min(1).max(1_500),
  competitors: z.array(brandResearchCompetitorSchema).max(5),
  whitespace: z.array(brandResearchListItemSchema).max(5),
}).strict()
export type BrandResearchCompetitorAnalysis = z.infer<typeof brandResearchCompetitorAnalysisSchema>

export const brandResearchFunnelRoleSchema = z.enum([
  'awareness',
  'consideration',
  'conversion',
  'retention',
  'multi-stage',
])
export type BrandResearchFunnelRole = z.infer<typeof brandResearchFunnelRoleSchema>

export const brandResearchChannelAssessmentSchema = z.object({
  id: brandResearchItemIdSchema,
  channel: marketingChannelSchema,
  funnelRole: brandResearchFunnelRoleSchema,
  strategicRole: z.string().trim().min(1).max(800),
  recommendedFormats: z.array(brandResearchShortTextSchema).max(6),
}).strict()
export type BrandResearchChannelAssessment = z.infer<typeof brandResearchChannelAssessmentSchema>

export const brandResearchPriorityHorizonSchema = z.enum(['now', 'next'])
export type BrandResearchPriorityHorizon = z.infer<typeof brandResearchPriorityHorizonSchema>

export const brandResearchMarketingPrioritySchema = z.object({
  id: brandResearchItemIdSchema,
  title: z.string().trim().min(1).max(200),
  rationale: z.string().trim().min(1).max(1_000),
  horizon: brandResearchPriorityHorizonSchema,
  nextStep: z.string().trim().min(1).max(800),
  channels: z.array(marketingChannelSchema).max(6),
}).strict()
export type BrandResearchMarketingPriority = z.infer<typeof brandResearchMarketingPrioritySchema>

/** Campaign/creative brief — replaces the old strategy dossier (v1/v2). */
export const brandResearchReportV3Schema = z.object({
  schemaVersion: z.literal(3),
  executiveSummary: z.string().trim().min(1).max(2_000),
  positioning: brandResearchSectionSchema,
  offers: brandResearchSectionSchema,
  voiceAndContent: brandResearchSectionSchema,
  visualIdentity: brandResearchSectionSchema,
  audienceSegments: z.array(brandResearchAudienceSegmentSchema).max(3),
  competitorAnalysis: brandResearchCompetitorAnalysisSchema,
  channelAnalysis: z.array(brandResearchChannelAssessmentSchema).max(6),
  priorities: z.array(brandResearchMarketingPrioritySchema).max(5),
  watchouts: z.array(z.string().trim().min(1).max(500)).max(5),
  openQuestions: z.array(z.string().trim().min(1).max(500)).max(5),
  sources: z.array(brandResearchSourceSchema).max(40),
}).strict()
export type BrandResearchReportV3 = z.infer<typeof brandResearchReportV3Schema>

/** @deprecated Use BrandResearchReportV3 — kept only as an alias during migration. */
export type BrandResearchReportV2 = BrandResearchReportV3
/** @deprecated Use BrandResearchReportV3 */
export type BrandResearchReportV1 = BrandResearchReportV3

export const brandResearchReportSchema = brandResearchReportV3Schema
export type BrandResearchReport = z.infer<typeof brandResearchReportSchema>

/** @deprecated Removed from the brief; SWOT is opt-in later. */
export const brandResearchPriorityLevelSchema = z.enum(['high', 'medium', 'low'])
export type BrandResearchPriorityLevel = z.infer<typeof brandResearchPriorityLevelSchema>
/** @deprecated */
export const brandResearchSwotItemSchema = z.object({
  id: brandResearchItemIdSchema,
  title: z.string().trim().min(1).max(240),
  detail: z.string().trim().min(1).max(2_000),
  implication: z.string().trim().min(1).max(2_000),
  evidence: brandResearchEvidenceSchema,
  confidence: brandResearchConfidenceSchema,
  sourceUrls: z.array(brandSocialLinkSchema).max(12),
}).strict()
export type BrandResearchSwotItem = z.infer<typeof brandResearchSwotItemSchema>
/** @deprecated */
export const brandResearchSwotSchema = z.object({
  strengths: z.array(brandResearchSwotItemSchema).max(12),
  weaknesses: z.array(brandResearchSwotItemSchema).max(12),
  opportunities: z.array(brandResearchSwotItemSchema).max(12),
  threats: z.array(brandResearchSwotItemSchema).max(12),
}).strict()
export type BrandResearchSwot = z.infer<typeof brandResearchSwotSchema>

export const brandResearchStatusSchema = z.enum(['idle', 'running', 'ready', 'failed'])
export type BrandResearchStatus = z.infer<typeof brandResearchStatusSchema>

export const brandResearchReviewStatusSchema = z.enum(['pending', 'approved'])
export type BrandResearchReviewStatus = z.infer<typeof brandResearchReviewStatusSchema>

export const brandResearchSnapshotSchema = z.object({
  status: brandResearchStatusSchema,
  report: brandResearchReportSchema.nullable(),
  error: z.string().trim().max(1_000).nullable(),
  startedAt: isoDateTimeSchema.nullable(),
  generatedAt: isoDateTimeSchema.nullable(),
  revision: z.number().int().nonnegative().optional(),
  reviewStatus: brandResearchReviewStatusSchema.optional(),
  reviewedAt: isoDateTimeSchema.nullable().optional(),
  editedAt: isoDateTimeSchema.nullable().optional(),
}).strict()
export type BrandResearchSnapshot = z.infer<typeof brandResearchSnapshotSchema>

export const brandResearchResponseSchema = z.object({
  research: brandResearchSnapshotSchema,
}).strict()
export type BrandResearchResponse = z.infer<typeof brandResearchResponseSchema>

export const brandResearchPatchRequestSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  report: brandResearchReportSchema,
}).strict()
export type BrandResearchPatchRequest = z.infer<typeof brandResearchPatchRequestSchema>

export const brandResearchApproveRequestSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  report: brandResearchReportSchema.optional(),
}).strict()
export type BrandResearchApproveRequest = z.infer<typeof brandResearchApproveRequestSchema>

export const brandResearchStageSchema = z.enum([
  'briefing',
  'official-presence',
  'market-context',
  'audience',
  'competitors',
  'channels',
  'synthesis',
  'finalizing',
])
export type BrandResearchStage = z.infer<typeof brandResearchStageSchema>

export const brandResearchDraftSectionSchema = z.enum([
  'executiveSummary',
  'positioning',
  'offers',
  'voiceAndContent',
  'visualIdentity',
  'audienceSegments',
  'competitorAnalysis',
  'channelAnalysis',
  'priorities',
  'watchouts',
  'openQuestions',
])
export type BrandResearchDraftSection = z.infer<typeof brandResearchDraftSectionSchema>

const brandResearchStreamEnvelopeFields = {
  runId: identifierSchema,
  sequence: z.number().int().nonnegative(),
  occurredAt: isoDateTimeSchema,
}

export const brandResearchStartedEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('research.started'),
  data: z.object({
    startedAt: isoDateTimeSchema,
    schemaVersion: z.literal(3),
  }).strict(),
}).strict()
export type BrandResearchStartedEvent = z.infer<typeof brandResearchStartedEventSchema>

export const brandResearchStageChangedEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('stage.changed'),
  data: z.object({
    stage: brandResearchStageSchema,
    label: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(500).optional(),
    progress: z.number().min(0).max(100).optional(),
  }).strict(),
}).strict()
export type BrandResearchStageChangedEvent = z.infer<typeof brandResearchStageChangedEventSchema>

export const brandResearchSearchStartedEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('search.started'),
  data: z.object({
    label: z.string().trim().min(1).max(300),
    query: z.string().trim().min(1).max(500).optional(),
  }).strict(),
}).strict()
export type BrandResearchSearchStartedEvent = z.infer<typeof brandResearchSearchStartedEventSchema>

export const brandResearchSourceDiscoveredEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('source.discovered'),
  data: z.object({
    source: brandResearchSourceSchema,
  }).strict(),
}).strict()
export type BrandResearchSourceDiscoveredEvent = z.infer<typeof brandResearchSourceDiscoveredEventSchema>

export const brandResearchDraftDeltaEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('draft.delta'),
  data: z.object({
    section: brandResearchDraftSectionSchema,
    field: z.string().trim().min(1).max(160),
    delta: z.string().min(1).max(12_000),
  }).strict(),
}).strict()
export type BrandResearchDraftDeltaEvent = z.infer<typeof brandResearchDraftDeltaEventSchema>

export const brandResearchBatchIdSchema = z.enum([
  'core',
  'audience',
  'competition',
  'action',
])
export type BrandResearchBatchId = z.infer<typeof brandResearchBatchIdSchema>

export const brandResearchBatchReadyEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('batch.ready'),
  data: z.object({
    batch: brandResearchBatchIdSchema,
    label: z.string().trim().min(1).max(200),
    readyCount: z.number().int().positive().max(8),
    totalCount: z.number().int().positive().max(8),
  }).strict(),
}).strict()
export type BrandResearchBatchReadyEvent = z.infer<typeof brandResearchBatchReadyEventSchema>

export const brandResearchReportCompletedEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('report.completed'),
  data: z.object({
    research: brandResearchSnapshotSchema,
  }).strict(),
}).strict()
export type BrandResearchReportCompletedEvent = z.infer<typeof brandResearchReportCompletedEventSchema>

export const brandResearchFailedEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('research.failed'),
  data: z.object({
    message: z.string().trim().min(1).max(1_000),
    code: z.string().trim().min(1).max(120).optional(),
    retryable: z.boolean(),
  }).strict(),
}).strict()
export type BrandResearchFailedEvent = z.infer<typeof brandResearchFailedEventSchema>

export const brandResearchHeartbeatEventSchema = z.object({
  ...brandResearchStreamEnvelopeFields,
  type: z.literal('heartbeat'),
  data: z.object({}).strict(),
}).strict()
export type BrandResearchHeartbeatEvent = z.infer<typeof brandResearchHeartbeatEventSchema>

export const brandResearchStreamEventSchema = z.discriminatedUnion('type', [
  brandResearchStartedEventSchema,
  brandResearchStageChangedEventSchema,
  brandResearchSearchStartedEventSchema,
  brandResearchSourceDiscoveredEventSchema,
  brandResearchDraftDeltaEventSchema,
  brandResearchBatchReadyEventSchema,
  brandResearchReportCompletedEventSchema,
  brandResearchFailedEventSchema,
  brandResearchHeartbeatEventSchema,
])
export type BrandResearchStreamEvent = z.infer<typeof brandResearchStreamEventSchema>

const brandFields = {
  name: z.string().trim()
    .min(2, 'O nome da marca deve ter pelo menos 2 caracteres.')
    .max(120, 'O nome da marca deve ter no máximo 120 caracteres.'),
  website: z.string().trim()
    .url('Informe a URL completa do site, incluindo https://.')
    .max(2_048, 'A URL do site é muito longa.')
    .refine((value) => value.startsWith('https://') || value.startsWith('http://'), {
      message: 'O site deve começar com http:// ou https://.',
    })
    .or(z.literal(''))
    .optional(),
  description: z.string().trim()
    .min(10, 'Descreva a marca em pelo menos 10 caracteres.')
    .max(4_000, 'A descrição deve ter no máximo 4.000 caracteres.')
    .or(z.literal(''))
    .optional(),
  socialLinks: z.array(brandSocialLinkSchema)
    .max(12, 'Adicione no máximo 12 perfis sociais.')
    .refine(hasUniqueStrings, 'Não repita perfis sociais.')
    .optional(),
  industry: z.string().trim().min(2, 'Informe o segmento da marca.').max(120).or(z.literal('')).optional(),
  audience: z.string().trim().min(3, 'Descreva o público da marca.').max(2_000).or(z.literal('')).optional(),
  offer: z.string().trim().min(3, 'Descreva a oferta principal.').max(2_000).or(z.literal('')).optional(),
  voice: z.string().trim().min(3, 'Descreva o tom de voz da marca.').max(1_500).or(z.literal('')).optional(),
  differentiators: z.string().trim().min(3, 'Descreva os diferenciais da marca.').max(2_000).or(z.literal('')).optional(),
  proofPoints: z.string().trim().min(3, 'Descreva as provas e credenciais da marca.').max(2_000).or(z.literal('')).optional(),
  visualStyle: z.string().trim().min(3, 'Descreva o estilo visual da marca.').max(2_000).or(z.literal('')).optional(),
  guardrails: z.string().trim().min(3, 'Descreva as restrições da marca.').max(2_000).or(z.literal('')).optional(),
  preferredTerms: z.array(z.string().trim().min(1).max(80))
    .max(50, 'Adicione no máximo 50 termos preferidos.')
    .refine(hasUniqueStrings, 'Não repita termos preferidos.')
    .optional(),
  forbiddenTerms: z.array(z.string().trim().min(1).max(80))
    .max(50, 'Adicione no máximo 50 termos proibidos.')
    .refine(hasUniqueStrings, 'Não repita termos proibidos.')
    .optional(),
  country: z.string().trim().min(2, 'Informe o país.').max(80).or(z.literal('')).optional(),
  language: z.string().trim().min(2, 'Informe o idioma.').max(80).or(z.literal('')).optional(),
  timezone: z.string().trim().min(1).max(80)
    .refine(isKnownTimeZone, 'Informe um fuso horário IANA válido, como America/Sao_Paulo.')
    .or(z.literal(''))
    .optional(),
  channels: z.array(marketingChannelSchema)
    .max(12, 'Escolha no máximo 12 canais.')
    .refine(hasUniqueStrings, 'Não repita canais.')
    .optional(),
  defaultCta: z.string().trim().min(2, 'Informe uma chamada para ação válida.').max(240).or(z.literal('')).optional(),
  palette: z.array(brandPaletteColorSchema)
    .max(12, 'Adicione no máximo 12 cores à paleta.')
    .refine(hasUniqueStrings, 'Não repita cores na paleta.')
    .optional(),
}

export const brandInputSchema = z.object(brandFields).strict()
export type BrandInput = z.infer<typeof brandInputSchema>

export const brandCreateRequestSchema = brandInputSchema
export type BrandCreateRequest = BrandInput

export const brandUpdateRequestSchema = z.object(brandFields).partial().strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Informe pelo menos um campo para atualizar.',
  })

export type BrandUpdateRequest = z.infer<typeof brandUpdateRequestSchema>

export const brandSchema = z.object({
  id: identifierSchema,
  ...brandFields,
  research: brandResearchSnapshotSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
})

export type Brand = z.infer<typeof brandSchema>

export const MAX_ASSET_BYTES = 8 * 1024 * 1024
export const MAX_ASSET_DATA_URL_LENGTH = Math.ceil((MAX_ASSET_BYTES * 4) / 3) + 64

export const assetMimeTypeSchema = z.enum([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
])

export type AssetMimeType = z.infer<typeof assetMimeTypeSchema>

export const assetKindSchema = z.enum([
  'logo',
  'logo-variation',
  'product',
  'reference',
  'generated',
  'campaign-creative',
])

export type AssetKind = z.infer<typeof assetKindSchema>

const assetDataUrlPattern = /^data:(image\/(?:png|jpeg|webp)|image\/svg\+xml);base64,([A-Za-z0-9+/]+={0,2})$/

function estimateAssetDataUrlBytes(dataUrl: string) {
  const payload = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0
  return Math.floor((payload.length * 3) / 4) - padding
}

function assetDataUrlMimeType(dataUrl: string) {
  return assetDataUrlPattern.exec(dataUrl)?.[1]
}

export const assetDataUrlSchema = z.string()
  .max(MAX_ASSET_DATA_URL_LENGTH, 'A imagem excede o limite de 8 MiB.')
  .refine((value) => assetDataUrlPattern.test(value), {
    message: 'Use uma data URL base64 PNG, JPEG, WebP ou SVG.',
  })
  .refine((value) => estimateAssetDataUrlBytes(value) <= MAX_ASSET_BYTES, {
    message: 'A imagem excede o limite de 8 MiB.',
  })

const assetCreateFields = {
  name: z.string().trim()
    .min(1, 'Informe o nome da imagem.')
    .max(180, 'O nome da imagem deve ter no máximo 180 caracteres.'),
  kind: assetKindSchema,
  dataUrl: assetDataUrlSchema,
  mimeType: assetMimeTypeSchema.optional(),
  notes: z.string().trim().max(2_000).optional(),
  width: z.number().int('A largura deve ser um número inteiro.').positive('A largura deve ser positiva.').max(16_384).optional(),
  height: z.number().int('A altura deve ser um número inteiro.').positive('A altura deve ser positiva.').max(16_384).optional(),
}

export const assetCreateRequestSchema = z.object(assetCreateFields).strict().superRefine((value, context) => {
  if (value.mimeType && value.mimeType !== assetDataUrlMimeType(value.dataUrl)) {
    context.addIssue({
      code: 'custom',
      path: ['mimeType'],
      message: 'O MIME informado não corresponde ao conteúdo da data URL.',
    })
  }
})

export type AssetCreateRequest = z.infer<typeof assetCreateRequestSchema>

export const assetUpdateRequestSchema = z.object({
  name: assetCreateFields.name.optional(),
  notes: z.string().trim().max(2_000).optional(),
  kind: z.enum(['logo', 'logo-variation']).optional(),
}).strict().refine((value) => value.name !== undefined || value.notes !== undefined || value.kind !== undefined, {
  message: 'Informe ao menos um campo para atualizar.',
})

export type AssetUpdateRequest = z.infer<typeof assetUpdateRequestSchema>

export const assetDescribeRequestSchema = z.object({
  dataUrl: assetDataUrlSchema.optional(),
  brandName: z.string().trim().max(180).optional(),
}).strict()

export type AssetDescribeRequest = z.infer<typeof assetDescribeRequestSchema>

export const assetDescribeResponseSchema = z.object({
  description: z.string().trim().min(1).max(2_000),
})

export type AssetDescribeResponse = z.infer<typeof assetDescribeResponseSchema>

export const assetMetadataSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  name: assetCreateFields.name,
  kind: assetKindSchema,
  mimeType: assetMimeTypeSchema,
  sizeBytes: z.number().int().nonnegative().max(MAX_ASSET_BYTES),
  notes: assetCreateFields.notes,
  width: assetCreateFields.width,
  height: assetCreateFields.height,
  createdAt: isoDateTimeSchema,
})

export type AssetMetadata = z.infer<typeof assetMetadataSchema>

export const assetSchema = z.object({
  ...assetMetadataSchema.shape,
  dataUrl: assetDataUrlSchema.optional(),
  contentUrl: z.string().trim().min(1).max(2_048).optional(),
  url: z.string().trim().min(1).max(2_048).optional(),
})

export type Asset = z.infer<typeof assetSchema>

export const campaignResourceRoleSchema = z.enum([
  'product',
  'reference',
  'logo',
  'creative',
])

export type CampaignResourceRole = z.infer<typeof campaignResourceRoleSchema>

export const campaignResourceSchema = z.object({
  assetId: identifierSchema,
  role: campaignResourceRoleSchema,
  notes: z.string().trim().min(1, 'Não use uma anotação vazia.').max(2_000).optional(),
}).strict()

export type CampaignResource = z.infer<typeof campaignResourceSchema>

const campaignBriefFields = {
  name: z.string().trim().min(2, 'O nome da campanha deve ter pelo menos 2 caracteres.').max(140).optional(),
  title: z.string().trim().min(2, 'O título da campanha deve ter pelo menos 2 caracteres.').max(140).optional(),
  objective: z.string().trim().min(3, 'Descreva o objetivo da campanha.').max(1_000),
  theme: z.string().trim().min(3, 'Descreva o tema da campanha.').max(1_000),
  offer: z.string().trim().max(2_000).optional(),
  audience: z.string().trim().min(3, 'Descreva o público da campanha.').max(2_000).or(z.literal('')).optional(),
  channels: z.array(marketingChannelSchema)
    .min(1, 'Escolha pelo menos um canal.')
    .max(12, 'Escolha no máximo 12 canais.')
    .refine(hasUniqueStrings, 'Não repita canais.'),
  startDate: isoDateSchema,
  endDate: isoDateSchema,
  timezone: z.string().trim().min(1).max(80)
    .refine(isKnownTimeZone, 'Informe um fuso horário IANA válido, como America/Sao_Paulo.')
    .optional(),
  frequency: z.string().trim().min(2, 'Informe a frequência de publicação.').max(160).optional(),
  postsPerWeek: z.number().int('A frequência semanal deve ser um número inteiro.')
    .min(1, 'Planeje pelo menos um post por semana.')
    .max(35, 'Planeje no máximo 35 posts por semana.')
    .optional(),
  notes: z.string().trim().max(5_000).optional(),
}

export const campaignBriefSchema = z.object(campaignBriefFields).strict()
  .superRefine(validateCampaignAliases)

export type CampaignBrief = z.infer<typeof campaignBriefSchema>

export const campaignCreateRequestSchema = z.object({
  brandId: identifierSchema,
  ...campaignBriefFields,
  assetIds: z.array(identifierSchema)
    .max(64, 'Adicione no máximo 64 imagens à campanha.')
    .refine(hasUniqueStrings, 'Não repita imagens na campanha.')
    .optional(),
  resources: z.array(campaignResourceSchema)
    .max(64, 'Adicione no máximo 64 recursos à campanha.')
    .refine(
      (resources) => new Set(resources.map((resource) => resource.assetId)).size === resources.length,
      'Não repita recursos na campanha.',
    )
    .optional(),
  /** Wave 1 voice gate: final copy requires validated profile or provisional opt-in. */
  voiceIntent: z.enum(['draft', 'final']).default('draft'),
  allowProvisionalVoice: z.boolean().optional(),
  /** Structured social brief (seeds plan generation — not free-text notes only). */
  strategyBrief: z.object({
    bigIdea: z.string().trim().min(1).max(1_200),
    audienceInsight: z.string().trim().min(1).max(1_200),
    messagingFramework: z.array(z.string().trim().min(1).max(400)).min(1).max(8),
    channelPlan: z.array(z.object({
      channel: z.string().trim().min(1).max(40),
      role: z.string().trim().min(1).max(400),
      formats: z.array(z.string().trim().min(1).max(80)).max(8),
    }).strict()).min(1).max(12),
    kpis: z.array(z.string().trim().min(1).max(160)).min(1).max(12),
    contentPillars: z.array(z.string().trim().min(1).max(160)).min(1).max(8),
    watchouts: z.array(z.string().trim().min(1).max(300)).max(8),
  }).strict().optional(),
}).strict().superRefine(validateCampaignAliases)

export type CampaignCreateRequest = z.infer<typeof campaignCreateRequestSchema>

export const campaignPostStatusSchema = z.enum([
  'draft',
  'ready',
  'scheduled',
  'published',
])

export type CampaignPostStatus = z.infer<typeof campaignPostStatusSchema>

export const campaignPlacementSchema = z.enum([
  'instagram-feed',
  'instagram-story',
  'instagram-reels',
  'linkedin-feed-square',
  'linkedin-feed-landscape',
  'tiktok-video',
  'facebook-feed',
  'facebook-story',
  'pinterest-pin',
  'youtube-video',
  'youtube-shorts',
  'social-feed',
  'custom',
])

export type CampaignPlacement = z.infer<typeof campaignPlacementSchema>

export const campaignPlacementPresetSchema = z.object({
  placement: campaignPlacementSchema,
  label: z.string().trim().min(1).max(80),
  channel: marketingChannelSchema,
  aspectRatio: generationAspectRatioSchema,
  width: z.number().int().positive().max(3_840),
  height: z.number().int().positive().max(3_840),
}).strict()

export type CampaignPlacementPreset = z.infer<typeof campaignPlacementPresetSchema>

export const campaignCreativeVariantSchema = z.object({
  id: identifierSchema,
  placement: campaignPlacementSchema,
  aspectRatio: generationAspectRatioSchema,
  assetId: identifierSchema,
  url: z.string().trim().min(1).max(2_048),
  width: z.number().int().positive().max(16_384).optional(),
  height: z.number().int().positive().max(16_384).optional(),
  includeLogo: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
}).strict()

export type CampaignCreativeVariant = z.infer<typeof campaignCreativeVariantSchema>

const campaignPostFields = {
  id: identifierSchema.optional(),
  title: optionalShortLabelSchema,
  channel: marketingChannelSchema,
  publishAt: isoDateTimeSchema.optional(),
  scheduledAt: isoDateTimeSchema.optional(),
  format: z.string().trim().min(1, 'Informe o formato da publicação.').max(80),
  pillar: optionalShortLabelSchema,
  objective: z.string().trim().min(1).max(500).optional(),
  hook: z.string().trim().min(1).max(500).optional(),
  headline: z.string().trim().min(1).max(300).optional(),
  caption: z.string().trim().min(1, 'Escreva a legenda da publicação.').max(5_000).optional(),
  copy: z.string().trim().min(1, 'Escreva o texto da publicação.').max(5_000).optional(),
  cta: z.string().trim().min(1, 'Informe a chamada para ação.').max(300),
  hashtags: z.union([
    z.array(z.string().trim().min(1).max(100)).max(40),
    z.string().trim().min(1).max(1_000),
  ]).optional(),
  creativeBrief: z.string().trim().min(3, 'Descreva o criativo visual.').max(4_000),
  assetIds: z.array(identifierSchema).max(24).refine(hasUniqueStrings, 'Não repita imagens no post.').optional(),
  altText: z.string().trim().min(1).max(1_000).optional(),
  utm: z.object({
    source: z.string().trim().min(1).max(120),
    medium: z.string().trim().min(1).max(120),
    campaign: z.string().trim().min(1).max(160),
    content: z.string().trim().min(1).max(160),
  }).strict().optional(),
  creativeAssetId: identifierSchema.optional(),
  creativeUrl: z.string().trim().min(1).max(2_048).optional(),
  creativeVariants: z.array(campaignCreativeVariantSchema).max(24).optional(),
  suggestedPlacements: z.array(campaignPlacementPresetSchema).max(12).optional(),
  status: campaignPostStatusSchema.optional(),
  /** Content Studio piece that seeded this post (piece → campaign bridge). */
  contentPieceId: identifierSchema.optional(),
}

export const campaignPostSchema = z.object(campaignPostFields).strict().superRefine((value, context) => {
  if (!value.publishAt && !value.scheduledAt) {
    context.addIssue({
      code: 'custom',
      path: ['scheduledAt'],
      message: 'Informe a data e a hora da publicação.',
    })
  }

  if (!value.caption && !value.copy) {
    context.addIssue({
      code: 'custom',
      path: ['copy'],
      message: 'Informe o texto ou a legenda da publicação.',
    })
  }
})

export type CampaignPost = z.infer<typeof campaignPostSchema>

export const campaignPillarSchema = z.union([
  shortLabelSchema,
  z.object({
    name: optionalShortLabelSchema,
    title: optionalShortLabelSchema,
    description: z.string().trim().min(3).max(1_000).optional(),
    purpose: z.string().trim().min(3).max(1_000).optional(),
    sharePercent: z.number().min(0).max(100).optional(),
  }).refine((pillar) => Boolean(pillar.name || pillar.title), {
    message: 'Informe o nome ou o título do pilar.',
  }),
])

export type CampaignPillar = z.infer<typeof campaignPillarSchema>

export const campaignCadenceSchema = z.object({
  frequency: z.string().trim().min(2).max(160),
  postsPerWeek: z.number().int().min(1).max(35).optional(),
  timezone: z.string().trim().min(1).max(80)
    .refine(isKnownTimeZone, 'Informe um fuso horário IANA válido.'),
  bestDays: z.array(z.string().trim().min(1).max(30)).max(7).optional(),
  bestTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use horários no formato HH:mm.')).max(12),
  rationale: z.string().trim().min(3).max(2_000).optional(),
})

export type CampaignCadence = z.infer<typeof campaignCadenceSchema>

export const generatedCampaignPostSchema = z.object({
  publishAt: isoDateTimeSchema,
  channel: marketingChannelSchema,
  format: z.string().trim().min(1).max(80),
  pillar: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  objective: z.string().trim().min(1).max(500),
  hook: z.string().trim().min(1).max(500),
  caption: z.string().trim().min(1).max(5_000),
  cta: z.string().trim().min(1).max(300),
  hashtags: z.array(z.string().trim().min(1).max(100)).max(40),
  creativeBrief: z.string().trim().min(3).max(4_000),
  assetIds: z.array(identifierSchema).max(24),
  altText: z.string().trim().min(1).max(1_000),
  utm: z.object({
    source: z.string().trim().min(1).max(120),
    medium: z.string().trim().min(1).max(120),
    campaign: z.string().trim().min(1).max(160),
    content: z.string().trim().min(1).max(160),
  }).strict(),
}).strict()

export type GeneratedCampaignPost = z.infer<typeof generatedCampaignPostSchema>

export const generatedCampaignPlanSchema = z.object({
  summary: z.string().trim().min(3).max(3_000),
  bigIdea: z.string().trim().min(3).max(3_000),
  audienceInsight: z.string().trim().min(3).max(2_000),
  conversionStrategy: z.string().trim().min(3).max(5_000),
  cadenceRationale: z.string().trim().min(3).max(3_000),
  creativeDirection: z.string().trim().min(3).max(3_000),
  contentPillars: z.array(z.string().trim().min(1).max(160)).min(1).max(12),
  kpis: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
  posts: z.array(generatedCampaignPostSchema).min(1).max(500),
}).strict()

export type GeneratedCampaignPlan = z.infer<typeof generatedCampaignPlanSchema>

export const campaignPlanSchema = z.object({
  summary: z.string().trim().min(3).max(3_000),
  strategy: z.string().trim().min(3).max(5_000),
  rationale: z.string().trim().min(3).max(3_000),
  bigIdea: z.string().trim().min(3).max(3_000).optional(),
  audienceInsight: z.string().trim().min(3).max(2_000).optional(),
  conversionStrategy: z.string().trim().min(3).max(5_000).optional(),
  cadenceRationale: z.string().trim().min(3).max(3_000).optional(),
  creativeDirection: z.string().trim().min(3).max(3_000).optional(),
  contentPillars: z.array(z.string().trim().min(1).max(160)).max(12).optional(),
  pillars: z.array(campaignPillarSchema).min(1).max(12),
  cadence: campaignCadenceSchema.optional(),
  kpis: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  conversionRecommendations: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
  posts: z.array(campaignPostSchema).min(1).max(500),
  schedule: z.array(campaignPostSchema).max(500).optional(),
  generatedAt: isoDateTimeSchema.optional(),
})

export type CampaignPlan = z.infer<typeof campaignPlanSchema>

export const campaignStatusSchema = z.enum([
  'draft',
  'planning',
  'ready',
  'active',
  'completed',
  'archived',
  'failed',
])

export type CampaignStatus = z.infer<typeof campaignStatusSchema>

/** Wave 3 Forma performance lifecycle (orthogonal to campaignStatusSchema planning states). */
export const formaCampaignLifecycleSchema = z.enum([
  'draft',
  'exported',
  'published',
  'measured',
])

export type FormaCampaignLifecycle = z.infer<typeof formaCampaignLifecycleSchema>

export const campaignSchema = z.object({
  id: identifierSchema,
  brandId: identifierSchema,
  name: z.string().trim().min(2).max(140),
  title: z.string().trim().min(2).max(140),
  objective: campaignBriefFields.objective,
  theme: campaignBriefFields.theme,
  offer: campaignBriefFields.offer,
  audience: campaignBriefFields.audience,
  channels: campaignBriefFields.channels,
  startDate: isoDateSchema,
  endDate: isoDateSchema,
  timezone: z.string().trim().min(1).max(80)
    .refine(isKnownTimeZone, 'Informe um fuso horário IANA válido.'),
  frequency: z.string().trim().min(2).max(160),
  postsPerWeek: campaignBriefFields.postsPerWeek,
  notes: campaignBriefFields.notes,
  status: campaignStatusSchema,
  assetIds: z.array(identifierSchema).max(64),
  brand: brandSchema.optional(),
  assets: z.array(assetSchema).max(64).optional(),
  posts: z.array(campaignPostSchema).max(500).optional(),
  resources: z.array(campaignResourceSchema).max(64).optional(),
  plan: campaignPlanSchema.nullable(),
  engine: z.string().trim().min(1).max(120).optional(),
  summary: z.string().trim().max(3_000).optional(),
  bigIdea: z.string().trim().max(3_000).optional(),
  audienceInsight: z.string().trim().max(2_000).optional(),
  conversionStrategy: z.string().trim().max(5_000).optional(),
  cadenceRationale: z.string().trim().max(3_000).optional(),
  creativeDirection: z.string().trim().max(3_000).optional(),
  contentPillars: z.array(z.string().trim().min(1).max(160)).max(12).optional(),
  kpis: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
})

export type Campaign = z.infer<typeof campaignSchema>

export const creativeRequestSchema = z.object({
  campaignId: identifierSchema.optional(),
  postId: identifierSchema.optional(),
  assetIds: z.array(identifierSchema)
    .max(24, 'Use no máximo 24 imagens no criativo.')
    .refine(hasUniqueStrings, 'Não repita imagens no criativo.')
    .optional(),
  instructions: z.string().trim().min(3, 'Descreva os ajustes desejados.').max(4_000).optional(),
  aspectRatio: generationAspectRatioSchema.optional(),
  placement: campaignPlacementSchema.optional(),
  includeLogo: z.boolean().optional(),
  size: imageSizeSchema.optional(),
  quality: z.enum(['low', 'medium', 'high', 'auto']).optional(),
  format: z.enum(['png', 'jpeg', 'webp']).optional(),
}).strict()

export type CreativeRequest = z.infer<typeof creativeRequestSchema>
export const campaignCreativeRequestSchema = creativeRequestSchema
export type CampaignCreativeRequest = CreativeRequest

export const bulkCreativeRequestSchema = z.object({
  postIds: z.array(identifierSchema).max(120).refine(hasUniqueStrings, 'Não repita publicações.').optional(),
  skipExisting: z.boolean().optional(),
  instructions: z.string().trim().min(3).max(4_000).optional(),
  includeLogo: z.boolean().optional(),
  quality: z.enum(['low', 'medium', 'high', 'auto']).optional(),
  format: z.enum(['png', 'jpeg', 'webp']).optional(),
}).strict()

export type BulkCreativeRequest = z.infer<typeof bulkCreativeRequestSchema>

// Spike — Waves 1–4 contracts -------------------------------------------------
export * from './brand-profile.js'
export * from './content-studio.js'
export * from './meta-connect.js'
export * from './prompt-coach.js'
export * from './ig-audit.js'
export * from './marketing-skills.js'
