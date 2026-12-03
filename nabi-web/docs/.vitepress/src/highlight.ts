import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { bundledLanguages } from 'shiki/langs'
import type { CodeHighlighter, CodeToken } from 'nabi-note'

const THEME = 'github-light'

const DOC_THEMES = { light: 'github-light', dark: 'github-dark' } as const

const LOADERS: Readonly<Record<string, () => Promise<unknown>>> = bundledLanguages

const SCOPE_TYPES: readonly (readonly [string, string])[] = [
  ['comment', 'comment'],
  ['string.regexp', 'regexp'],
  ['string', 'string'],
  ['constant.numeric', 'number'],
  ['constant.language', 'literal'],
  ['constant.character', 'literal'],
  ['constant.other', 'literal'],
  ['markup.inserted', 'tag'],
  ['markup.deleted', 'keyword'],
  ['markup.changed', 'attribute'],
  ['markup.heading', 'keyword'],
  ['entity.name.section', 'keyword'],
  ['markup.bold', 'class'],
  ['markup.italic', 'function'],
  ['markup.underline.link', 'attribute'],
  ['markup.inline.raw', 'string'],
  ['markup.fenced_code', 'string'],
  ['markup.quote', 'comment'],
  ['meta.diff', 'meta'],
  ['keyword.operator', 'operator'],
  ['keyword', 'keyword'],
  ['storage', 'keyword'],
  ['entity.name.function', 'function'],
  ['support.function', 'function'],
  ['entity.name.tag', 'tag'],
  ['entity.other.attribute-name', 'attribute'],
  ['support.type.property-name', 'attribute'],
  ['entity.name.type', 'class'],
  ['entity.name.class', 'class'],
  ['entity.other.inherited-class', 'class'],
  ['support.class', 'class'],
  ['support.type', 'class'],
  ['variable', 'variable'],
  ['punctuation', 'punctuation'],
]

export interface CodeHighlighting {
  readonly highlight: CodeHighlighter
  onGrammarLoaded(listener: () => void): () => void
}

let corePromise: Promise<HighlighterCore | null> | null = null

function getCore(): Promise<HighlighterCore | null> {
  corePromise ??= createHighlighterCore({
    langs: [],
    themes: [import('@shikijs/themes/github-light'), import('@shikijs/themes/github-dark')],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  }).catch(() => {
    corePromise = null
    return null
  })
  return corePromise
}

export async function loadCodeHighlighting(): Promise<CodeHighlighting | null> {
  const core = await getCore()
  if (!core) {
    return null
  }

  const ready = new Set<string>()
  const loading = new Set<string>()
  const listeners = new Set<() => void>()

  const request = (name: string): void => {
    const loader = LOADERS[name]
    if (!loader || ready.has(name) || loading.has(name)) {
      return
    }
    loading.add(name)
    void core
      .loadLanguage(loader() as never)
      .then(() => {
        ready.add(name)
        for (const listener of listeners) listener()
      })
      .catch(() => {
      })
      .finally(() => loading.delete(name))
  }

  const highlight: CodeHighlighter = (code, language) => {
    const name = (language ?? '').toLowerCase()
    if (name === '' || !(name in LOADERS)) {
      return null
    }
    if (!ready.has(name)) {
      request(name)
      return null
    }
    return tokenize(core, code, name)
  }

  return {
    highlight,
    onGrammarLoaded(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

const docLoaded = new Set<string>()

export async function highlightToHtml(code: string, language: string): Promise<string> {
  const core = await getCore()
  if (!core) {
    return ''
  }

  const name = language.toLowerCase()
  const loader = LOADERS[name]
  if (loader && !docLoaded.has(name)) {
    try {
      await core.loadLanguage(loader() as never)
      docLoaded.add(name)
    } catch {
    }
  }

  try {
    return core.codeToHtml(code, {
      lang: docLoaded.has(name) ? name : 'text',
      themes: DOC_THEMES,
      defaultColor: false,
    })
  } catch {
    return ''
  }
}

function tokenize(core: HighlighterCore, code: string, lang: string): readonly CodeToken[] | null {
  let lines
  try {
    lines = core.codeToTokens(code, { lang, theme: THEME, includeExplanation: 'scopeName' }).tokens
  } catch {
    return null
  }

  const tokens: CodeToken[] = []
  lines.forEach((line, index) => {
    if (index > 0) {
      tokens.push({ text: '\n' })
    }
    for (const token of line) {
      for (const piece of token.explanation ?? [{ content: token.content, scopes: [] }]) {
        if (piece.content === '') continue
        const type = typeOf(piece.scopes)
        tokens.push(type ? { text: piece.content, type } : { text: piece.content })
      }
    }
  })

  return tokens.map((token) => token.text).join('') === code ? tokens : null
}

function typeOf(scopes: readonly { readonly scopeName: string }[] | undefined): string | null {
  if (!scopes || scopes.length === 0) {
    return null
  }

  let punctuation: string | null = null
  for (let index = scopes.length - 1; index >= 0; index -= 1) {
    const type = matchScope(scopes[index]!.scopeName)
    if (type !== null && type !== 'punctuation') {
      return type
    }
    if (type !== null && punctuation === null) {
      punctuation = type
    }
  }
  return punctuation
}

function matchScope(scope: string): string | null {
  for (const [prefix, type] of SCOPE_TYPES) {
    if (scope === prefix || scope.startsWith(`${prefix}.`)) {
      return type
    }
  }
  return null
}
