import {
  AtSign,
  Camera,
  Clapperboard,
  Globe2,
  Link2,
  Music2,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Field, Input, Textarea } from './ui'
import {
  SOCIAL_NETWORKS,
  type SocialNetworkId,
  type SocialProfileValues,
} from './socialProfiles'

/** Lucide dropped brand glyphs — keep network-specific shapes without trademark icons. */
const ICONS: Record<SocialNetworkId, LucideIcon> = {
  instagram: Camera,
  linkedin: Users,
  tiktok: Music2,
  facebook: Globe2,
  youtube: Clapperboard,
  x: AtSign,
  other: Link2,
}

type Props = {
  value: SocialProfileValues
  onChange: (next: SocialProfileValues) => void
  hint?: string
}

export function SocialProfilesField({ value, onChange, hint }: Props) {
  const setNetwork = (id: SocialNetworkId, nextValue: string) => {
    onChange({ ...value, [id]: nextValue })
  }

  return (
    <div className="mk-social-profiles">
      {hint ? <p className="mk-muted mk-social-profiles__hint">{hint}</p> : null}
      <div className="mk-social-profiles__grid">
        {SOCIAL_NETWORKS.filter((network) => network.id !== 'other').map((network) => {
          const Icon = ICONS[network.id]
          return (
            <Field key={network.id} label={network.label}>
              <span className="mk-input-with-icon">
                <Icon aria-hidden="true" />
                <Input
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  value={value[network.id]}
                  onChange={(event) => setNetwork(network.id, event.target.value)}
                  placeholder={network.placeholder}
                  aria-label={`URL do ${network.label}`}
                />
              </span>
            </Field>
          )
        })}
      </div>
      <Field label="Outro perfil" hint="Uma URL por linha, se não for uma das redes acima.">
        <span className="mk-input-with-icon mk-input-with-icon--textarea">
          <Link2 aria-hidden="true" />
          <Textarea
            rows={2}
            value={value.other}
            onChange={(event) => setNetwork('other', event.target.value)}
            placeholder="https://…"
            aria-label="Outros perfis públicos"
          />
        </span>
      </Field>
    </div>
  )
}
