
export const SAMPLE_KEYS = [
  'main',
  'small',
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'superscript',
  'subscript',
  'link',
  'footnote',
  'highlight',
  'text_color',
  'heading',
  'bullet_list',
  'ordered_list',
  'task_list',
  'table',
  'float',
  'image',
  'youtube',
  'code',
  'details',
  'quote',
  'divider',
  'align',
  'font_size',
  'typeface',
  'dropcap',
  'clear_format',
  'upload',
] as const

export type SampleKey = (typeof SAMPLE_KEYS)[number]

export function messageKeyFor(key: SampleKey): string {
  return key === 'main' ? 'demo_html' : `demo_html_${key}`
}

export type SampleTree = readonly unknown[]
export type SampleTrees = Readonly<Record<SampleKey, SampleTree>>

const SAMPLE_BY_PATH: Readonly<Record<string, SampleKey>> = {
  '/wing/inline/bold': 'bold',
  '/wing/inline/italic': 'italic',
  '/wing/inline/underline': 'underline',
  '/wing/inline/strikethrough': 'strikethrough',
  '/wing/inline/superscript': 'superscript',
  '/wing/inline/subscript': 'subscript',
  '/wing/inline/link': 'link',
  '/wing/inline/footnote': 'footnote',
  '/wing/inline/highlight': 'highlight',
  '/wing/inline/text-color': 'text_color',

  '/wing/block/heading': 'heading',
  '/wing/block/bullet-list': 'bullet_list',
  '/wing/block/ordered-list': 'ordered_list',
  '/wing/block/task-list': 'task_list',
  '/wing/block/table': 'table',
  '/wing/block/float': 'float',
  '/wing/block/image': 'image',
  '/wing/block/youtube': 'youtube',
  '/wing/block/code': 'code',
  '/wing/block/details': 'details',
  '/wing/block/quote': 'quote',
  '/wing/block/divider': 'divider',

  '/wing/etc/align': 'align',
  '/wing/etc/dropcap': 'dropcap',
  '/wing/etc/typeface': 'typeface',
  '/wing/etc/font-size': 'font_size',
  '/wing/etc/clear-format': 'clear_format',
  '/wing/etc/upload': 'upload',
}

export function sampleKeyFor(path: string): SampleKey {
  return SAMPLE_BY_PATH[path] ?? 'small'
}

const TREES: Readonly<Record<string, () => Promise<{ trees: SampleTrees }>>> = {
  en: () => import('../trees/en.ts'),
  ko: () => import('../trees/ko.ts'),
  ja: () => import('../trees/ja.ts'),
  zh: () => import('../trees/zh.ts'),
  de: () => import('../trees/de.ts'),
  fr: () => import('../trees/fr.ts'),
  es: () => import('../trees/es.ts'),
  pt: () => import('../trees/pt.ts'),
  ru: () => import('../trees/ru.ts'),
  ar: () => import('../trees/ar.ts'),
  hi: () => import('../trees/hi.ts'),
  bn: () => import('../trees/bn.ts'),
  ur: () => import('../trees/ur.ts'),
  id: () => import('../trees/id.ts'),
  fa: () => import('../trees/fa.ts'),
  mr: () => import('../trees/mr.ts'),
  vi: () => import('../trees/vi.ts'),
  te: () => import('../trees/te.ts'),
  ha: () => import('../trees/ha.ts'),
  tr: () => import('../trees/tr.ts'),
  sw: () => import('../trees/sw.ts'),
  ta: () => import('../trees/ta.ts'),
  th: () => import('../trees/th.ts'),
  it: () => import('../trees/it.ts'),
}

export async function loadSampleTrees(lang: string): Promise<SampleTrees> {
  const code = (lang || 'en').split('-')[0] as string
  const load = TREES[code] ?? (TREES['en'] as () => Promise<{ trees: SampleTrees }>)
  return (await load()).trees
}
