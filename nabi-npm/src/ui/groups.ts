import { isElement, isInlineTerminal, isWrapper, runsOf, type ElementNode, type NabiDoc } from '../schema/index.js';
import { holderLength, nodeAt, terminalOf, type EditEnv, type Position } from '../doc/index.js';
import { marksAt, ordered, type Selection } from '../caret/index.js';
import type { Registry, Wing } from '../wing/index.js';
import { aimNode } from './press.js';
import { $contextState, type $ContextState } from '../wing/context-state.js';
import { paragraphTargets } from '../wing/paragraph-target.js';

export interface ContextGroup {
  readonly wing: Wing;
  readonly node: ElementNode;
  readonly nodes: readonly ElementNode[];
  readonly state?: $ContextState;
}

function markReadPoint(doc: NabiDoc, start: Position, end: Position, env: EditEnv): Position {
  if (start.path.length === end.path.length && start.path.every((v, i) => v === end.path[i])) {
    if (start.offset === end.offset) return start;
  }
  const holder = nodeAt(doc, start.path);
  if (!holder) return start;
  const limit = holderLength(holder, env);
  return { path: start.path, offset: Math.min(start.offset + 1, limit) };
}

function inlineTerminalAt(doc: NabiDoc, start: Position, end: Position, env: EditEnv): ElementNode | null {
  if (end.offset - start.offset !== 1 || start.path.length !== end.path.length) return null;
  if (start.path.some((v, i) => v !== end.path[i])) return null;
  const holder = nodeAt(doc, start.path);
  if (!holder || isWrapper(holder, env)) return null;
  let at = 0;
  for (const run of runsOf(holder, terminalOf(env))) {
    if (at === start.offset) return run.kind === 'node' && isInlineTerminal(run.node.w, env) ? run.node : null;
    if (at > start.offset) return null;
    at += run.kind === 'text' ? run.text.length : 1;
  }
  return null;
}

export function contextGroupsAt(
  doc: NabiDoc,
  sel: Selection,
  registry: Registry,
  env: EditEnv,
): readonly ContextGroup[] {
  const order: Wing[] = [];
  const candidates = new Map<Wing, ElementNode[]>();

  const offer = (wing: Wing | null, node: ElementNode): void => {
    if (!wing || !wing.context) return;
    const list = candidates.get(wing);
    if (list) {
      list.unshift(node);
      return;
    }
    order.push(wing);
    candidates.set(wing, [node]);
  };

  const path = sel.focus.path;
  for (let depth = 1; depth <= path.length; depth += 1) {
    const at = path.slice(0, depth);
    const node = nodeAt(doc, at);
    if (!node) continue;
    offer(registry.ownerOf(node.w), node);
    if (depth === path.length && isWrapper(node, env)) {
      const lump = node.ch[0];
      if (isElement(lump)) offer(registry.ownerOf(lump.w), lump);
    }
  }

  const [start, end] = ordered(sel);
  const terminal = inlineTerminalAt(doc, start, end, env);
  if (terminal) offer(registry.ownerOf(terminal.w), terminal);
  const at = markReadPoint(doc, start, end, env);
  for (const mark of marksAt(doc, at, env)) offer(registry.ownerOf(mark.w), mark);

  for (const wing of registry.wings) {
    if (wing.place !== 'attr' || !wing.context) continue;
    const targets = paragraphTargets(doc, sel, wing.attrKey ?? '', env);
    const first = targets[0]?.node;
    const value = first ? wing.currentValue?.(first) : undefined;
    if (!first || value === undefined || targets.some(({ node }) => wing.currentValue?.(node) !== value)) continue;
    offer(wing, first);
  }

  const groups: ContextGroup[] = [];
  for (const wing of order) {
    const nodes = candidates.get(wing) ?? [];
    const state = $contextState(wing, doc, sel);
    const node = state?.node ?? aimNode(nodes, wing);
    if (node) groups.push({ wing, node, nodes, ...(state ? { state } : {}) });
  }
  return groups;
}
