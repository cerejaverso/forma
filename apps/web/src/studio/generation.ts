import {
  IMAGE_MODEL,
  apiErrorResponseSchema,
  compileImagePrompt,
  imageGenerationResponseSchema,
  type ImageGenerationRequest,
} from '@forma/contracts'
import type { PromptNodeData } from './types'
import { getAspectRatioPreset } from './controls'

export { IMAGE_MODEL }

export type GenerationRequest = ImageGenerationRequest

export type GenerationResult = {
  src: string
  width: number
  height: number
  format: 'PNG' | 'JPEG' | 'WEBP' | 'PREVIEW'
  engine: 'preview' | typeof IMAGE_MODEL
}

export interface ImageGenerationAdapter {
  id: 'preview' | 'openai-server'
  generate: (request: GenerationRequest) => Promise<GenerationResult>
}

export function buildGenerationRequest(data: PromptNodeData): GenerationRequest {
  const inputs = data.inputs.map((input) => ({
    key: input.key,
    role: input.role,
    instruction: input.instruction.trim().normalize('NFC'),
    image: input.src.startsWith('/')
      ? new URL(input.src, window.location.href).toString()
      : input.src,
  }))
  const prompt = data.prompt.trim().normalize('NFC')
  const aspectPreset = getAspectRatioPreset(data.controls.output.aspectRatioId)

  return {
    version: 1,
    model: IMAGE_MODEL,
    prompt,
    compiledPrompt: compileImagePrompt({
      prompt,
      inputs,
      size: aspectPreset.size,
      camera: data.controls.camera,
      lighting: data.controls.light,
      output: {
        format: 'png',
        aspectRatio: aspectPreset.aspectRatio,
      },
    }),
    size: aspectPreset.size,
    quality: 'medium',
    output: {
      format: 'png',
      aspectRatio: aspectPreset.aspectRatio,
    },
    camera: data.controls.camera,
    lighting: data.controls.light,
    inputs,
  }
}

const previewAdapter: ImageGenerationAdapter = {
  id: 'preview',
  async generate() {
    await new Promise((resolve) => window.setTimeout(resolve, 1450))

    return {
      src: '/samples/generated-scene.svg',
      width: 1536,
      height: 1152,
      format: 'PREVIEW',
      engine: 'preview',
    }
  },
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Não foi possível ler a imagem.'))
    reader.readAsDataURL(blob)
  })
}

async function rasterizeImage(blob: Blob) {
  const objectUrl = URL.createObjectURL(blob)
  const image = new Image()

  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('A imagem de referência não pode ser convertida.'))
      image.src = objectUrl
    })

    const maxDimension = 1800
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('O navegador não conseguiu preparar a imagem.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

async function materializeImage(source: string) {
  if (/^data:image\/(?:png|jpeg|webp);base64,/.test(source)) return source

  let response: Response
  try {
    response = await fetch(source)
  } catch {
    throw new Error('Não foi possível carregar uma das imagens de referência.')
  }
  if (!response.ok) {
    throw new Error('Não foi possível carregar uma das imagens de referência.')
  }

  const blob = await response.blob()
  if (/^image\/(?:png|jpeg|webp)$/.test(blob.type)) {
    return blobToDataUrl(blob)
  }
  if (blob.type.startsWith('image/')) {
    return rasterizeImage(blob)
  }

  throw new Error('Use referências PNG, JPEG ou WebP.')
}

async function prepareRequest(request: GenerationRequest): Promise<GenerationRequest> {
  return {
    ...request,
    inputs: await Promise.all(request.inputs.map(async (input) => ({
      ...input,
      image: await materializeImage(input.image),
    }))),
  }
}

function mimeFor(format: 'PNG' | 'JPEG' | 'WEBP') {
  if (format === 'JPEG') return 'image/jpeg'
  if (format === 'WEBP') return 'image/webp'
  return 'image/png'
}

function createOpenAIServerAdapter(endpoint: string): ImageGenerationAdapter {
  return {
    id: 'openai-server',
    async generate(request) {
      const preparedRequest = await prepareRequest(request)
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Forma-CSRF': '1',
        },
        body: JSON.stringify(preparedRequest),
      })

      const body: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const parsedError = apiErrorResponseSchema.safeParse(body)
        throw new Error(
          parsedError.success
            ? parsedError.data.error.message
            : `A geração falhou com status ${response.status}.`,
        )
      }

      const parsedResult = imageGenerationResponseSchema.safeParse(body)
      if (!parsedResult.success) {
        throw new Error('O endpoint retornou uma resposta de imagem inválida.')
      }

      const result = parsedResult.data
      return {
        src: `data:${mimeFor(result.format)};base64,${result.imageBase64}`,
        width: result.width,
        height: result.height,
        format: result.format,
        engine: IMAGE_MODEL,
      }
    },
  }
}

export function createImageGenerationAdapter(endpoint?: string): ImageGenerationAdapter {
  return endpoint ? createOpenAIServerAdapter(endpoint) : previewAdapter
}
