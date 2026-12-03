import { isInlineTerminal, isWrapper, type SchemaEnv } from '../schema/env.js';
import { BR, P } from '../schema/reserved.js';
import { isElement, type ElementNode, type NabiDoc, type NabiNode } from '../schema/types.js';
import { DEFAULT_BUILDERS, FILLER_ATTR, TERMINAL_ATTR } from './builders.js';
import type { HtmlAppendices, HtmlAttrs, HtmlBuilders, HtmlContext, HtmlOptions } from './contract.js';
import { safeUrl } from './url.js';

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeTextRun(text: string, preserveStart = false, preserveEnd = false): string {
  const escaped = escapeText(text);
  return escaped.replace(/ +/g, (spaces, offset: number) => {
    const atStart = preserveStart && offset === 0;
    const atEnd = preserveEnd && offset + spaces.length === escaped.length;
    if (spaces.length === 1) return atStart || atEnd ? '&nbsp;' : spaces;
    return Array.from(spaces, (_space, at) =>
      at % 2 === 0 || (atEnd && at === spaces.length - 1) ? '&nbsp;' : ' ',
    ).join('');
  });
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const VOID_TAGS: ReadonlySet<string> = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);

const TAG_NAME = /^[a-z][a-z0-9]*$/;
const ATTR_NAME = /^[a-z][a-z0-9-]*$/;

function attrsOf(attrs: HtmlAttrs): string {
  let out = '';
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || !ATTR_NAME.test(name)) continue;
    out += value === '' ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
  }
  return out;
}

function tagOf(tag: string, inner: string, attrs: HtmlAttrs): string {
  if (!TAG_NAME.test(tag)) return inner;
  const open = `<${tag}${attrsOf(attrs)}`;
  return VOID_TAGS.has(tag) ? `${open}/>` : `${open}>${inner}</${tag}>`;
}

const REAL_BR = '<br/>';
const FILLER_BR = `<br ${FILLER_ATTR}/>`;

function trailingLine(nodes: readonly NabiNode[], env: SchemaEnv): boolean {
  const last = nodes[nodes.length - 1];
  if (last === undefined || !isElement(last)) return false;
  if (last.w === BR || isInlineTerminal(last.w, env)) return true;
  if (isBlockGrade(last.w, env)) return false;
  return trailingLine(last.ch, env);
}

function bodyOf(inner: string, job: Job, nodes: readonly NabiNode[]): string {
  if (inner === '') return job.keys ? FILLER_BR : '';
  if (job.keys && trailingLine(nodes, job.env)) return inner + FILLER_BR;
  return inner;
}

interface Job {
  readonly env: SchemaEnv;
  readonly builders: HtmlBuilders;
  readonly keys: boolean;
  readonly positions?: boolean;
  readonly allowLocal: boolean;
  readonly ordinals?: ReadonlyMap<ElementNode, number>;
}

interface DropCapState {
  pending: boolean;
}

const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const SPACE = /^\s+$/u;
const PUNCTUATION = /^\p{P}+$/u;

function renderDropCapText(text: string, preserveStart: boolean, preserveEnd: boolean, state: DropCapState): string {
  let start = -1;
  let end = -1;
  for (const part of GRAPHEMES.segment(text)) {
    if (start < 0 && SPACE.test(part.segment)) continue;
    if (start < 0) start = part.index;
    end = part.index + part.segment.length;
    if (!PUNCTUATION.test(part.segment)) break;
  }
  if (start < 0 || end < 0) return escapeTextRun(text, preserveStart, preserveEnd);

  state.pending = false;
  const before = escapeTextRun(text.slice(0, start), preserveStart);
  const letter = tagOf('span', escapeText(text.slice(start, end)), { 'data-nabi-dropcap-letter': '' });
  const after = escapeTextRun(text.slice(end), false, preserveEnd);
  return before + letter + after;
}

const ALIGNS: ReadonlySet<string> = new Set(['l', 'c', 'r']);

