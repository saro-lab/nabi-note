import { P, isElement, isWrapper, type ElementNode, type NabiDoc, type NabiNode } from '../schema/index.js';
import {
  comparePositions,
  holderLength,
  holders,
  isHolder,
  isolationPath,
  nodeAt,
  positionExists,
  replaceAt,
  terminalOf,
  type EditEnv,
  type EditResult,
  type Position,
} from './position.js';
import { fromRuns, holderRuns, sliceRuns, withChildren } from './runs-edit.js';

export interface DocRange {
  readonly anchor: Position;
  readonly focus: Position;
}

function emptied(node: ElementNode, env: EditEnv): ElementNode {
  const holder = node.w === P || env.inlineHolders.has(node.w);
  if (holder) return withChildren(node, []);
  const ch = node.ch.filter(isElement).map((child) => emptied(child, env));
  return withChildren(node, ch);
}

function freeScope(container: ElementNode, env: EditEnv): boolean {
  if (env.singleParagraph?.has(container.w)) return false;
  return container.ch.every((child) => !isElement(child) || isHolder(child, env));
}

function trimmed(holder: ElementNode, from: number, to: number, env: EditEnv): ElementNode {
  const terminal = terminalOf(env);
  const runs = holderRuns(holder, terminal);
  return withChildren(holder, fromRuns([...sliceRuns(runs, 0, from), ...sliceRuns(runs, to, Number.MAX_SAFE_INTEGER)]));
}

function cut(
  nodes: readonly NabiNode[],
  container: ElementNode | null,
  sp: readonly number[] | null,
  so: number,
  ep: readonly number[] | null,
  eo: number,
  mode: 'delete' | 'empty',
  env: EditEnv,
): NabiNode[] {
  const local: 'delete' | 'empty' =
    mode === 'delete' && (container === null || freeScope(container, env)) ? 'delete' : 'empty';
  const si = sp === null ? Number.NEGATIVE_INFINITY : (sp[0] as number);
  const ei = ep === null ? Number.POSITIVE_INFINITY : (ep[0] as number);
  const out: NabiNode[] = [];

  nodes.forEach((node, i) => {
    if (!isElement(node)) {
      if (i < si || i > ei) out.push(node);
      return;
    }
    if (i < si || i > ei) {
      out.push(node);
      return;
    }
    if (i > si && i < ei) {
      if (local === 'empty') out.push(emptied(node, env));
      return;
    }

    const startHere = i === si && sp !== null;
    const endHere = i === ei && ep !== null;
    const sDeeper = startHere && (sp as readonly number[]).length > 1;
    const eDeeper = endHere && (ep as readonly number[]).length > 1;

    if (sDeeper || eDeeper) {
      const both = sDeeper && eDeeper;
      const ch = cut(
        node.ch,
        node,
        sDeeper ? (sp as readonly number[]).slice(1) : null,
        sDeeper ? so : 0,
        eDeeper ? (ep as readonly number[]).slice(1) : null,
        eDeeper ? eo : 0,
        both ? mode : 'empty',
        env,
      );
      out.push(withChildren(node, ch));
      return;
    }

    const wrapper = isWrapper(node, env);
    const from = startHere ? so : 0;
    const to = endHere ? eo : holderLength(node, env);

    if (wrapper) {
      const covered = from <= 0 && to >= 1;
      if (!covered) out.push(node);
      else if (local === 'empty') out.push(withChildren(node, []));
      return;
    }

    out.push(trimmed(node, from, to, env));
  });

  return out;
}

function mergeAt(nodes: NabiNode[], index: number, env: EditEnv): NabiNode[] {
  const head = nodes[index];
  const tail = nodes[index + 1];
  if (
    head === undefined ||
    tail === undefined ||
    !isElement(head) ||
    !isElement(tail) ||
    head.w !== P ||
    tail.w !== P ||
    isWrapper(head, env) ||
    isWrapper(tail, env)
  ) {
    return nodes;
  }
  const terminal = terminalOf(env);
  const merged = withChildren(head, fromRuns([...holderRuns(head, terminal), ...holderRuns(tail, terminal)]));
  return [...nodes.slice(0, index), merged, ...nodes.slice(index + 2)];
}

