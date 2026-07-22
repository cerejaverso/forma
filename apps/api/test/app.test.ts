import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { IMAGE_MODEL, type ImageGenerationRequest } from '@forma/contracts'
import { createApp } from '../src/app.js'
import type { ImageGenerationService } from '../src/image-service.js'

const baseRequest: ImageGenerationRequest = {
  version: 1,
  model: IMAGE_MODEL,
  prompt: 'Uma composicao editorial minimalista',
  compiledPrompt: 'Este campo nao e confiado pelo servidor.',
  size: '1536x1152',
  quality: 'medium',
  output: { format: 'png' },
  inputs: [],
}

describe('Forma API', () => {
  it('reports configuration state on health', async () => {
    const response = await createApp().request('/health')
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      ok: true,
      service: 'forma-image-api',
      model: IMAGE_MODEL,
      openaiConfigured: false,
    })
  })

  it('returns 503 when the API key is not configured', async () => {
    const response = await createApp().request('/api/image-generation', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(baseRequest),
    })
    assert.equal(response.status, 503)
    const body = await response.json() as { error: { code: string } }
    assert.equal(body.error.code, 'OPENAI_NOT_CONFIGURED')
  })

  it('allows requests from any origin', async () => {
    const response = await createApp().request('/api/image-generation', {
      method: 'OPTIONS',
      headers: {
        origin: 'https://random-tunnel.trycloudflare.com',
        'access-control-request-method': 'POST',
      },
    })

    assert.equal(response.status, 204)
    assert.equal(response.headers.get('access-control-allow-origin'), '*')
  })

  it('validates duplicate image keys before calling the provider', async () => {
    let called = false
    const service: ImageGenerationService = {
      async generate() {
        called = true
        throw new Error('should not run')
      },
    }
    const tinyPng = `data:image/png;base64,${Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]).toString('base64')}`
    const request = {
      ...baseRequest,
      inputs: [
        { key: 'subject', role: 'include', instruction: '', image: tinyPng },
        { key: 'subject', role: 'style', instruction: '', image: tinyPng },
      ],
    }

    const response = await createApp({ imageService: service }).request('/api/image-generation', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
    })
    assert.equal(response.status, 400)
    assert.equal(called, false)
  })

  it('passes a valid request to the service with a request id', async () => {
    let receivedRequestId = ''
    const service: ImageGenerationService = {
      async generate(request, requestId) {
        receivedRequestId = requestId
        return {
          requestId,
          model: IMAGE_MODEL,
          operation: 'generate',
          imageBase64: 'ZmFrZQ==',
          width: 1536,
          height: 1152,
          format: 'PNG',
        }
      },
    }
    const response = await createApp({ imageService: service }).request('/api/image-generation', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-request-id': 'test-request-123',
      },
      body: JSON.stringify(baseRequest),
    })

    assert.equal(response.status, 200)
    assert.equal(receivedRequestId, 'test-request-123')
    assert.equal(response.headers.get('cache-control'), 'no-store')
  })
})
