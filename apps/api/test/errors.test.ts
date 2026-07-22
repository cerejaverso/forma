import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { describeError } from '../src/errors.js'

describe('provider error mapping', () => {
  it('preserves the requestID exposed by the OpenAI SDK', () => {
    const result = describeError({
      name: 'APIError',
      status: 429,
      requestID: 'req_openai_123',
    })

    assert.equal(result.status, 429)
    assert.equal(result.providerRequestId, 'req_openai_123')
    assert.equal(result.retryable, true)
  })

  it('maps connection failures to retryable upstream errors', () => {
    const result = describeError({ name: 'APIConnectionError' })

    assert.equal(result.status, 502)
    assert.equal(result.code, 'OPENAI_CONNECTION_ERROR')
    assert.equal(result.retryable, true)
  })

  it('maps moderation failures to non-retryable user errors', () => {
    const result = describeError({
      status: 400,
      code: 'moderation_blocked',
      requestID: 'req_moderation',
    })

    assert.equal(result.status, 422)
    assert.equal(result.code, 'MODERATION_BLOCKED')
    assert.equal(result.retryable, false)
    assert.equal(result.providerRequestId, 'req_moderation')
  })
})
