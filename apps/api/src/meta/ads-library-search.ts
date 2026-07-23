import type { CompetitorAdSnapshot } from '@forma/contracts'
import {
  mapArchiveAdToSnapshot,
  type AdsLibraryClient,
} from './ads-library-client.js'
import type { CompetitorAdsRepository } from './competitor-ads-repository.js'

export type SearchAndImportAdsLibraryInput = {
  client: AdsLibraryClient
  repository: CompetitorAdsRepository
  brandId: string
  competitorName: string
  pageIds: string[]
  countries: string[]
  accessToken: string
  now: string
  idFactory: (index: number) => string
}

export type SearchAndImportAdsLibraryResult = {
  ads: CompetitorAdSnapshot[]
  imported: number
}

/**
 * Official Ad Library search → persist CompetitorAdSnapshot with source ads_archive_api.
 * Coverage comes from mapArchiveAdToSnapshot (BR stays assisted_recommended — never scrapes).
 */
export async function searchAndImportAdsLibrary(
  input: SearchAndImportAdsLibraryInput,
): Promise<SearchAndImportAdsLibraryResult> {
  const pageIds = input.pageIds.map((id) => id.trim()).filter(Boolean)
  const countries = input.countries.map((code) => code.trim()).filter(Boolean)
  if (pageIds.length === 0) {
    throw new Error('Informe ao menos um pageId.')
  }
  if (countries.length === 0) {
    throw new Error('Informe ao menos um country.')
  }

  const country = countries[0]!
  const archiveAds = await input.client.searchByPageIds({
    pageIds,
    countries,
    accessToken: input.accessToken,
  })

  const ads: CompetitorAdSnapshot[] = []
  for (let index = 0; index < archiveAds.length; index++) {
    const ad = archiveAds[index]!
    const snapshot = mapArchiveAdToSnapshot({
      ad,
      brandId: input.brandId,
      competitorName: input.competitorName,
      country,
      now: input.now,
      id: input.idFactory(index),
    })
    // Defense-in-depth: official search path is always ads_archive_api.
    const saved = await input.repository.save({
      ...snapshot,
      source: 'ads_archive_api',
    })
    ads.push(saved)
  }

  return { ads, imported: ads.length }
}
