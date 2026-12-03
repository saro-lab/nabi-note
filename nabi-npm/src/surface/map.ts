import { isElement, isWrapper, type NabiDoc, type NabiNode, type SchemaEnv } from '../schema/index.js';
import { holderLength, holders, isHolder, nodeAt, type Position } from '../doc/index.js';

export const ZERO_WIDTH = '​';

export type CaretSlot = (node: Text) => boolean;

export interface DomPoint {
  readonly node: Node;
  readonly offset: number;
}

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

function projectedText(node: Text, caretSlot?: CaretSlot): string {
  const raw = node.data;
  const owned = caretSlot?.(node) === true && raw.startsWith(ZERO_WIDTH) ? raw.slice(1) : raw;
  return owned.replace(/\r\n?/g, '\n');
}

function logicalLength(node: Text, caretSlot?: CaretSlot): number {
  return projectedText(node, caretSlot).length;
}

function escapeId(id: string): string {
  return id.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function holderElOf(root: Element, id: string): HTMLElement | null {
  const el = root.querySelector(`[data-key="${escapeId(id)}"]`);
  return el as HTMLElement | null;
}

export function pathOfId(doc: NabiDoc, _env: SchemaEnv, id: string): readonly number[] | null {
  let found: readonly number[] | null = null;
  const walk = (nodes: readonly NabiNode[], base: readonly number[]): void => {
    for (let i = 0; i < nodes.length && !found; i += 1) {
      const node = nodes[i];
      if (!isElement(node)) continue;
      const path = [...base, i];
      if (node._id === id) {
        found = path;
        return;
      }
      walk(node.ch, path);
    }
  };
  walk(doc, []);
  return found;
}

const isFiller = (node: Node): boolean =>
  node.nodeType === ELEMENT_NODE && (node as Element).hasAttribute('data-nabi-filler');

const isBr = (node: Node): boolean =>
  node.nodeType === ELEMENT_NODE && (node as Element).tagName === 'BR' && !isFiller(node);

const isSealed = (node: Node): boolean =>
  node.nodeType === ELEMENT_NODE && (node as Element).getAttribute('contenteditable') === 'false';

const isTerminal = (node: Node): boolean =>
  node.nodeType === ELEMENT_NODE && (node as Element).hasAttribute('data-nabi-terminal');

export function toDomPoint(
  root: Element,
  doc: NabiDoc,
  env: SchemaEnv,
  pos: Position,
  caretSlot?: CaretSlot,
): DomPoint | null {
  const holder = nodeAt(doc, pos.path);
  if (!holder || typeof holder._id !== 'string') return null;
  const el = holderElOf(root, holder._id);
  if (!el) return null;

  if (isWrapper(holder, env)) {
    return { node: el, offset: pos.offset <= 0 ? 0 : el.childNodes.length };
  }

  let remain = pos.offset;
  let last: DomPoint = { node: el, offset: 0 };
  const walk = (node: Node): DomPoint | null => {
    if (node.nodeType === TEXT_NODE) {
      const text = (node as Text).data;
      let i = caretSlot?.(node as Text) === true && text.startsWith(ZERO_WIDTH) ? 1 : 0;
      if (i > 0) last = { node, offset: i };
      while (i < text.length) {
        if (remain === 0) return { node, offset: i };
        remain -= 1;
        i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1;
        last = { node, offset: i };
      }
      return null;
    }
    if (node !== el && isBr(node)) {
      const parent = node.parentNode;
      if (!parent) return null;
      const index = Array.prototype.indexOf.call(parent.childNodes, node);
      if (remain === 0) return { node: parent, offset: index };
      remain -= 1;
      last = { node: parent, offset: index + 1 };
      return null;
    }
    if (node !== el && (isSealed(node) || isTerminal(node))) {
      const parent = node.parentNode;
      if (!parent) return null;
      const index = Array.prototype.indexOf.call(parent.childNodes, node);
      const size = countAll(node, caretSlot);
      if (size === 0) return null;
      if (remain < size) return { node: parent, offset: index };
      remain -= size;
      last = { node: parent, offset: index + 1 };
      return null;
    }
    if (node !== el && node.nodeType === ELEMENT_NODE && (node as Element).hasAttribute('data-key')) return null;
    for (const child of Array.from(node.childNodes)) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  const found = walk(el);
  if (found) return found;
  return remain === 0 ? last : null;
}

function countAll(node: Node, caretSlot?: CaretSlot): number {
  if (node.nodeType === TEXT_NODE) return logicalLength(node as Text, caretSlot);
  if (isBr(node) || isTerminal(node)) return 1;
  let total = 0;
  for (const child of Array.from(node.childNodes)) total += countAll(child, caretSlot);
  return total;
}

export interface MappedPoint {
  readonly pos: Position;
  readonly corrected: boolean;
}

export function fromDomPoint(
  root: Element,
  doc: NabiDoc,
  env: SchemaEnv,
  node: Node,
  offset: number,
  caretSlot?: CaretSlot,
): MappedPoint | null {
  if (!root.contains(node)) return null;

  let el: Element | null = node.nodeType === ELEMENT_NODE ? (node as Element) : node.parentElement;
  while (el && el !== root && !el.hasAttribute('data-key')) el = el.parentElement;

  if (!el || el === root) {
    const children = node === root ? Array.from(root.children) : [];
    const at = Math.min(offset, children.length);
    for (let i = at; i < children.length; i += 1) {
      const id = children[i]?.getAttribute('data-key');
      const path = id ? pathOfId(doc, env, id) : null;
      if (path) return { pos: { path, offset: 0 }, corrected: true };
    }
    for (let i = at - 1; i >= 0; i -= 1) {
      const id = children[i]?.getAttribute('data-key');
      const path = id ? pathOfId(doc, env, id) : null;
      if (path) {
        const holder = nodeAt(doc, path);
        const len = holder ? holderLength(holder, env) : 0;
        return { pos: { path, offset: len }, corrected: true };
      }
    }
    return null;
  }

  let path: readonly number[] | null = null;
  let corrected = false;
  while (el && el !== root) {
    const at = pathOfId(doc, env, el.getAttribute('data-key') ?? '');
    const node2 = at ? nodeAt(doc, at) : null;
    if (node2 && isHolder(node2, env)) {
      path = at;
      break;
    }
    if (node2 && at) {
      const inside = holders([node2] as unknown as NabiDoc, env);
      const pick = offset <= 0 ? inside[0] : inside[inside.length - 1];
      if (pick) {
        const into = [...at, ...pick.path.slice(1)];
        const into_offset = offset <= 0 ? 0 : holderLength(pick.node, env);
        return { pos: { path: into, offset: into_offset }, corrected: true };
      }
    }
    el = el.parentElement;
    while (el && el !== root && !el.hasAttribute('data-key')) el = el.parentElement;
    corrected = true;
  }
  if (!path || !el || el === root) return null;
  const holder = nodeAt(doc, path);
  if (!holder) return null;

  if (isWrapper(holder, env)) {
    const at = node === el ? (offset <= 0 ? 0 : 1) : 1;
    return { pos: { path, offset: at }, corrected: corrected || node !== el };
  }

  let acc = 0;
  let found = -1;
  const walk = (cur: Node): boolean => {
    if (cur === node) {
      if (cur.nodeType === TEXT_NODE) {
        const text = cur as Text;
        let prefix = text.data.slice(0, offset);
        if (caretSlot?.(text) === true && prefix.startsWith(ZERO_WIDTH)) prefix = prefix.slice(1);
        found = acc + prefix.replace(/\r\n?/g, '\n').length;
        return true;
      }
      const kids = Array.from(cur.childNodes);
      for (let i = 0; i < Math.min(offset, kids.length); i += 1) acc += countAll(kids[i] as Node, caretSlot);
      found = acc;
      return true;
    }
    if (cur.nodeType === TEXT_NODE) {
      acc += logicalLength(cur as Text, caretSlot);
      return false;
    }
    if (isBr(cur) || isTerminal(cur)) {
      acc += 1;
      return false;
    }
    for (const child of Array.from(cur.childNodes)) {
      if (walk(child)) return true;
    }
    return false;
  };
  if (!walk(el)) return null;
  const len = holderLength(holder, env);
  const clamped = Math.max(0, Math.min(found, len));
  return { pos: { path, offset: clamped }, corrected: corrected || clamped !== found };
}

export function domTextOf(el: Element, caretSlot?: CaretSlot): string {
  let out = '';
  let hasFiller = false;
  let terminals = 0;
  const walk = (node: Node): void => {
    if (node.nodeType === TEXT_NODE) {
      out += projectedText(node as Text, caretSlot);
      return;
    }
    if (isFiller(node)) {
      hasFiller = true;
      return;
    }
    if (isBr(node)) {
      out += '\n';
      return;
    }
    if (isTerminal(node)) {
      out += '\n';
      terminals += 1;
      return;
    }
    for (const child of Array.from(node.childNodes)) walk(child);
  };
  walk(el);
  return out === '\n' && !hasFiller && terminals === 0 ? '' : out;
}
