import { P, isElement, runsOf, type Attrs, type ElementNode, type NabiDoc } from '../schema/index.js';
import {
  holderLength,
  holders,
  nodeAt,
  paragraphBeside,
  positionExists,
  sameMark,
  terminalOf,
  type EditEnv,
  type EditResult,
  type Position,
} from '../doc/index.js';
import { caretAt, isCollapsed, ordered, type Selection } from '../caret/index.js';
import type { CommandOutcome } from '../editor/index.js';
import type { KeyIntent, OwnerAt } from './contract.js';

export { unwrapItem } from '../doc/index.js';

export function markSpanAt(
  doc: NabiDoc,
  at: Position,
  w: string,
  env: EditEnv,
): { readonly selection: Selection; readonly mark: ElementNode } | null {
  const holder = nodeAt(doc, at.path);
  if (!holder) return null;
  const runs = runsOf(holder, terminalOf(env));
  const starts: number[] = [];
  let total = 0;
  for (const run of runs) {
    starts.push(total);
    total += run.kind === 'text' ? run.text.length : 1;
  }
  const markIn = (index: number): ElementNode | undefined => runs[index]?.marks.find((m) => m.w === w);
  for (let i = 0; i < runs.length; i += 1) {
    const offset = starts[i] as number;
    const length = (i + 1 < runs.length ? (starts[i + 1] as number) : total) - offset;
    const mark = markIn(i);
    if (mark && at.offset > offset && at.offset <= offset + length) {
      let from = offset;
      let to = offset + length;
      for (let j = i - 1; j >= 0; j -= 1) {
        const its = markIn(j);
        if (!its || !sameMark(its, mark)) break;
        from = starts[j] as number;
      }
      for (let j = i + 1; j < runs.length; j += 1) {
        const its = markIn(j);
        if (!its || !sameMark(its, mark)) break;
        to = j + 1 < runs.length ? (starts[j + 1] as number) : total;
      }
      return {
        selection: { anchor: { path: at.path, offset: from }, focus: { path: at.path, offset: to } },
        mark,
      };
    }
  }
  return null;
}

function firstCaretIn(doc: NabiDoc, env: EditEnv, topIndex?: number): Position {
  for (const holder of holders(doc, env)) {
    if (topIndex !== undefined && holder.path[0] !== topIndex) continue;
    return { path: holder.path, offset: 0 };
  }
  return { path: [0], offset: 0 };
}

export const LUMP_DEFAULT_WIDTH = '60';
export const LUMP_DEFAULT_ALIGN = 'c';

export function insertLump(doc: NabiDoc, caret: Position, lump: ElementNode, _env: EditEnv, wrap?: Attrs): EditResult {
  const top = caret.path[0] ?? doc.length - 1;
  const node = doc[top];
  const empty = node !== undefined && node.w === P && node.ch.length === 0;
  const dressed = (own: Attrs | undefined): Attrs | undefined => {
    const a = { ...(wrap ?? {}), ...(own ?? {}) };
    return Object.keys(a).length > 0 ? a : undefined;
  };

  if (empty && node) {
    const a = dressed(node.a);
    const wrapper: ElementNode = {
      w: P,
      ch: [lump],
      ...(a ? { a } : {}),
      ...(node._id !== undefined ? { _id: node._id } : {}),
    };
    const next = [...doc.slice(0, top), wrapper, ...doc.slice(top + 1)] as NabiDoc;
    return { doc: next, caret: { path: [top], offset: 1 } };
  }

  const at = top + 1;
  const a = dressed(undefined);
  const wrapper: ElementNode = { w: P, ch: [lump], ...(a ? { a } : {}) };
  const next = [...doc.slice(0, at), wrapper, ...doc.slice(at)] as NabiDoc;
  return { doc: next, caret: { path: [at], offset: 1 } };
}