function nextHolderAfter(doc: NabiDoc, path: readonly number[], env: EditEnv): readonly number[] | null {
  const after = (a: readonly number[], b: readonly number[]): boolean => {
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
      const x = a[i] as number;
      const y = b[i] as number;
      if (x !== y) return x > y;
    }
    return a.length > b.length;
  };
  let found: readonly number[] | null = null;
  const walk = (nodes: readonly NabiNode[], at: readonly number[]): void => {
    for (const [i, node] of nodes.entries()) {
      if (found) return;
      if (!isElement(node)) continue;
      const here = [...at, i];
      if (isHolder(node, env) && !isWrapper(node, env)) {
        if (after(here, path)) {
          found = here;
          return;
        }
        continue;
      }
      walk(node.ch, here);
    }
  };
  walk(doc, []);
  return found;
}

function pruneAt(doc: NabiDoc, path: readonly number[]): NabiDoc {
  let out = doc;
  let cut: readonly number[] = path;
  for (;;) {
    const parentPath = cut.slice(0, -1);
    const at = cut[cut.length - 1] as number;
    const siblings = parentPath.length === 0 ? out : (nodeAt(out, parentPath)?.ch ?? []);
    const kept = [...siblings.slice(0, at), ...siblings.slice(at + 1)];
    if (parentPath.length === 0) return kept as NabiDoc;
    if (kept.length === 0) {
      cut = parentPath;
      continue;
    }
    const parent = nodeAt(out, parentPath);
    if (!parent) return out;
    return replaceAt(out, parentPath, [withChildren(parent, kept)]) as NabiDoc;
  }
}

function cellOf(doc: NabiDoc, path: readonly number[], env: EditEnv): ElementNode | null {
  for (let depth = path.length - 1; depth >= 1; depth -= 1) {
    const node = nodeAt(doc, path.slice(0, depth));
    if (node && (env.singleParagraph?.has(node.w) || env.isolating?.has(node.w))) return node;
  }
  return null;
}

function holdersUnder(node: ElementNode, env: EditEnv): number {
  let count = 0;
  const walk = (nodes: readonly NabiNode[]): void => {
    for (const child of nodes) {
      if (count > 1) return;
      if (!isElement(child)) continue;
      if (isHolder(child, env) && !isWrapper(child, env)) {
        count += 1;
        continue;
      }
      walk(child.ch);
    }
  };
  walk(node.ch);
  return count;
}

function joinEnds(doc: NabiDoc, startPath: readonly number[], env: EditEnv): NabiDoc {
  const head = nodeAt(doc, startPath);
  if (!head || head.w !== P) return doc;
  const tailPath = nextHolderAfter(doc, startPath, env);
  if (!tailPath) return doc;
  const tail = nodeAt(doc, tailPath);
  if (!tail || tail.w !== P) return doc;
  if (cellOf(doc, startPath, env) !== cellOf(doc, tailPath, env)) return doc;

  const terminal = terminalOf(env);
  const filled = withChildren(head, fromRuns([...holderRuns(head, terminal), ...holderRuns(tail, terminal)]));
  let out = replaceAt(doc, startPath, [filled]) as NabiDoc;
  out = pruneAt(out, tailPath);

  const joined = nodeAt(out, startPath);
  if (!joined || holderLength(joined, env) > 0) return out;
  for (let depth = startPath.length - 1; depth >= 1; depth -= 1) {
    const at = startPath.slice(0, depth);
    const node = nodeAt(out, at);
    if (!node) break;
    if (env.isolating?.has(node.w) || env.singleParagraph?.has(node.w)) break;
    if (!isWrapper(node, env)) continue;
    if (holdersUnder(node, env) <= 1) out = replaceAt(out, at, [{ w: P, ch: [] }]) as NabiDoc;
    break;
  }
  return out;
}

