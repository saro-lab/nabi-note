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
