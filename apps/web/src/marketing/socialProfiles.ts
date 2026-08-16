export type SocialNetworkId =
  | 'instagram'
  | 'linkedin'
  | 'tiktok'
  | 'facebook'
  | 'youtube'
  | 'x'
  | 'other'

export type SocialNetworkDef = {
  id: SocialNetworkId
  label: string
  placeholder: string
  hostHints: string[]
}

export const SOCIAL_NETWORKS: SocialNetworkDef[] = [
  { id: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/sua-marca', hostHints: ['instagram.com', 'instagr.am'] },
  { id: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/company/sua-marca', hostHints: ['linkedin.com'] },
  { id: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@sua-marca', hostHints: ['tiktok.com'] },
  { id: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/sua-marca', hostHints: ['facebook.com', 'fb.com', 'fb.me'] },
  { id: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@sua-marca', hostHints: ['youtube.com', 'youtu.be'] },
  { id: 'x', label: 'X', placeholder: 'https://x.com/sua-marca', hostHints: ['x.com', 'twitter.com'] },
  { id: 'other', label: 'Outro', placeholder: 'https://…', hostHints: [] },
]

export type SocialProfileValues = Record<SocialNetworkId, string>

export function emptySocialProfiles(): SocialProfileValues {
  return {
    instagram: '',
    linkedin: '',
    tiktok: '',
    facebook: '',
    youtube: '',
    x: '',
    other: '',
  }
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

export function detectSocialNetwork(url: string): SocialNetworkId {
  const host = hostOf(url)
  if (!host) return 'other'
  for (const network of SOCIAL_NETWORKS) {
    if (network.id === 'other') continue
    if (network.hostHints.some((hint) => host === hint || host.endsWith(`.${hint}`))) {
      return network.id
    }
  }
  return 'other'
}

/** URLs → campos por rede. Vários "other" viram linhas no campo Outro. */
export function socialLinksToProfiles(links: string[] | undefined): SocialProfileValues {
  const next = emptySocialProfiles()
  const others: string[] = []
  for (const raw of links ?? []) {
    const url = raw.trim()
    if (!url) continue
    const network = detectSocialNetwork(url)
    if (network === 'other') {
      others.push(url)
      continue
    }
    if (!next[network]) next[network] = url
    else others.push(url)
  }
  next.other = others.join('\n')
  return next
}

export function profilesToSocialLinks(profiles: SocialProfileValues, max = 12): string[] {
  const urls: string[] = []
  for (const network of SOCIAL_NETWORKS) {
    if (network.id === 'other') {
      for (const line of profiles.other.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (trimmed) urls.push(trimmed)
      }
      continue
    }
    const trimmed = profiles[network.id].trim()
    if (trimmed) urls.push(trimmed)
  }
  return [...new Set(urls)].slice(0, max)
}

export function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function validateSocialProfiles(profiles: SocialProfileValues, max = 12): string {
  const links = profilesToSocialLinks(profiles, 99)
  if (links.length > max) return `Adicione no máximo ${max} perfis públicos.`
  if (links.some((url) => !isHttpUrl(url))) {
    return 'Confira os perfis: cada um precisa ser uma URL completa (http:// ou https://).'
  }
  return ''
}
