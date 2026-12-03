import { cocoon } from '../schema/cocoon.js';
import type { SchemaEnv } from '../schema/env.js';
import { $guarded, $ownDataArray, $ownDataObject, $snapshotNodes } from '../schema/json.js';
import { BR, P } from '../schema/reserved.js';
import type { AttrValue, Attrs, ElementNode, NabiDoc, NabiNode } from '../schema/types.js';
import { safeUrl, youtubeId } from './url.js';
import { language, name, span, text, width } from './values.js';

export interface ParseText {
  readonly kind: 'text';
  readonly text: string;
}

export interface ParseElement {
  readonly kind: 'element';
  readonly tag: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly children: readonly ParseNode[];
}

export type ParseNode = ParseText | ParseElement;

function snapshotParseNode(value: unknown, active: WeakSet<object>): ParseNode | null {
  const raw = $ownDataObject(value);
  if (!raw || active.has(value as object)) return null;
  const kind = raw['kind']?.value;
  active.add(value as object);
  try {
    if (kind === 'text') {
      const content = raw['text']?.value;
      return typeof content === 'string' ? { kind: 'text', text: content } : null;
    }
    if (kind !== 'element') return null;
    const tag = raw['tag']?.value;
    const attrs = $ownDataObject(raw['attrs']?.value);
    const childrenValue = raw['children']?.value;
    const children = $ownDataArray(childrenValue);
    if (typeof tag !== 'string' || !attrs || !children || active.has(childrenValue as object)) return null;
    const copiedAttrs: Record<string, string> = {};
    for (const [name, descriptor] of Object.entries(attrs)) {
      if (typeof descriptor.value !== 'string') return null;
      const normalized = name.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(copiedAttrs, normalized)) return null;
      copiedAttrs[normalized] = descriptor.value;
    }
    active.add(childrenValue as object);
    const copiedChildren: ParseNode[] = [];
    try {
      for (const child of children) {
        const copied = snapshotParseNode(child, active);
        if (!copied) return null;
        copiedChildren.push(copied);
      }
    } finally {
      active.delete(childrenValue as object);
    }
    return { kind: 'element', tag: tag.toLowerCase(), attrs: copiedAttrs, children: copiedChildren };
  } finally {
    active.delete(value as object);
  }
}

export function $snapshotParseNodes(value: unknown): ParseNode[] | null {
  const nodes = $ownDataArray(value);
  if (!nodes) return null;
  const active = new WeakSet<object>();
  active.add(value as object);
  const out: ParseNode[] = [];
  try {
    for (const node of nodes) {
      const copied = snapshotParseNode(node, active);
      if (!copied) return null;
      out.push(copied);
    }
  } finally {
    active.delete(value as object);
  }
  return out;
}

export interface ImportOptions {
  readonly env: SchemaEnv;
  readonly allowLocalUrls?: boolean;
  readonly claim?: (el: ParseElement, inner: (block: boolean) => NabiNode[]) => NabiNode[] | null;
}

interface Cx {
  readonly allowLocal: boolean;
  readonly claim: ImportOptions['claim'];
  readonly item: string;
}

const PARAGRAPH_TAGS: ReadonlySet<string> = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const DROP_TAGS: ReadonlySet<string> = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'head',
  'title',
  'meta',
  'link',
  'base',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'select',
  'option',
  'textarea',
  'svg',
  'math',
  'canvas',
  'audio',
  'video',
  'source',
  'track',
  'param',
  'frame',
  'frameset',
  'map',
  'area',
]);

const HEADING = /^h([1-6])$/;

function hasClass(el: ParseElement, want: string): boolean {
  return (el.attrs['class'] ?? '').split(/\s+/).includes(want);
}

function transparent(item: ParseNode): boolean {
  if (item.kind !== 'element') return false;
  if (item.tag === 'tbody' || item.tag === 'thead' || item.tag === 'tfoot') return true;
  return item.tag === 'div' && !('data-nabi-p' in item.attrs) && hasClass(item, 'nabi-scroll');
}

function expand(nodes: readonly ParseNode[]): ParseNode[] {
  const out: ParseNode[] = [];
  for (const item of nodes) {
    if (item.kind === 'element' && transparent(item)) out.push(...expand(item.children));
    else out.push(item);
  }
  return out;
}

