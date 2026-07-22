import {
  IMAGE_MODEL,
  compileImagePrompt,
  type ImageGenerationRequest,
  type ImageGenerationResponse,
} from '@forma/contracts'
import OpenAI, { toFile } from 'openai'
import { InputImageError, ProviderResponseError } from './errors.js'

export type ImageGenerationService = {
  generate: (
    request: ImageGenerationRequest,
    requestId: string,
  ) => Promise<ImageGenerationResponse>
}

const dataUrlPattern = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/

function hasExpectedSignature(buffer: Buffer, format: string) {
  if (format === 'png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    )
  }
  if (format === 'jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  }

  return buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
}

async function inputToFile(input: ImageGenerationRequest['inputs'][number], index: number) {
  const match = dataUrlPattern.exec(input.image)
  if (!match) {
    throw new InputImageError('Use uma imagem PNG, JPEG ou WebP válida.')
  }

  const [, mimeType, format, base64] = match
  if (!mimeType || !format || !base64) {
    throw new InputImageError('A imagem de entrada está incompleta.')
  }

  const buffer = Buffer.from(base64, 'base64')
  if (!hasExpectedSignature(buffer, format)) {
    throw new InputImageError(`A imagem [${input.key}] não corresponde ao formato informado.`)
  }

  const extension = format === 'jpeg' ? 'jpg' : format
  return toFile(buffer, `${index + 1}-${input.key}.${extension}`, { type: mimeType })
}

function formatLabel(format: ImageGenerationRequest['output']['format']) {
  return format.toUpperCase() as ImageGenerationResponse['format']
}

function readProviderRequestId(response: unknown) {
  if (typeof response !== 'object' || response === null || !('_request_id' in response)) return undefined
  const requestId = response._request_id
  return typeof requestId === 'string' && requestId ? requestId : undefined
}

export function createOpenAIImageService(client: OpenAI): ImageGenerationService {
  return {
    async generate(request, requestId) {
      const prompt = compileImagePrompt(request)
      const outputCompression = request.output.format === 'png'
        ? {}
        : { output_compression: request.output.compression ?? 90 }

      const common = {
        model: IMAGE_MODEL,
        prompt,
        quality: request.quality,
        size: request.size,
        output_format: request.output.format,
        ...outputCompression,
      }

      const operation = request.inputs.length > 0 ? 'edit' : 'generate'
      const response = operation === 'edit'
        ? await client.images.edit({
            ...common,
            image: await Promise.all(request.inputs.map(inputToFile)),
          })
        : await client.images.generate({ ...common, moderation: 'auto' })

      const imageBase64 = response.data?.[0]?.b64_json
      if (!imageBase64) {
        throw new ProviderResponseError('Missing b64_json in the OpenAI response.')
      }

      const [width, height] = request.size.split('x').map(Number)
      if (!width || !height) {
        throw new ProviderResponseError('Invalid output dimensions.')
      }

      return {
        requestId,
        providerRequestId: readProviderRequestId(response),
        model: IMAGE_MODEL,
        operation,
        imageBase64,
        width,
        height,
        format: formatLabel(request.output.format),
      }
    },
  }
}

export function createOpenAIClient(options: {
  apiKey: string
  timeoutMs: number
}) {
  return new OpenAI({
    apiKey: options.apiKey,
    timeout: options.timeoutMs,
    maxRetries: 2,
  })
}
