import OpenAI from 'openai'
import type { ResponseCreateParamsNonStreaming } from 'openai/resources/responses/responses'
import { assetToDataUrl, type StoredAsset } from './asset-store.js'

export type LogoDescribeService = {
  describe: (input: {
    dataUrl: string
    brandName?: string
  }) => Promise<string>
}

const DESCRIPTION_MAX = 2_000

function clampDescription(value: string) {
  return value.replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_MAX)
}

function describeInstructions() {
  return [
    'Você é um diretor de arte sênior descrevendo logomarcas para um sistema de geração de criativos.',
    'Analise a imagem e responda SOMENTE com um parágrafo técnico em português do Brasil.',
    'Cubra, quando visível: construção (símbolo, wordmark, combinação), proporção e orientação,',
    'cores e contraste, variantes implícitas (clara/escura/mono), legibilidade em tamanhos pequenos,',
    'situações de uso recomendadas e restrições práticas (fundos, espaço mínimo, o que evitar).',
    'Não invente guidelines legais ou tipografia se não forem legíveis. Sem markdown, listas ou título.',
  ].join(' ')
}

export function createOpenAILogoDescribeService(options: {
  client: OpenAI
  model?: string
}): LogoDescribeService {
  const model = options.model?.trim() || 'gpt-5.5'

  return {
    async describe(input) {
      const response = await options.client.responses.create({
        model,
        background: false,
        store: false,
        max_output_tokens: 700,
        instructions: describeInstructions(),
        input: [
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: [
                  input.brandName?.trim()
                    ? `Marca: ${input.brandName.trim()}.`
                    : 'Marca sem nome informado.',
                  'Descreva esta logomarca de forma técnica e orientada a uso em criativos digitais.',
                ].join(' '),
              },
              {
                type: 'input_image',
                image_url: input.dataUrl,
                detail: 'high',
              },
            ],
          },
        ],
      } as ResponseCreateParamsNonStreaming)

      const description = clampDescription(response.output_text ?? '')
      if (!description) {
        throw new Error('A descrição da logo veio vazia.')
      }
      return description
    },
  }
}

export function dataUrlFromStoredAsset(asset: StoredAsset) {
  return assetToDataUrl(asset)
}
