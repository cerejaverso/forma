/**
 * Owned Meta Graph snapshot for brand research (read-only, best-effort).
 * Captions and page about are signals for the model — not facts without web verify.
 */
import type { MetaConnection } from '@forma/contracts'
import type { GraphIgProfileClient } from '../ig-audit/graph-ig-profile-client.js'
import type { GraphPageClient } from './graph-page-client.js'
import type { MetaConnectRepository } from './meta-connect-repository.js'

export type OwnedMetaPresence = {
  connected: true
  igUsername: string | null
  biography: string | null
  website: string | null
  followersCount: number | null
  mediaCount: number | null
  recentCaptions: string[]
  pageName: string | null
  pageAbout: string | null
  pageCategory: string | null
  pageFans: number | null
  pageWebsite: string | null
  pageLink: string | null
}

export type LoadOwnedMetaPresenceDeps = {
  metaConnectRepository: MetaConnectRepository
  igProfileClient: GraphIgProfileClient
  pageClient?: GraphPageClient
}

function clip(value: string | undefined | null, max: number) {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) return null
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed
}

function captionsFromIg(media: Array<{ caption?: string }> | undefined, max = 12): string[] {
  const out: string[] = []
  for (const item of media ?? []) {
    const caption = clip(item.caption, 280)
    if (!caption) continue
    out.push(caption)
    if (out.length >= max) break
  }
  return out
}

export async function loadOwnedMetaPresence(
  userId: string,
  brandId: string,
  deps: LoadOwnedMetaPresenceDeps,
): Promise<OwnedMetaPresence | null> {
  const connection = await deps.metaConnectRepository.getConnectionForBrand(brandId)
  if (!connection || connection.status !== 'connected' || connection.userId !== userId) {
    return null
  }

  const token = await deps.metaConnectRepository.get(connection.id)
  if (!token?.accessToken) return null

  return snapshotOwnedMetaPresence(connection, token.accessToken, deps)
}

async function snapshotOwnedMetaPresence(
  connection: MetaConnection,
  accessToken: string,
  deps: LoadOwnedMetaPresenceDeps,
): Promise<OwnedMetaPresence | null> {
  let igUsername = connection.assets.igUsername?.trim() || null
  let biography: string | null = null
  let website: string | null = null
  let followersCount: number | null = null
  let mediaCount: number | null = null
  let recentCaptions: string[] = []

  const igUserId = connection.assets.igUserId?.trim()
  if (igUserId) {
    try {
      const ig = await deps.igProfileClient.fetchOwnedProfile({ igUserId, accessToken })
      igUsername = ig.username?.trim() || igUsername
      biography = clip(ig.biography, 500)
      website = clip(ig.website, 300)
      followersCount = typeof ig.followersCount === 'number' ? ig.followersCount : null
      mediaCount = typeof ig.mediaCount === 'number' ? ig.mediaCount : null
      recentCaptions = captionsFromIg(ig.media)
    } catch {
      // Token/scopes may lack IG — Page alone still helps.
    }
  }

  let pageName = connection.assets.pageName?.trim() || null
  let pageAbout: string | null = null
  let pageCategory: string | null = null
  let pageFans: number | null = null
  let pageWebsite: string | null = null
  let pageLink: string | null = null

  const pageId = connection.assets.pageId?.trim()
  if (pageId && deps.pageClient) {
    try {
      const page = await deps.pageClient.fetchOwnedPage({ pageId, accessToken })
      pageName = page.name?.trim() || pageName
      pageAbout = clip(page.about ?? page.description, 500)
      pageCategory = clip(page.category, 120)
      pageFans = typeof page.fanCount === 'number' ? page.fanCount : null
      pageWebsite = clip(page.website, 300)
      pageLink = clip(page.link, 300)
    } catch {
      // optional
    }
  }

  if (!igUsername && !pageName && !biography && !pageAbout) {
    return null
  }

  return {
    connected: true,
    igUsername,
    biography,
    website,
    followersCount,
    mediaCount,
    recentCaptions,
    pageName,
    pageAbout,
    pageCategory,
    pageFans,
    pageWebsite,
    pageLink,
  }
}