function jobOf(options: HtmlOptions, keys: boolean): Job {
  return {
    env: options.env,
    builders: options.builders ?? DEFAULT_BUILDERS,
    keys,
    allowLocal: options.allowLocalUrls === true,
    ...(options.ordinals ? { ordinals: options.ordinals } : {}),
  };
}

function isBlockGrade(w: string, env: SchemaEnv): boolean {
  return w === P || env.lumps.has(w) || env.blockHolders.has(w) || env.inlineHolders.has(w);
}

function contextFor(
  job: Job,
  node: ElementNode,
  block: boolean,
  preserveStart: boolean,
  preserveEnd: boolean,
): HtmlContext {
  const key: HtmlAttrs =
    (job.keys || job.positions) && block && typeof node._id === 'string'
      ? { 'data-key': node._id }
      : job.keys && isInlineTerminal(node.w, job.env)
        ? { [TERMINAL_ATTR]: '', contenteditable: 'false', draggable: 'false' }
        : job.positions && isInlineTerminal(node.w, job.env)
          ? { [TERMINAL_ATTR]: '' }
          : {};
  return {
    element: (tag, inner, attrs) => tagOf(tag, inner, { ...key, ...attrs }),
    wrap: (tag, inner, attrs) => tagOf(tag, inner, attrs ?? {}),
    escape: (text) => escapeTextRun(text, preserveStart, preserveEnd),
    url: (raw) => safeUrl(raw),
    src: (raw) => safeUrl(raw, job.allowLocal),
    filled: (inner) => bodyOf(inner, job, node.ch),
    keys: job.keys,
    ...(job.ordinals?.has(node) ? { ordinal: job.ordinals.get(node) as number } : {}),
  };
}

export function inlineTerminalsOf(
  doc: readonly NabiNode[],
  env: SchemaEnv,
): ReadonlyMap<string, readonly ElementNode[]> {
  const out = new Map<string, ElementNode[]>();
  if (!env.inlineTerminals || env.inlineTerminals.size === 0) return out;
  const walk = (nodes: readonly NabiNode[]): void => {
    for (const node of nodes) {
      if (!isElement(node)) continue;
      if (isInlineTerminal(node.w, env)) {
        const list = out.get(node.w) ?? [];
        list.push(node);
        out.set(node.w, list);
        continue;
      }
      walk(node.ch);
    }
  };
  walk(doc);
  return out;
}

export function ordinalsOf(
  found: ReadonlyMap<string, readonly ElementNode[]>,
): ReadonlyMap<ElementNode, number> | undefined {
  if (found.size === 0) return undefined;
  const out = new Map<ElementNode, number>();
  for (const nodes of found.values()) nodes.forEach((node, i) => out.set(node, i + 1));
  return out;
}

function appendixOf(
  found: ReadonlyMap<string, readonly ElementNode[]>,
  appendices: HtmlAppendices | undefined,
  job: Job,
): string {
  if (!appendices) return '';
  let out = '';
  for (const [w, nodes] of found) {
    const appendix = Object.prototype.hasOwnProperty.call(appendices, w) ? appendices[w] : undefined;
    if (!appendix || nodes.length === 0) continue;
    out += appendix(nodes, contextFor({ ...job, keys: false }, { w, ch: nodes }, false, false, false));
  }
  return out;
}

function renderNode(
  node: NabiNode,
  job: Job,
  preserveStart = false,
  preserveEnd = false,
  dropCap?: DropCapState,
): string {
  if (!isElement(node)) {
    return dropCap?.pending === true
      ? renderDropCapText(node, preserveStart, preserveEnd, dropCap)
      : escapeTextRun(node, preserveStart, preserveEnd);
  }
  if (node.w === P) return renderParagraph(node, job);
  if (node.w === BR) {
    if (dropCap) dropCap.pending = false;
    return REAL_BR;
  }

  const block = isBlockGrade(node.w, job.env);
  const childStart = block || preserveStart;
  const childEnd = block || preserveEnd;
  const children = (): string => renderChildren(node.ch, job, childStart, childEnd, dropCap);
  const builder = Object.prototype.hasOwnProperty.call(job.builders, node.w) ? job.builders[node.w] : undefined;
  if (!builder) return children();
  return builder(node, children, contextFor(job, node, block, childStart, childEnd));
}

