import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { defineConfig, type HeadConfig } from 'vitepress'
import tailwindcss from '@tailwindcss/vite'
import { findAvailablePort } from '../../scripts/local-port.mjs'

import { GA_ID } from './src/ga.ts'
import { DEFAULT_LOCALE, localeCodes, messages, vitepressLocales, type LocaleCode } from './locales/index.ts'
import { hasLocalePage } from './src/nav.ts'

const NABI_NOTE_SRC = fileURLToPath(new URL('../../../nabi-npm/src/index.ts', import.meta.url))
const NABI_VIEWER_SRC = fileURLToPath(new URL('../../../nabi-npm/src/viewer/index.ts', import.meta.url))
const NABI_MERGE_SRC = fileURLToPath(new URL('../../../nabi-npm/src/merge/index.ts', import.meta.url))
const NABI_DIFF_SRC = fileURLToPath(new URL('../../../nabi-npm/src/diff/index.ts', import.meta.url))
const NABI_SSR_SRC = fileURLToPath(new URL('../../../nabi-npm/src/ssr.ts', import.meta.url))
const NABI_CSS_LOCAL = fileURLToPath(new URL('../../../nabi-npm/dist/nabi.css', import.meta.url))
const NABI_CSS = existsSync(NABI_CSS_LOCAL)
  ? NABI_CSS_LOCAL
  : createRequire(import.meta.url).resolve('nabi-note/nabi.css')

const SITE_HOST = 'https://nabi.saro.me'
const SITE_TITLE = messages[DEFAULT_LOCALE].title
const SITE_DESC = messages[DEFAULT_LOCALE].description

const FONT_TEXT =
  'https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400..700&family=Noto+Serif:wght@400;600&family=Noto+Sans+Mono:wght@400&display=swap'

function asyncStylesheet(href: string): HeadConfig[] {
  return [
    ['link', { rel: 'stylesheet', href, media: 'print', onload: "this.media='all'" }],
    ['noscript', {}, `<link rel="stylesheet" href="${href}">`],
  ]
}

function splitLocale(relativePath: string): { locale: LocaleCode | ''; path: string } {
  const [first, ...rest] = relativePath.replace(/\.md$/, '').split('/')
  if (!localeCodes.includes(first as never)) {
    return { locale: '', path: '' }
  }
  return { locale: first as LocaleCode, path: rest.length ? `/${rest.join('/')}` : '' }
}

