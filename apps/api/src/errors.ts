export class InputImageError extends Error {
  readonly code = 'UNSUPPORTED_IMAGE'

  constructor(message: string) {
    super(message)
    this.name = 'InputImageError'
  }
}

export class ProviderResponseError extends Error {
  readonly code = 'INVALID_PROVIDER_RESPONSE'

  constructor(message: string) {
    super(message)
    this.name = 'ProviderResponseError'
  }
}

export type ErrorDescriptor = {
  status: 400 | 401 | 413 | 415 | 422 | 429 | 500 | 502 | 503 | 504
  code: string
  message: string
  retryable: boolean
  providerRequestId?: string
}

type ProviderErrorLike = {
  status?: number
  code?: string
  request_id?: string
  requestID?: string
  name?: string
}

function providerRequestId(error: ProviderErrorLike) {
  return error.requestID ?? error.request_id
}

export function describeError(error: unknown): ErrorDescriptor {
  if (error instanceof InputImageError) {
    return {
      status: 415,
      code: error.code,
      message: error.message,
      retryable: false,
    }
  }

  if (error instanceof ProviderResponseError) {
    return {
      status: 502,
      code: error.code,
      message: 'A OpenAI não retornou uma imagem válida.',
      retryable: true,
    }
  }

  if (
    error
    && typeof error === 'object'
    && 'name' in error
    && (error as { name?: string }).name === 'ZodError'
  ) {
    return {
      status: 502,
      code: 'INVALID_PROVIDER_RESPONSE',
      message: 'A resposta do modelo não passou na validação estruturada.',
      retryable: true,
    }
  }

  const providerError = error as ProviderErrorLike
  if (providerError.name === 'APIConnectionTimeoutError' || providerError.name === 'APITimeoutError') {
    return {
      status: 504,
      code: 'OPENAI_TIMEOUT',
      message: 'A geração demorou demais. Tente novamente.',
      retryable: true,
      providerRequestId: providerRequestId(providerError),
    }
  }

  if (providerError.code === 'moderation_blocked') {
    return {
      status: 422,
      code: 'MODERATION_BLOCKED',
      message: 'Esse pedido não passou pelos filtros de segurança. Ajuste o prompt ou as imagens.',
      retryable: false,
      providerRequestId: providerRequestId(providerError),
    }
  }

  if (providerError.status === 429) {
    return {
      status: 429,
      code: 'OPENAI_RATE_LIMIT',
      message: 'Muitas gerações ao mesmo tempo. Aguarde um pouco e tente novamente.',
      retryable: true,
      providerRequestId: providerRequestId(providerError),
    }
  }

  if (providerError.status === 400 || providerError.status === 422) {
    return {
      status: 422,
      code: providerError.code ?? 'OPENAI_REQUEST_REJECTED',
      message: 'A OpenAI recusou o pedido. Revise o prompt e as imagens.',
      retryable: false,
      providerRequestId: providerRequestId(providerError),
    }
  }

  if (providerError.status === 401 || providerError.status === 403) {
    return {
      status: 502,
      code: 'OPENAI_AUTH_ERROR',
      message: 'A API de imagens não está autenticada corretamente.',
      retryable: false,
      providerRequestId: providerRequestId(providerError),
    }
  }

  if (typeof providerError.status === 'number' && providerError.status >= 500) {
    return {
      status: 502,
      code: 'OPENAI_UNAVAILABLE',
      message: 'O serviço de imagens está indisponível no momento.',
      retryable: true,
      providerRequestId: providerRequestId(providerError),
    }
  }

  if (providerError.name === 'APIConnectionError') {
    return {
      status: 502,
      code: 'OPENAI_CONNECTION_ERROR',
      message: 'Não foi possível conectar ao serviço de imagens.',
      retryable: true,
      providerRequestId: providerRequestId(providerError),
    }
  }

  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'Não foi possível concluir a operação.',
    retryable: false,
  }
}