export function removeLump(doc: NabiDoc, topIndex: number, env: EditEnv): EditResult {
  const rest = [...doc.slice(0, topIndex), ...doc.slice(topIndex + 1)] as NabiDoc;
  if (rest.length === 0) {
    const empty: ElementNode = { w: P, ch: [] };
    return { doc: [empty], caret: { path: [0], offset: 0 } };
  }
  let landing: Position | null = null;
  for (const holder of holders(rest, env)) {
    if ((holder.path[0] as number) < topIndex) {
      landing = { path: holder.path, offset: holderLength(holder.node, env) };
    } else if (!landing) {
      landing = { path: holder.path, offset: 0 };
      break;
    } else break;
  }
  return { doc: rest, caret: landing ?? { path: [0], offset: 0 } };
}

export function toggleWrap(doc: NabiDoc, sel: Selection, containerW: string, env: EditEnv): EditResult {
  const [start, end] = ordered(sel);
  const a = (start.path[0] ?? 0) as number;
  const b = (end.path[0] ?? a) as number;
  const covered = doc.slice(a, b + 1);

  const wrapped = covered.every((node) => {
    const lump = node.ch[0];
    return node.w === P && node.ch.length === 1 && isElement(lump) && lump.w === containerW;
  });

  if (wrapped && covered.length > 0) {
    const inner: ElementNode[] = [];
    for (const node of covered) {
      const lump = node.ch[0] as ElementNode;
      for (const child of lump.ch) if (isElement(child)) inner.push(child);
    }
    const blocks = inner.length > 0 ? inner : [{ w: P, ch: [] } as ElementNode];
    const next = [...doc.slice(0, a), ...blocks, ...doc.slice(b + 1)] as NabiDoc;
    return { doc: next, caret: firstCaretIn(next, env, a) };
  }

  const container: ElementNode = { w: containerW, ch: covered };
  const wrapper: ElementNode = { w: P, ch: [container] };
  const next = [...doc.slice(0, a), wrapper, ...doc.slice(b + 1)] as NabiDoc;
  const caret = firstCaretIn(next, env, a);
  return { doc: next, caret: positionExists(next, caret, env) ? caret : { path: [a], offset: 0 } };
}

export function topNodeAt(doc: NabiDoc, path: readonly number[]): ElementNode | null {
  return nodeAt(doc, [path[0] ?? 0]);
}

export function blockOwnerAt(
  doc: NabiDoc,
  path: readonly number[],
  w: string,
): { readonly path: readonly number[]; readonly node: ElementNode } | null {
  for (let depth = path.length; depth >= 1; depth -= 1) {
    const at = path.slice(0, depth);
    const node = nodeAt(doc, at);
    if (!node) continue;
    if (node.w === w) return { path: at, node };
    const child = node.w === P && node.ch.length === 1 ? node.ch[0] : undefined;
    if (isElement(child) && child.w === w) return { path: [...at, 0], node: child };
  }
  return null;
}

export function exitWrapper(
  doc: NabiDoc,
  ownerPath: readonly number[],
  dir: 'up' | 'down',
  env: EditEnv,
): CommandOutcome | null {
  const at = paragraphBeside(doc, { path: ownerPath.slice(0, -1), offset: dir === 'up' ? 0 : 1 }, env);
  return at && { doc: at.doc, selection: caretAt(at.caret) };
}

export function blocksBoundaryEscape(
  intent: KeyIntent,
  doc: NabiDoc,
  sel: Selection,
  env: EditEnv,
  owner: OwnerAt,
): CommandOutcome | null {
  if (intent.key !== 'arrow' || (intent.dir !== 'up' && intent.dir !== 'down') || !isCollapsed(sel)) return null;
  const { path, offset } = sel.focus;
  const up = intent.dir === 'up';
  let node = owner.node;
  for (const index of path.slice(owner.path.length)) {
    if (index !== (up ? 0 : node.ch.length - 1)) return null;
    const child = node.ch[index];
    if (!isElement(child)) return null;
    node = child;
  }
  if (!(intent.atVisualEdge ?? offset === (up ? 0 : holderLength(node, env)))) return null;
  return exitWrapper(doc, owner.path, intent.dir, env);
}