function renderChildren(
  nodes: readonly NabiNode[],
  job: Job,
  preserveStart = false,
  preserveEnd = false,
  dropCap?: DropCapState,
): string {
  let out = '';
  for (let i = 0; i < nodes.length; i += 1) {
    out += renderNode(
      nodes[i] as NabiNode,
      job,
      preserveStart && i === 0,
      preserveEnd && i === nodes.length - 1,
      dropCap,
    );
  }
  return out;
}

function renderParagraph(p: ElementNode, job: Job): string {
  const wrapper = isWrapper(p, job.env);
  const attrs: Record<string, string | undefined> = {};
  if ((job.keys || job.positions) && typeof p._id === 'string') attrs['data-key'] = p._id;

  let tag = 'p';
  if (wrapper) {
    tag = 'div';
    attrs['data-nabi-p'] = '';
    const object = p.ch[0];
    if (job.keys && isElement(object) && object.w === 'youtube') attrs['draggable'] = 'true';
  } else {
    const h = p.a?.['h'];
    if (typeof h === 'number' && Number.isInteger(h) && h >= 1 && h <= 6) {
      tag = `h${h}`;
      if (h === 1 && !headingTextOf(p.ch, job.env).trim()) attrs['data-nabi-heading-empty'] = '';
    }
  }

  const align = p.a?.['a'];
  if (typeof align === 'string' && ALIGNS.has(align)) attrs['data-nabi-align'] = align;
  if (!wrapper && p.a?.['dc'] === 1) attrs['data-nabi-dropcap'] = '1';

  if (tag === 'p' && p.a?.['small'] === 1) attrs['data-nabi-small'] = '';
  const dropCap = job.keys && attrs['data-nabi-dropcap'] === '1' ? { pending: true } : undefined;
  const inner = renderChildren(p.ch, job, true, true, dropCap);
  return tagOf(tag, bodyOf(inner, job, p.ch), attrs);
}

function headingTextOf(nodes: readonly NabiNode[], env: SchemaEnv): string {
  return nodes
    .map((node) => {
      if (typeof node === 'string') return node;
      if (node.w === BR) return ' ';
      return isInlineTerminal(node.w, env) ? '' : headingTextOf(node.ch, env);
    })
    .join('');
}

export function renderHtml(doc: NabiDoc, options: HtmlOptions): string {
  return renderPublishedHtml(doc, options, false);
}

export function renderPreviewHtml(doc: NabiDoc, options: HtmlOptions): string {
  return renderPublishedHtml(doc, options, true);
}

function renderPublishedHtml(doc: NabiDoc, options: HtmlOptions, positions: boolean): string {
  const found = inlineTerminalsOf(doc, options.env);
  const ordinals = ordinalsOf(found);
  const job: Job = { ...jobOf(options, false), positions, ...(ordinals ? { ordinals } : {}) };
  return renderChildren(doc, job) + appendixOf(found, options.appendices, job);
}

export function renderAppendixHtml(doc: NabiDoc, options: HtmlOptions): string {
  const found = inlineTerminalsOf(doc, options.env);
  const ordinals = ordinalsOf(found);
  const job: Job = { ...jobOf(options, false), ...(ordinals ? { ordinals } : {}) };
  return appendixOf(found, options.appendices, job);
}

export function renderEditorHtml(doc: NabiDoc, options: HtmlOptions): string {
  return renderChildren(doc, jobOf(options, true));
}

export function renderParagraphHtml(p: ElementNode, options: HtmlOptions, editor = false): string {
  return renderNode(p, jobOf(options, editor));
}
