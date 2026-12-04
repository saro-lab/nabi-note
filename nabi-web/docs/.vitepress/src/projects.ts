import type { MessageKey } from '../locales/index.ts'

export const REPO = 'https://github.com/saro-lab/nabi-note'

export interface ProjectLink {
  readonly name: string
  readonly icon: string
  readonly href: string
}

export const PROJECTS: readonly ProjectLink[] = [
  { name: 'SARO Lab', icon: '/logo/saro-lab.svg', href: 'https://lab.saro.me' },
  { name: 'DAT', icon: '/logo/dat.svg', href: 'https://dat.saro.me' },
  { name: 'Ticketing', icon: '/logo/ticketing.svg', href: 'https://ticketing.saro.me' },
]

const NABI_APPS = [
  { slug: 'nabi-view', nameKey: 'nabi_view_name' },
  { slug: 'nabi-player', nameKey: 'nabi_player_name' },
  { slug: 'nabi-screen', nameKey: 'nabi_screen_name' },
] as const

export function nabiFamilyLinks(locale: string, t: (key: MessageKey) => string): ProjectLink[] {
  return NABI_APPS.map(({ slug, nameKey }) => ({
    name: t(nameKey),
    icon: `/logo/${slug}.png`,
    href: `https://lab.saro.me/${locale}/app/${slug}`,
  }))
}