export function deleteRange(doc: NabiDoc, range: DocRange, env: EditEnv): EditResult {
  const forward = comparePositions(range.anchor, range.focus) <= 0;
  const start = forward ? range.anchor : range.focus;
  const end = forward ? range.focus : range.anchor;
  if (comparePositions(start, end) === 0) return { doc, caret: start };

  let next = cut(doc, null, start.path, start.offset, end.path, end.offset, 'delete', env) as ElementNode[];

  const sameParent =
    start.path.length === end.path.length && start.path.slice(0, -1).every((v, i) => v === end.path[i]);
  if (sameParent && start.path.length >= 1 && start.path[start.path.length - 1] !== end.path[end.path.length - 1]) {
    const parentPath = start.path.slice(0, -1);
    const index = start.path[start.path.length - 1] as number;
    if (parentPath.length === 0) {
      next = mergeAt(next, index, env).filter(isElement);
    } else {
      const parent = nodeAt(next, parentPath);
      if (parent && freeScope(parent, env)) {
        const merged = mergeAt([...parent.ch], index, env);
        next = replaceAt(next, parentPath, [withChildren(parent, merged)]) as ElementNode[];
      }
    }
  }

  if (!sameParent) next = joinEnds(next, start.path, env) as ElementNode[];

  const only = next.length === 1 ? next[0] : undefined;
  const husk = only !== undefined && isElement(only) && only.w === P && only.ch.length === 0 && only.a !== undefined;
  if (next.length === 0 || husk) {
    const empty: ElementNode = { w: P, ch: [] };
    return { doc: [empty], caret: { path: [0], offset: 0 } };
  }

  const caret: Position = { path: start.path, offset: start.offset };
  if (positionExists(next, caret, env)) return { doc: next, caret };
  const atIndex: Position = { path: start.path, offset: 0 };
  if (positionExists(next, atIndex, env)) return { doc: next, caret: atIndex };

  const boundary = isolationPath(doc, start.path, env);
  const scopeNode = boundary && nodeAt(next, boundary);
  if (boundary && scopeNode) {
    const candidates = holders([scopeNode], env)
      .filter(({ node }) => {
        if (!isWrapper(node, env)) return true;
        const child = node.ch[0];
        return isElement(child) && env.voids.has(child.w);
      })
      .map(({ node, path }) => ({ node, path: [...boundary, ...path.slice(1)] }));
    const before = candidates.filter(({ path }) => comparePositions({ path, offset: 0 }, start) <= 0).at(-1);
    const target = before ?? candidates[0];
    if (target) {
      return { doc: next, caret: { path: target.path, offset: before ? holderLength(target.node, env) : 0 } };
    }
    const empty: ElementNode = { w: P, ch: [] };
    return {
      doc: replaceAt(next, boundary, [withChildren(scopeNode, [empty])]),
      caret: { path: [...boundary, 0], offset: 0 },
    };
  }
  const parentPath = start.path.slice(0, -1);
  const index = start.path[start.path.length - 1] as number;
  for (let back = index - 1; back >= 0; back -= 1) {
    const candidate = nodeAt(next, [...parentPath, back]);
    if (candidate && isHolder(candidate, env)) {
      return { doc: next, caret: { path: [...parentPath, back], offset: holderLength(candidate, env) } };
    }
  }
  const empty: ElementNode = { w: P, ch: [] };
  const scope = parentPath.length === 0 ? next : (nodeAt(next, parentPath)?.ch ?? []);
  const clamped = Math.min(index, scope.length);
  if (parentPath.length === 0) {
    const rebuilt = [...next.slice(0, clamped), empty, ...next.slice(clamped)];
    return { doc: rebuilt, caret: { path: [clamped], offset: 0 } };
  }
  const parent = nodeAt(next, parentPath);
  if (!parent) return { doc: next, caret: { path: [0], offset: 0 } };
  const rebuiltParent = withChildren(parent, [...parent.ch.slice(0, clamped), empty, ...parent.ch.slice(clamped)]);
  const rebuilt = replaceAt(next, parentPath, [rebuiltParent]) as ElementNode[];
  return { doc: rebuilt, caret: { path: [...parentPath, clamped], offset: 0 } };
}