function node(w: string, a: Record<string, AttrValue | undefined>, ch: readonly NabiNode[]): ElementNode {
  const attrs: Record<string, AttrValue> = {};
  for (const [key, value] of Object.entries(a)) {
    if (value !== undefined) attrs[key] = value;
  }
  return Object.keys(attrs).length > 0 ? { w, a: attrs as Attrs, ch } : { w, ch };
}

function dropFiller(nodes: readonly NabiNode[]): NabiNode[] {
  return [...nodes];
}

function importNodes(nodes: readonly ParseNode[], block: boolean, cx: Cx): NabiNode[] {
  const out: NabiNode[] = [];
  for (const item of expand(nodes)) {
    if (item.kind === 'text') {
      if (block && /^[\t\n\f\r ]*$/.test(item.text)) continue;
      if (item.text !== '') out.push(item.text);
      continue;
    }
    out.push(...importElement(item, block, cx));
  }
  return out;
}

function inline(el: ParseElement, cx: Cx): NabiNode[] {
  return importNodes(el.children, false, cx);
}

const MOVED_MARKS: readonly (readonly [string, string, string])[] = [
  ['data-nabi-typeface', 'tf', 'v'],
  ['data-nabi-size', 'fs', 'v'],
];

function dressMoved(el: ParseElement, inner: NabiNode[]): NabiNode[] {
  let out = inner;
  for (const [attr, w, key] of MOVED_MARKS) {
    const value = name(el.attrs[attr]);
    if (value === undefined || out.length === 0) continue;
    out = [node(w, { [key]: value }, out)];
  }
  return out;
}

function paragraphOf(el: ParseElement, cx: Cx): ElementNode {
  const a: Record<string, AttrValue> = {};
  const level = HEADING.exec(el.tag);
  if (level) a['h'] = Number(level[1]);
  const align = el.attrs['data-nabi-align'];
  if (align === 'l' || align === 'c' || align === 'r') a['a'] = align;
  if (el.tag === 'p' && 'data-nabi-small' in el.attrs) a['small'] = 1;
  if ('data-nabi-dropcap' in el.attrs) a['dc'] = 1;
  return node(P, a, dressMoved(el, dropFiller(inline(el, cx))));
}

function checked(el: ParseElement): boolean {
  if (el.attrs['data-nabi-checked'] === 'true') return true;
  const first = expand(el.children).find((k) => k.kind === 'element');
  if (first === undefined || first.kind !== 'element') return false;
  return first.tag === 'input' && first.attrs['type'] === 'checkbox' && 'checked' in first.attrs;
}

function plainText(nodes: readonly ParseNode[]): string {
  let out = '';
  for (const item of nodes) {
    if (item.kind === 'text') out += item.text;
    else if (item.tag === 'br') out += '\n';
    else if (!DROP_TAGS.has(item.tag)) out += plainText(item.children);
  }
  return out;
}

function plainLines(source: string): NabiNode[] {
  const out: NabiNode[] = [];
  const lines = source.split('\n');
  lines.forEach((line, i) => {
    if (i > 0) out.push({ w: BR, ch: [] });
    if (line !== '') out.push(line);
  });
  return dropFiller(out);
}

