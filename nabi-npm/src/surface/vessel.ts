import {
  BR,
  P,
  isElement,
  isWrapper,
  lengthOf,
  runsOf,
  type ElementNode,
  type NabiDoc,
  type SchemaEnv,
} from '../schema/index.js';
import { fromRuns, nodeAt, replaceAt, terminalOf, withChildren, type Position } from '../doc/index.js';
import { caretAt } from '../caret/index.js';
import type { Command } from '../editor/index.js';
import type { Registry } from '../wing/index.js';

export interface VesselAt {
  readonly path: readonly number[];
  readonly node: ElementNode;
}

export function vesselAt(doc: NabiDoc, focus: Position, registry: Registry): VesselAt | null {
  for (let depth = focus.path.length; depth >= 1; depth -= 1) {
    const path = focus.path.slice(0, depth);
    const node = nodeAt(doc, path);
    if (!node || node.w === P) continue;
    const wing = registry.wingOf(node.w);
    if (wing && wing.place === 'container') return { path, node };
  }
  return null;
}

const samePrefix = (prefix: readonly number[], path: readonly number[]): boolean =>
  prefix.every((v, i) => v === path[i]);

export function canEscape(doc: NabiDoc, focus: Position, vessel: VesselAt, env: SchemaEnv): boolean {
  const node = nodeAt(doc, vessel.path);
  if (!node) return false;

  if (env.inlineHolders.has(node.w)) {
    if (focus.path.length !== vessel.path.length || !samePrefix(vessel.path, focus.path)) return false;
    const terminal = terminalOf(env);
    const runs = runsOf(node, terminal);
    const last = runs[runs.length - 1];
    return (
      last !== undefined && last.kind === 'node' && last.node.w === BR && focus.offset === lengthOf(node, terminal)
    );
  }

  if (focus.path.length !== vessel.path.length + 1 || focus.offset !== 0) return false;
  if (!samePrefix(vessel.path, focus.path)) return false;
  const index = focus.path[focus.path.length - 1] as number;
  if (index !== node.ch.length - 1) return false;
  const block = node.ch[index];
  return block !== undefined && isElement(block) && block.w === P && block.ch.length === 0;
}

export function escapeVesselOp(vessel: VesselAt): Command {
  return (doc, _sel, _args, env) => {
    const wrapperPath = vessel.path.slice(0, -1);
    if (wrapperPath.length === 0) return null;
    const wrapper = nodeAt(doc, wrapperPath);
    const node = nodeAt(doc, vessel.path);
    if (!wrapper || !node || !isWrapper(wrapper, env)) return null;

    let kept: ElementNode | null;
    if (env.inlineHolders.has(node.w)) {
      const runs = runsOf(node, terminalOf(env));
      const trimmed = runs.slice(0, -1);
      kept = trimmed.length === 0 ? null : withChildren(node, fromRuns(trimmed));
    } else {
      const blocks = node.ch.slice(0, -1);
      kept = blocks.some((child) => isElement(child)) ? withChildren(node, blocks) : null;
    }

    const empty: ElementNode = { w: P, ch: [] };
    const replacement = kept === null ? [empty] : [withChildren(wrapper, [kept]), empty];
    const next = replaceAt(doc, wrapperPath, replacement);
    const parent = wrapperPath.slice(0, -1);
    const index = wrapperPath[wrapperPath.length - 1] as number;
    const caret: Position = { path: [...parent, index + (kept === null ? 0 : 1)], offset: 0 };
    return { doc: next, selection: caretAt(caret) };
  };
}
