import { createContentLoader } from 'vitepress'


function clean(html?: string): string {
  return (
    html
      ?.replace(/<[^>]+>/g, ' ')
      .replace(/&#8203;|​/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || ''
  )
}

export interface SearchDoc {
  readonly id: string
  readonly title: string
  readonly text: string
}

export function localeIndex(locale: string) {
  return createContentLoader(`${locale}/**/*.md`, {
    includeSrc: false,
    render: true,
    transform(raw): SearchDoc[] {
      return raw.map(({ url, frontmatter, html }) => {
        const firstHeading = clean(html?.match(/<h1[^>]*>(.*?)<\/h1>/i)?.[1])
        return {
          id: url,
          title: clean(frontmatter.title as string | undefined) || firstHeading || 'NABI NOTE',
          text: clean(html),
        }
      })
    },
  })
}
