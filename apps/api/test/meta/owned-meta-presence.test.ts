import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { MetaConnection } from '@forma/contracts'
import { FakeGraphIgProfileClient } from '../../src/ig-audit/graph-ig-profile-client.js'
import { FakeGraphPageClient } from '../../src/meta/graph-page-client.js'
import { loadOwnedMetaPresence } from '../../src/meta/owned-meta-presence.js'
import { researchModelInput } from '../../src/brand-research-service.js'
import type { BrandRecord } from '../../src/domain-repository.js'

const NOW = '2026-07-23T12:00:00.000Z'

describe('owned meta presence for research', () => {
  it('monta snapshot IG+Page e entra no input do modelo', async () => {
    const connection: MetaConnection = {
      id: 'conn_1',
      brandId: 'brand_1',
      userId: 'user_1',
      status: 'connected',
      scopes: ['instagram_basic', 'pages_show_list'],
      assets: {
        pageId: 'page_1',
        pageName: 'Ateliê',
        igUserId: 'ig_1',
        igUsername: 'atelie',
        adAccountIds: [],
      },
      connectedAt: NOW,
      updatedAt: NOW,
      lastError: null,
    }

    const metaConnectRepository = {
      async getConnectionForBrand() {
        return connection
      },
      async get() {
        return { connectionId: connection.id, accessToken: 'token', tokenType: 'user', expiresAt: null }
      },
    }

    const presence = await loadOwnedMetaPresence('user_1', 'brand_1', {
      metaConnectRepository: metaConnectRepository as never,
      igProfileClient: new FakeGraphIgProfileClient({
        igUserId: 'ig_1',
        username: 'atelie',
        biography: 'Cerâmica artesanal.',
        website: 'https://atelie.example',
        followersCount: 900,
        mediaCount: 12,
        media: [
          { id: '1', caption: 'Bowl novo no forno.', mediaType: 'IMAGE' },
          { id: '2', caption: 'Bastidor.', mediaType: 'VIDEO' },
        ],
      }),
      pageClient: new FakeGraphPageClient({
        pageId: 'page_1',
        name: 'Ateliê Forma',
        about: 'Estúdio em BH',
        category: 'Arts & Crafts',
        fanCount: 400,
      }),
    })

    assert.ok(presence)
    assert.equal(presence?.igUsername, 'atelie')
    assert.equal(presence?.biography, 'Cerâmica artesanal.')
    assert.deepEqual(presence?.recentCaptions, ['Bowl novo no forno.', 'Bastidor.'])
    assert.equal(presence?.pageCategory, 'Arts & Crafts')

    const brand = {
      id: 'brand_1',
      userId: 'user_1',
      name: 'Ateliê',
      website: '',
      socialLinks: [],
      description: '',
      industry: '',
      audience: '',
      offer: '',
      voice: '',
      differentiators: '',
      proofPoints: '',
      visualStyle: '',
      guardrails: '',
      preferredTerms: [],
      forbiddenTerms: [],
      country: 'BR',
      language: 'pt-BR',
      timezone: 'America/Sao_Paulo',
      channels: [],
      defaultCta: '',
      palette: [],
      createdAt: NOW,
      updatedAt: NOW,
      research: {
        status: 'idle',
        report: null,
        error: null,
        startedAt: null,
        generatedAt: null,
        revision: 0,
        reviewStatus: 'pending',
        reviewedAt: null,
        editedAt: null,
      },
    } as BrandRecord

    const input = researchModelInput({ userId: 'user_1', brand, ownedMeta: presence })
    assert.equal(input.brand.name, 'Ateliê')
    assert.equal(input.ownedMetaPresence?.connected, true)
    assert.ok((input.ownedMetaPresence?.recentCaptions.length ?? 0) >= 1)
  })

  it('retorna null sem conexão', async () => {
    const presence = await loadOwnedMetaPresence('user_1', 'brand_1', {
      metaConnectRepository: {
        async getConnectionForBrand() {
          return null
        },
        async get() {
          return null
        },
      } as never,
      igProfileClient: new FakeGraphIgProfileClient({ igUserId: 'x' }),
    })
    assert.equal(presence, null)
  })
})
