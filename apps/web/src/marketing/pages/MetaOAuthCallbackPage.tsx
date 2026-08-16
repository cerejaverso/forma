import { useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import {
  clearMetaOAuthReturn,
  defaultMetaOAuthReturnPath,
  metaOAuthRedirectUri,
  readMetaOAuthReturn,
  saveMetaEnrichmentNotice,
} from '../identity/metaOAuthSession'
import { navigate } from '../routes'
import { Skeleton } from '../ui'

/**
 * Callback OAuth Meta — troca ?code=&state= no servidor e volta ao returnPath.
 * O cliente nunca cola token/state na UI.
 */
export function MetaOAuthCallbackPage() {
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      const params = new URLSearchParams(window.location.search)
      const code = params.get('code')?.trim() ?? ''
      const state = params.get('state')?.trim() ?? ''
      const oauthError = params.get('error_description') || params.get('error')

      if (oauthError) {
        if (active) setError(oauthError)
        return
      }
      if (!code || !state) {
        if (active) setError('Resposta da Meta incompleta. Tente conectar de novo.')
        return
      }

      const stored = readMetaOAuthReturn()
      if (!stored || stored.state !== state) {
        if (active) setError('Sessão OAuth expirada ou inválida. Clique em Conectar com Meta de novo.')
        return
      }

      const fallbackPath = defaultMetaOAuthReturnPath(stored.brandId)
      try {
        const result = await marketingApi.completeMetaOAuth(stored.brandId, {
          state,
          code,
          redirectUri: stored.redirectUri || metaOAuthRedirectUri(),
        })
        if (result.enrichment?.applied?.length) {
          saveMetaEnrichmentNotice({
            brandId: stored.brandId,
            applied: result.enrichment.applied,
            llmUsed: Boolean(result.enrichment.llmUsed),
          })
        }
        const nextPath = stored.returnPath || fallbackPath
        clearMetaOAuthReturn()
        navigate(nextPath, true)
      } catch (err) {
        if (active) setError(toMessage(err))
      }
    })()
    return () => {
      active = false
    }
  }, [])

  if (error) {
    return (
      <div className="mk-page">
        <div className="mk-wizard-fields" style={{ maxWidth: 480 }}>
          <h1>Não foi possível conectar a Meta</h1>
          <p className="mk-muted" role="alert">{error}</p>
          <button
            type="button"
            className="mk-button mk-button--primary"
            onClick={() => {
              const stored = readMetaOAuthReturn()
              clearMetaOAuthReturn()
              navigate(
                stored
                  ? (stored.returnPath || defaultMetaOAuthReturnPath(stored.brandId))
                  : '/app',
                true,
              )
            }}
          >
            Voltar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mk-page">
      <Skeleton rows={4} />
      <p className="mk-muted">Concluindo conexão com a Meta…</p>
    </div>
  )
}
