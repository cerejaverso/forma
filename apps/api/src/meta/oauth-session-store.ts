import type { MetaOAuthState } from '@forma/contracts'
import type { OAuthStateStore } from './oauth-state.js'

/**
 * In-process OAuth state + pending connectionId linkage for the Meta Connect API.
 */
export class MetaOAuthSessionStore implements OAuthStateStore {
  private readonly states = new Map<string, MetaOAuthState>()
  private readonly connectionIds = new Map<string, string>()

  async put(state: MetaOAuthState): Promise<void> {
    this.states.set(state.state, state)
  }

  async get(state: string): Promise<MetaOAuthState | null> {
    return this.states.get(state) ?? null
  }

  async save(state: MetaOAuthState): Promise<void> {
    this.states.set(state.state, state)
  }

  linkConnection(state: string, connectionId: string): void {
    this.connectionIds.set(state, connectionId)
  }

  takeConnectionId(state: string): string | null {
    const connectionId = this.connectionIds.get(state) ?? null
    this.connectionIds.delete(state)
    return connectionId
  }
}
