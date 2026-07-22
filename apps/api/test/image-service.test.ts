import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { IMAGE_MODEL, type ImageGenerationRequest } from '@forma/contracts'
import type OpenAI from 'openai'
import { InputImageError } from '../src/errors.js'
import { createOpenAIImageService } from '../src/image-service.js'

function request(inputs: ImageGenerationRequest['inputs'] = []): ImageGenerationRequest {
  return {
    version: 1,
    model: IMAGE_MODEL,
    prompt: 'Crie uma cena limpa',
    size: '1536x1152',
    quality: 'medium',
    output: { format: 'png' },
    inputs,
  }
}

const tinyPng = `data:image/png;base64,${Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]).toString('base64')}`

describe('OpenAI image service', () => {
  it('uses images.generate when there are no inputs', async () => {
    let generateParams: Record<string, unknown> | undefined
    const client = {
      images: {
        async generate(params: Record<string, unknown>) {
          generateParams = params
          return { data: [{ b64_json: 'result' }], _request_id: 'openai-1' }
        },
        async edit() {
          throw new Error('edit should not run')
        },
      },
    } as unknown as OpenAI

    const result = await createOpenAIImageService(client).generate(request(), 'local-1')
    assert.equal(generateParams?.model, IMAGE_MODEL)
    assert.equal(result.operation, 'generate')
    assert.equal(result.providerRequestId, 'openai-1')
  })

  it('uses images.edit and preserves input order in the compiled prompt', async () => {
    let editParams: Record<string, unknown> | undefined
    const client = {
      images: {
        async generate() {
          throw new Error('generate should not run')
        },
        async edit(params: Record<string, unknown>) {
          editParams = params
          return { data: [{ b64_json: 'result' }] }
        },
      },
    } as unknown as OpenAI
    const inputs: ImageGenerationRequest['inputs'] = [
      { key: 'produto', role: 'include', instruction: 'preservar o rotulo', image: tinyPng },
      { key: 'luz', role: 'style', instruction: 'luz lateral', image: tinyPng },
    ]

    const result = await createOpenAIImageService(client).generate(request(inputs), 'local-2')
    const prompt = String(editParams?.prompt)
    assert.ok(prompt.indexOf('[produto]') < prompt.indexOf('[luz]'))
    assert.equal((editParams?.image as unknown[]).length, 2)
    assert.equal('moderation' in (editParams ?? {}), false)
    assert.equal(result.operation, 'edit')
  })

  it('passes structured camera, lighting, and aspect ratio controls to the prompt', async () => {
    let generateParams: Record<string, unknown> | undefined
    const client = {
      images: {
        async generate(params: Record<string, unknown>) {
          generateParams = params
          return { data: [{ b64_json: 'result' }] }
        },
        async edit() {
          throw new Error('edit should not run')
        },
      },
    } as unknown as OpenAI
    const controlledRequest: ImageGenerationRequest = {
      ...request(),
      size: '1024x1792',
      output: { format: 'png', aspectRatio: '9:16' },
      camera: { yaw: 42, pitch: -18, depth: 64 },
      lighting: {
        color: '#ffe0b8',
        angle: 45,
        distance: 58,
        intensity: 72,
        softness: 44,
      },
    }

    await createOpenAIImageService(client).generate(controlledRequest, 'local-controls')
    const prompt = String(generateParams?.prompt)
    assert.equal(generateParams?.size, '1024x1792')
    assert.match(prompt, /<CAMERA_CONTROL>/)
    assert.match(prompt, /Horizontal orbit around the subject: 42 degrees/)
    assert.match(prompt, /Primary light color: #FFE0B8/)
    assert.match(prompt, /Aspect ratio: 9:16/)
  })

  it('rejects content whose magic bytes do not match the declared format', async () => {
    const client = { images: {} } as unknown as OpenAI
    const invalidPng = `data:image/png;base64,${Buffer.from('not-a-png').toString('base64')}`

    await assert.rejects(
      createOpenAIImageService(client).generate(request([
        { key: 'fake', role: 'reference', instruction: '', image: invalidPng },
      ]), 'local-3'),
      InputImageError,
    )
  })
})
