import { FILLER_ATTR } from '../html/index.js';
import {
  comparePositions,
  fromRuns,
  holderLength,
  holderRuns,
  isHolder,
  nodeAt,
  sliceRuns,
  terminalOf,
  type EditEnv,
} from '../doc/index.js';
import { ordered, type Selection } from '../caret/index.js';
import { isElement, isWrapper, type ElementNode, type NabiDoc, type NabiNode } from '../schema/index.js';
import { tableClipboardOf } from '../wings/table/clipboard.js';

const samePath = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

const copyElement = (node: ElementNode, ch: readonly NabiNode[]): ElementNode => ({
  w: node.w,
  ...(node.a ? { a: node.a } : {}),
  ch,
});

export function clipboardBodyOf(doc: NabiDoc, selection: Selection, env: EditEnv): readonly ElementNode[] {
  const table = tableClipboardOf(doc, selection);
  if (table) return table.body;
  const [start, end] = ordered(selection);
  if (comparePositions(start, end) === 0) return [];
  if (samePath(start.path, end.path) && start.offset === 0 && end.offset === 1) {
    const selected = nodeAt(doc, start.path);
    if (selected && isWrapper(selected, env)) return [copyElement(selected, selected.ch)];
  }
  const terminal = terminalOf(env);

  const walk = (node: ElementNode, path: readonly number[]): ElementNode | null => {
    if (isHolder(node, env)) {
      const first = { path, offset: 0 };
      const last = { path, offset: holderLength(node, env) };
      if (comparePositions(end, first) <= 0 || comparePositions(start, last) >= 0) return null;
      if (!isWrapper(node, env)) {
        const from = samePath(start.path, path) ? start.offset : 0;
        const to = samePath(end.path, path) ? end.offset : last.offset;
        return copyElement(node, fromRuns(sliceRuns(holderRuns(node, terminal), from, to)));
      }
      if (comparePositions(start, first) <= 0 && comparePositions(end, last) >= 0) {
        return copyElement(node, node.ch);
      }
    }

    const ch: NabiNode[] = [];
    node.ch.forEach((child, index) => {
      if (!isElement(child)) return;
      const copied = walk(child, [...path, index]);
      if (copied) ch.push(copied);
    });
    return ch.length === 0 ? null : copyElement(node, ch);
  };

  const body: ElementNode[] = [];
  doc.forEach((node, index) => {
    const copied = walk(node, [index]);
    if (copied) body.push(copied);
  });
  return body;
}

const DISPLAY_ONLY = [
  'contenteditable',
  'draggable',
  'data-nabi-picked',
  'data-nabi-dropcap-letter',
  'data-nabi-terminal',
  'data-nabi-n',
];
const DISPLAY_ATTR = new RegExp(`\\s+(?:${DISPLAY_ONLY.join('|')})(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]*))?`, 'gi');

const TAG = /<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
const FILLER = new RegExp(`\\s${FILLER_ATTR}\\b`, 'i');
const DROP_CAP_SPAN =
  /<span\b(?=[^>]*\bdata-nabi-dropcap-letter(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*))?)[^>]*>([^<]*)<\/span>/gi;

export function dressClipHtml(html: string): string {
  return html.replace(DROP_CAP_SPAN, '$1').replace(TAG, (all: string, slash: string, name: string, attrs: string) => {
    if (name.toLowerCase() === 'br' && FILLER.test(attrs)) return '';
    const kept = attrs.replace(DISPLAY_ATTR, '');
    return kept === attrs ? all : `<${slash}${name}${kept}>`;
  });
}

const FILE_OPEN = /^<a\s[^>]*>/i;
const FILE_ATTR = /\sdata-nabi-file="[^"]+"/i;

export function loneFileLink(html: string): boolean {
  const s = html.trim();
  const open = FILE_OPEN.exec(s)?.[0];
  if (open === undefined || !s.toLowerCase().endsWith('</a>')) return false;
  if ((s.match(/<a\b/gi) ?? []).length !== 1) return false;
  return FILE_ATTR.test(open);
}

export function fileClipHtml(inner: string): string {
  return `<p>${inner.trim()}</p><p></p>`;
}

export function wrapClipHtml(inner: string, opens: readonly string[]): string {
  let out = inner;
  for (const open of opens) {
    const name = /^<([a-z][a-z0-9-]*)/i.exec(open)?.[1];
    if (name === undefined) continue;
    out = `${open}${out}</${name}>`;
  }
  return out;
}

const START_TO_START = 0;
const END_TO_END = 2;
const SHOW_TEXT = 4;

function coversAll(range: Range, el: Element): boolean {
  const owner = el.ownerDocument;
  if (!owner) return false;
  const whole = owner.createRange();
  whole.selectNodeContents(el);
  let end = el.childNodes.length;
  while (end > 0) {
    const last = el.childNodes[end - 1];
    if (last !== undefined && last.nodeType === 1 && (last as Element).hasAttribute(FILLER_ATTR)) end -= 1;
    else break;
  }
  whole.setEnd(el, end);
  return range.compareBoundaryPoints(START_TO_START, whole) <= 0 && range.compareBoundaryPoints(END_TO_END, whole) >= 0;
}

export function clipContextOf(range: Range, root: Element): readonly Element[] {
  const out: Element[] = [];
  const start = range.commonAncestorContainer;
  let el: Element | null = start.nodeType === 1 ? (start as Element) : start.parentElement;
  while (el !== null && el !== root && root.contains(el)) {
    if (!el.hasAttribute('data-key')) out.push(el);
    else if (coversAll(range, el)) out.push(el);
    else break;
    el = el.parentElement;
  }
  return out;
}

function openTagOf(el: Element): string {
  const html = (el.cloneNode(false) as Element).outerHTML;
  const close = `</${el.tagName.toLowerCase()}>`;
  return html.toLowerCase().endsWith(close) ? html.slice(0, html.length - close.length) : html;
}

export function clipHtmlOf(range: Range, root: Element, owner: Document): string {
  const box = owner.createElement('div');
  box.appendChild(range.cloneContents());
  const texts = owner.createTreeWalker(box, SHOW_TEXT);
  const first = texts.nextNode();
  if (first) {
    let last = first;
    for (let next = texts.nextNode(); next; next = texts.nextNode()) last = next;
    first.nodeValue = (first.nodeValue ?? '').replace(/^ +/, (spaces) => '\u00a0'.repeat(spaces.length));
    last.nodeValue = (last.nodeValue ?? '').replace(/ +$/, (spaces) => '\u00a0'.repeat(spaces.length));
  }
  const inner = dressClipHtml(box.innerHTML);
  if (loneFileLink(inner)) return fileClipHtml(inner);
  const opens = clipContextOf(range, root).map(openTagOf);
  return dressClipHtml(wrapClipHtml(inner, opens));
}

export interface ClipTarget {
  setData(type: string, value: string): void;
}

export const NABI_CLIPBOARD_MIME = 'application/vnd.nabi.tree+json';

export function encodeClipboardBody(body: unknown): string {
  return JSON.stringify({ version: 1, body });
}

export function loadClipboard(target: ClipTarget, body: unknown, html: string, plain: string): boolean {
  let htmlWritten = false;
  let plainWritten = false;
  try {
    target.setData(NABI_CLIPBOARD_MIME, encodeClipboardBody(body));
  } catch {}
  try {
    target.setData('text/html', html);
    htmlWritten = true;
  } catch {}
  try {
    target.setData('text/plain', plain);
    plainWritten = true;
  } catch {}
  return htmlWritten || plainWritten;
}