export default defineConfig({
  title: SITE_TITLE,
  titleTemplate: false,
  description: SITE_DESC,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/nabi-note.svg' }],
    ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    ...asyncStylesheet(FONT_TEXT),
    ['script', { async: '', src: `https://www.googletagmanager.com/gtag/js?id=${GA_ID}` }],
    ['meta', { name: 'viewport', content: 'width=device-width,initial-scale=1,interactive-widget=resizes-content' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  sitemap: { hostname: SITE_HOST },
  transformPageData(pageData) {
    const { locale, path } = splitLocale(pageData.relativePath)
    const localized = messages[locale || DEFAULT_LOCALE]
    const siteTitle = localized.title
    const isSitePage = pageData.frontmatter.layout === 'home' || pageData.relativePath === '404.md'
    const url = locale ? `${SITE_HOST}/${locale}${path}` : SITE_HOST
    const title = isSitePage || !pageData.title ? siteTitle : `${siteTitle} | ${pageData.title}`
    const description = pageData.description || localized.description
    const shareImage = locale && locale !== DEFAULT_LOCALE ? `${SITE_HOST}/og/${locale}.png` : `${SITE_HOST}/og.png`

    pageData.title = title
    pageData.titleTemplate = false

    const head: HeadConfig[] = [
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:site_name', content: localized.productName }],
      ['meta', { property: 'og:image', content: shareImage }],
      ['meta', { property: 'og:image:type', content: 'image/png' }],
      ['meta', { property: 'og:image:width', content: '1200' }],
      ['meta', { property: 'og:image:height', content: '630' }],
      ['meta', { property: 'og:image:alt', content: siteTitle }],
      ['meta', { name: 'twitter:image', content: shareImage }],
      ['meta', { name: 'twitter:image:alt', content: siteTitle }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { name: 'twitter:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { name: 'twitter:description', content: description }],
    ]

    if (locale) {
      for (const code of localeCodes) {
        if (!hasLocalePage(path, code)) continue
        head.push(['link', { rel: 'alternate', hreflang: code, href: `${SITE_HOST}/${code}${path}` }])
      }
      const defaultLocale = hasLocalePage(path, DEFAULT_LOCALE) ? DEFAULT_LOCALE : locale
      head.push(['link', { rel: 'alternate', hreflang: 'x-default', href: `${SITE_HOST}/${defaultLocale}${path}` }])
    }

    head.push([
      'script',
      { type: 'application/ld+json' },
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': locale ? 'TechArticle' : 'WebSite',
        name: title,
        url,
        description,
        inLanguage: locale || DEFAULT_LOCALE,
        publisher: { '@type': 'Organization', name: localized.productName, url: SITE_HOST },
      }),
    ])

    pageData.frontmatter.head = [...(pageData.frontmatter.head ?? []), ...head]
  },
  async buildEnd(siteConfig) {
    const { readdir, readFile, writeFile } = await import('node:fs/promises')
    const { join } = await import('node:path')
    const out = siteConfig.outDir

    const chunkDir = join(out, 'assets', 'chunks')
    const core = (await readdir(chunkDir).catch(() => [] as string[])).find((name) =>
      /^src\.[\w-]+\.js$/.test(name),
    )
    if (!core) return
    const tag = `<link rel="modulepreload" href="/assets/chunks/${core}">`

    const walk = async (dir: string): Promise<string[]> => {
      const found: string[] = []
      for (const item of await readdir(dir, { withFileTypes: true })) {
        const full = join(dir, item.name)
        if (item.isDirectory()) found.push(...(await walk(full)))
        else if (item.name.endsWith('.html')) found.push(full)
      }
      return found
    }

    let touched = 0
    for (const file of await walk(out)) {
      const html = await readFile(file, 'utf8')
      if (!html.includes('demo-host') || html.includes(tag)) continue
      await writeFile(file, html.replace('</head>', `${tag}</head>`))
      touched += 1
    }
    console.log(`[modulepreload] 편집기 코어를 ${touched} 쪽에 미리 걸었다 — ${core}`)
  },
  locales: vitepressLocales,
  appearance: true,
  cleanUrls: true,
  vite: {
    plugins: [
      tailwindcss() as never,
      {
        name: 'nabi-local-port',
        async configureServer(server) {
          const options = server.config.server
          options.port = await findAvailablePort(options.port ?? 5173, options)
        },
      },
    ],
    server: {
      strictPort: false,
      fs: {
        allow: [
          fileURLToPath(new URL('../../../nabi-npm/src/style/icons', import.meta.url)),
          fileURLToPath(new URL('../../../nabi-npm/dist/icons', import.meta.url)),
        ],
      },
    },
    build: {
      target: 'esnext',
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: (id: string) => {
                  const m = /@shikijs[\\/]langs[\\/]dist[\\/]([^\\/]+)\.mjs$/.exec(id)
                  return m ? `lang-${m[1]}` : null
                },
                includeDependenciesRecursively: false,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        'nabi-note/viewer': NABI_VIEWER_SRC,
        'nabi-note/diff': NABI_DIFF_SRC,
        'nabi-note/merge': NABI_MERGE_SRC,
        'nabi-note/nabi.css': NABI_CSS,
        'nabi-note/ssr': NABI_SSR_SRC,
        'nabi-note': NABI_NOTE_SRC,
      },
    },
  },
})