function languageOf(el: ParseElement): string | undefined {
  const own = language(el.attrs['data-nabi-lang']);
  if (own !== undefined) return own;
  for (const child of expand(el.children)) {
    if (child.kind !== 'element' || child.tag !== 'code') continue;
    const found = /(?:^|\s)language-([\w+#.-]+)/.exec(child.attrs['class'] ?? '');
    if (found) return language(found[1]);
  }
  return undefined;
}

function importElement(el: ParseElement, block: boolean, cx: Cx): NabiNode[] {
  if (DROP_TAGS.has(el.tag)) return [];
  if (el.tag === 'iframe') {
    if ('srcdoc' in el.attrs) return [];
    const id = youtubeId(el.attrs['src']);
    if (id === null) return [];
    return [node('youtube', { v: id, w: width(el.attrs['data-nabi-width']) }, [])];
  }
  const claimed = cx.claim?.(el, (asBlock) => importNodes(el.children, asBlock, cx));
  if (claimed) {
    const copied = $snapshotNodes(claimed);
    if (!copied) throw new TypeError('invalid custom HTML claim result');
    return copied;
  }

  switch (el.tag) {
    case 'br':
      return 'data-nabi-filler' in el.attrs ? [] : [{ w: BR, ch: [] }];
    case 'hr':
      return [{ w: 'hr', ch: [] }];
    case 'img': {
      const src = safeUrl(el.attrs['src'], cx.allowLocal);
      if (src === null) return [];
      return [node('img', { src, w: width(el.attrs['data-nabi-width']) }, [])];
    }
    case 'b':
    case 'strong':
      return [node('b', {}, inline(el, cx))];
    case 'i':
    case 'em':
      return [node('i', {}, inline(el, cx))];
    case 'u':
      return [node('u', {}, inline(el, cx))];
    case 's':
    case 'strike':
    case 'del':
      return [node('s', {}, inline(el, cx))];
    case 'sub':
      return [node('sub', {}, inline(el, cx))];
    case 'sup':
      return [node('sup', {}, inline(el, cx))];

    case 'mark':
      return [node('hl', { c: name(el.attrs['data-color']) }, inline(el, cx))];
    case 'span': {
      const color = name(el.attrs['data-color']);
      if (color !== undefined) return [node('tc', { c: color }, inline(el, cx))];
      const size = name(el.attrs['data-nabi-size']);
      if (size !== undefined) return [node('fs', { v: size }, inline(el, cx))];
      const face = name(el.attrs['data-nabi-typeface']);
      if (face !== undefined) return [node('tf', { v: face }, inline(el, cx))];
      return importNodes(el.children, block, cx);
    }

    case 'a': {
      const href = safeUrl(el.attrs['href']);
      if (href === null) return importNodes(el.children, false, cx);
      return [node('a', { href, file: text(el.attrs['data-nabi-file']) }, inline(el, cx))];
    }

    case 'table':
      return [node('table', {}, importNodes(el.children, true, cx))];
    case 'tr':
      return [node('tr', {}, importNodes(el.children, true, cx))];
    case 'td':
    case 'th':
      return [
        node(
          'td',
          { colspan: span(el.attrs['colspan']), rowspan: span(el.attrs['rowspan']) },
          importNodes(el.children, true, cx),
        ),
      ];

    case 'ul': {
      const task = el.attrs['data-nabi-list'] === 'task';
      const w = task ? 'tl' : 'ul';
      return [node(w, {}, importNodes(el.children, true, { ...cx, item: task ? 'tli' : 'li' }))];
    }
    case 'ol':
      return [node('ol', {}, importNodes(el.children, true, { ...cx, item: 'oli' }))];
    case 'li':
      return [
        node(
          cx.item,
          cx.item === 'tli' && checked(el) ? { ck: 1 } : {},
          importNodes(el.children, true, { ...cx, item: 'li' }),
        ),
      ];

    case 'blockquote':
      return [node('quote', {}, importNodes(el.children, true, cx))];
    case 'details':
      return [node('details', 'open' in el.attrs ? { o: 1 } : {}, importNodes(el.children, true, cx))];
    case 'summary':
      return [node('summary', {}, dropFiller(inline(el, cx)))];
    case 'pre': {
      const lang = languageOf(el);
      return [node('code', lang !== undefined ? { lang } : {}, plainLines(plainText(el.children)))];
    }

    default:
      break;
  }

  if (PARAGRAPH_TAGS.has(el.tag)) {
    if (!block) return importNodes(el.children, false, cx);
    if (expand(el.children).some((k) => k.kind === 'element' && PARAGRAPH_TAGS.has(k.tag))) {
      return importNodes(el.children, true, cx);
    }
    return [paragraphOf(el, cx)];
  }

  return importNodes(el.children, block, cx);
}

export function $importDoc(nodes: unknown, options: ImportOptions): NabiDoc | null {
  return $guarded('importDoc', null, () => {
    const copied = $snapshotParseNodes(nodes);
    if (!copied) return null;
    const cx: Cx = {
      allowLocal: options.allowLocalUrls === true,
      claim: options.claim,
      item: 'li',
    };
    return cocoon(importNodes(copied, true, cx), options.env);
  });
}

export function importDoc(nodes: readonly ParseNode[], options: ImportOptions): NabiDoc {
  return $importDoc(nodes, options) ?? cocoon([], options.env);
}
