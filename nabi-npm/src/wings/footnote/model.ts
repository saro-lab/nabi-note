import { isElement, isWrapper, runsOf, type ElementNode, type NabiDoc, type NabiNode } from '../../schema/index.js';
import { holders, nodeAt, terminalOf, type EditEnv, type Position } from '../../doc/index.js';
import { ordered, type Selection } from '../../caret/index.js';
import type { HtmlAppendix } from '../../html/index.js';
import type { MdAppendix } from '../../io/index.js';
import { textLinkParts } from '../../url.js';

export const FN = 'fn';

const CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const LINE_BREAK = /\s*(?:\r\n?|[\n\u2028\u2029])\s*/g;

export function footnoteText(value: unknown): string | null {
  const raw = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : null;
  if (raw === null) return null;
  const text = raw.replace(LINE_BREAK, ' ').replace(/\t/g, ' ').replace(CONTROLS, '').trim();
  return text === '' ? null : text;
}

export function textOf(node: ElementNode): string {
  const value = node.a?.['t'];
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

export function takesFootnote(holder: ElementNode, env: EditEnv): boolean {
  if (holder.w === 'p') return !isWrapper(holder, env);
  return env.inlineHolders.has(holder.w) && holder.w !== 'code';
}

export function footnoteOffsets(holder: ElementNode, env: EditEnv): number[] {
  const out: number[] = [];
  let at = 0;
  for (const run of runsOf(holder, terminalOf(env))) {
    if (run.kind === 'node' && run.node.w === FN) out.push(at);
    at += run.kind === 'text' ? run.text.length : 1;
  }
  return out;
}

export interface FootnoteHit {
  readonly path: readonly number[];
  readonly offset: number;
  readonly holder: ElementNode;
  readonly node: ElementNode;
}

export function footnoteAt(doc: NabiDoc, sel: Selection, env: EditEnv): FootnoteHit | null {
  const [start, end] = ordered(sel);
  if (end.offset - start.offset !== 1 || start.path.length !== end.path.length) return null;
  if (start.path.some((value, i) => value !== end.path[i])) return null;
  const holder = nodeAt(doc, start.path);
  if (!holder || isWrapper(holder, env)) return null;
  let at = 0;
  for (const run of runsOf(holder, terminalOf(env))) {
    if (at === start.offset) {
      return run.kind === 'node' && run.node.w === FN ? { path: start.path, offset: at, holder, node: run.node } : null;
    }
    if (at > start.offset) return null;
    at += run.kind === 'text' ? run.text.length : 1;
  }
  return null;
}

export function footnoteSpots(doc: NabiDoc, env: EditEnv): Position[] {
  const out: Position[] = [];
  for (const { path, node } of holders(doc, env)) {
    if (isWrapper(node, env)) continue;
    for (const offset of footnoteOffsets(node, env)) out.push({ path, offset });
  }
  return out;
}

export function withNode(holder: ElementNode, target: ElementNode, next: ElementNode): ElementNode {
  const swap = (nodes: readonly NabiNode[]): readonly NabiNode[] => {
    let changed = false;
    const out = nodes.map((node) => {
      if (node === target) {
        changed = true;
        return next;
      }
      if (!isElement(node) || node.ch.length === 0) return node;
      const ch = swap(node.ch);
      if (ch === node.ch) return node;
      changed = true;
      return { ...node, ch };
    });
    return changed ? out : nodes;
  };
  const ch = swap(holder.ch);
  return ch === holder.ch ? holder : { ...holder, ch };
}

export const footnoteList: HtmlAppendix = (nodes, ctx) => {
  const items = nodes
    .map((node, i) => {
      const n = String(i + 1);
      const num = ctx.wrap('span', ctx.escape(`[${n}]`), { 'data-nabi-fn-num': '' });
      const text = textLinkParts(textOf(node))
        .map((part) => (part.href ? ctx.wrap('a', ctx.escape(part.text), { href: part.href }) : ctx.escape(part.text)))
        .join('');
      return ctx.wrap('li', `${num} ${text}`, { 'data-nabi-fn-n': n });
    })
    .join('');
  return ctx.wrap('section', ctx.wrap('ol', items), { 'data-nabi-footnotes': '' });
};

export const footnoteMdList: MdAppendix = (nodes, escape) =>
  nodes.map((node, i) => `[^${i + 1}]: ${escape(textOf(node))}`).join('\n');
