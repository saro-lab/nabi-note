import type { NavItem } from './nav.ts'

const BRANCHES: readonly (readonly NavItem[])[] = [
  [
    { path: '/wing/inline/bold', key: 'menu_inline_bold' },
    { path: '/wing/inline/italic', key: 'menu_inline_italic' },
    { path: '/wing/inline/underline', key: 'menu_inline_underline' },
    { path: '/wing/inline/strikethrough', key: 'menu_inline_strikethrough' },
    { path: '/wing/inline/superscript', key: 'menu_inline_superscript' },
    { path: '/wing/inline/subscript', key: 'menu_inline_subscript' },
    { path: '/wing/inline/link', key: 'menu_inline_link' },
    { path: '/wing/inline/footnote', key: 'menu_inline_footnote' },
    { path: '/wing/inline/highlight', key: 'menu_inline_highlight' },
    { path: '/wing/inline/text-color', key: 'menu_inline_text_color' },
  ],
  [
    { path: '/wing/block/heading', key: 'menu_block_heading' },
    { path: '/wing/block/bullet-list', key: 'menu_block_bullet_list' },
    { path: '/wing/block/ordered-list', key: 'menu_block_ordered_list' },
    { path: '/wing/block/task-list', key: 'menu_block_task_list' },
    { path: '/wing/block/table', key: 'menu_block_table' },
    { path: '/wing/block/image', key: 'menu_block_image' },
    { path: '/wing/block/youtube', key: 'menu_block_youtube' },
    { path: '/wing/block/code', key: 'menu_block_code' },
    { path: '/wing/block/details', key: 'menu_block_details' },
    { path: '/wing/block/quote', key: 'menu_block_quote' },
    { path: '/wing/block/divider', key: 'menu_block_divider' },
  ],
  [
    { path: '/wing/etc/align', key: 'menu_etc_align' },
    { path: '/wing/etc/dropcap', key: 'menu_etc_dropcap' },
    { path: '/wing/etc/typeface', key: 'menu_etc_typeface' },
    { path: '/wing/etc/font-size', key: 'menu_etc_font_size' },
    { path: '/wing/etc/clear-format', key: 'menu_etc_clear_format' },
    { path: '/wing/etc/upload', key: 'menu_etc_upload' },
  ],
]

const ID_BY_PATH: Readonly<Record<string, string>> = {
  '/wing/inline/bold': 'b',
  '/wing/inline/italic': 'i',
  '/wing/inline/underline': 'u',
  '/wing/inline/strikethrough': 's',
  '/wing/inline/superscript': 'sup',
  '/wing/inline/subscript': 'sub',
  '/wing/inline/link': 'a',
  '/wing/inline/footnote': 'fn',
  '/wing/inline/highlight': 'hl',
  '/wing/inline/text-color': 'tc',

  '/wing/block/heading': 'h',
  '/wing/block/bullet-list': 'ul',
  '/wing/block/ordered-list': 'ol',
  '/wing/block/task-list': 'tl',
  '/wing/block/table': 'table',
  '/wing/block/float': 'float',
  '/wing/block/image': 'img',
  '/wing/block/youtube': 'youtube',
  '/wing/block/code': 'code',
  '/wing/block/details': 'details',
  '/wing/block/quote': 'quote',
  '/wing/block/divider': 'hr',

  '/wing/etc/align': 'align',
  '/wing/etc/dropcap': 'dc',
  '/wing/etc/typeface': 'tf',
  '/wing/etc/font-size': 'fs',
  '/wing/etc/clear-format': 'clearFormat',
  '/wing/etc/upload': 'upload',
}

const EXTRA_BY_PATH: Readonly<Record<string, readonly string[]>> = {
  '/wing/etc/clear-format': ['b', 'i', 'u', 's'],
  '/wing/etc/upload': ['img', 'a'],
}

export function wingsFor(path: string): string[] {
  if (path === '/wing/block/table' || path === '/wing/block/float') {
    return ['table', 'img', 'b', 'h', 'align', 'dc', 'ul', 'ol', 'tl', 'quote', 'code', 'details', 'youtube', 'hr', 'upload', 'a',
      ...(path === '/wing/block/float' ? ['float'] : [])]
  }
  const branch = BRANCHES.find((items) => items.some((item) => item.path === path))
  const index = branch?.findIndex((item) => item.path === path) ?? -1

  const paths =
    branch && index >= 0
      ? [branch[index - 1], branch[index], branch[index + 1]]
          .filter((item): item is NavItem => item !== undefined)
          .map((item) => item.path)
      : [path]

  const ids = paths.flatMap((each) => {
    const id = ID_BY_PATH[each]
    return id ? [id] : []
  })

  const extras = paths.flatMap((each) => EXTRA_BY_PATH[each] ?? [])
  return [...new Set([...ids, ...extras])]
}
