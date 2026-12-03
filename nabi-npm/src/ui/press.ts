import type { ElementNode, NabiDoc } from '../schema/index.js';
import { nodeAt, type EditEnv } from '../doc/index.js';
import { marksAt, ordered, type ArmedState, type Selection } from '../caret/index.js';
import type { Registry, Wing } from '../wing/index.js';
import { paragraphTargets } from '../wing/paragraph-target.js';

export interface PressEnv {
  readonly doc: NabiDoc;
  readonly sel: Selection;
  readonly env: EditEnv;
  readonly registry: Registry;
  readonly armed?: ArmedState;
}

export interface Pressed {
  readonly on: boolean;
  readonly value?: string;
}

const OFF: Pressed = { on: false };

export function hasToken(value: string | undefined, token: string): boolean {
  if (value === undefined || token === '') return false;
  return value.split(/\s+/).includes(token);
}

export function ownedAncestors(
  doc: NabiDoc,
  path: readonly number[],
  wing: Wing,
  registry: Registry,
): readonly ElementNode[] {
  const out: ElementNode[] = [];
  for (let depth = path.length; depth >= 1; depth -= 1) {
    const node = nodeAt(doc, path.slice(0, depth));
    if (!node) continue;
    if (registry.ownerOf(node.w) === wing) out.push(node);
  }
  return out;
}

export function ownedAncestor(
  doc: NabiDoc,
  path: readonly number[],
  wing: Wing,
  registry: Registry,
): ElementNode | null {
  return ownedAncestors(doc, path, wing, registry)[0] ?? null;
}

export function stackValue(candidates: readonly ElementNode[], wing: Wing): string | undefined {
  const tokens: string[] = [];
  const said = new Set<string>();
  for (const node of candidates) {
    if (said.has(node.w)) continue;
    said.add(node.w);
    const value = wing.currentValue?.(node);
    if (value === undefined) continue;
    for (const token of value.split(/\s+/)) {
      if (token !== '' && !tokens.includes(token)) tokens.push(token);
    }
  }
  return tokens.length > 0 ? tokens.join(' ') : undefined;
}

export function aimNode(candidates: readonly ElementNode[], wing: Wing): ElementNode | null {
  if (candidates.length === 0) return null;
  for (const node of candidates) {
    if (wing.currentValue?.(node) !== undefined) return node;
  }
  return candidates[0] ?? null;
}

function markAt(env: PressEnv, w: string): { readonly on: boolean; readonly node?: ElementNode } {
  const armed = env.armed?.peek();
  const plus = armed?.plus.find((mark) => mark.w === w);
  if (plus) return { on: true, node: plus };
  if (armed?.minus.includes(w)) return { on: false };
  const [start] = ordered(env.sel);
  const found = marksAt(env.doc, start, env.env).find((mark) => mark.w === w);
  return found ? { on: true, node: found } : { on: false };
}

export function pressedOf(env: PressEnv, w: string): Pressed {
  const wing = env.registry.wingOf(w);
  if (!wing) return OFF;

  if (wing.place === 'tool') return OFF;

  if (wing.place === 'mark') {
    const found = markAt(env, w);
    if (!found.on) return OFF;
    const value = found.node ? wing.currentValue?.(found.node) : undefined;
    return value === undefined ? { on: true } : { on: true, value };
  }

  if (wing.place === 'attr') {
    const targets = paragraphTargets(env.doc, env.sel, wing.attrKey ?? '', env.env);
    const values = targets.map(({ node }) => wing.currentValue?.(node));
    const value = values[0];
    return value === undefined || values.some((other) => other !== value) ? OFF : { on: true, value };
  }

  const candidates = ownedAncestors(env.doc, env.sel.focus.path, wing, env.registry);
  const node = aimNode(candidates, wing);
  if (!node) return OFF;
  const value = stackValue(candidates, wing);
  return value === undefined ? { on: true } : { on: true, value };
}

export function pressedValue(env: PressEnv, w: string, value: string | number): boolean {
  const state = pressedOf(env, w);
  return state.on && hasToken(state.value, String(value));
}

export function controlValueOf(node: ElementNode, stack: string | undefined, attr?: string): string | undefined {
  if (attr !== undefined) {
    const raw = node.a?.[attr];
    return raw === undefined ? undefined : String(raw);
  }
  return stack;
}

export function markNode(w: string): ElementNode {
  return { w, ch: [] };
}
