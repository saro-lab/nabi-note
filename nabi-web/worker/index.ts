import { DEFAULT_LOCALE, localeCodes, type LocaleCode } from '../docs/.vitepress/locales/codes.ts'


interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> }
}

const LANG_COOKIE = 'lang'

function isLocaleCode(code: string): code is LocaleCode {
  return (localeCodes as string[]).includes(code)
}

function preferredLocale(request: Request): LocaleCode {
  const cookie = new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([^;]*)`).exec(request.headers.get('cookie') ?? '')
  const saved = cookie ? decodeURIComponent(cookie[1]) : ''
  if (isLocaleCode(saved)) {
    return saved
  }

  const header = request.headers.get('accept-language') ?? ''
  const tags = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.map((p) => /^\s*q=([\d.]+)/.exec(p)?.[1]).find(Boolean)
      return { tag: (tag || '').split('-')[0].toLowerCase(), q: q ? Number(q) : 1 }
    })
    .filter((entry) => entry.tag !== '' && !Number.isNaN(entry.q))
    .sort((a, b) => b.q - a.q)

  for (const { tag } of tags) {
    if (isLocaleCode(tag)) {
      return tag
    }
  }
  return DEFAULT_LOCALE
}

async function notFound(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL('/404.html', request.url), { method: 'GET' }))
  return new Response(request.method === 'HEAD' ? null : page.body, {
    status: 404,
    headers: {
      'content-type': page.headers.get('content-type') ?? 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const first = url.pathname.split('/')[1] ?? ''

    if (isLocaleCode(first) || (request.method !== 'GET' && request.method !== 'HEAD')) {
      return notFound(request, env)
    }

    const target = new URL(url)
    target.pathname = `/${preferredLocale(request)}${url.pathname.replace(/\/+$/, '')}`

    const probe = await env.ASSETS.fetch(new Request(target, { method: 'HEAD' }))
    if (probe.status >= 400) {
      return notFound(request, env)
    }

    return new Response(null, {
      status: 302,
      headers: {
        location: target.pathname + target.search,
        vary: 'Accept-Language, Cookie',
        'cache-control': 'no-store',
      },
    })
  },
}
