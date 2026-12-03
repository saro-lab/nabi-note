import { BR, P } from './reserved.js';
import { canonicalTextLines } from './text.js';
import { $callbackTree, $snapshotNodes } from './raw.js';
import { isElement, type Attrs, type AttrValue, type ElementNode, type NabiDoc, type NabiNode } from './types.js';
import {
  $hasClosedBuiltinAttrs,
  $isKnownType,
  $usesClosedBuiltinAttrs,
  isInlineTerminal,
  isLump,
  refusesAlign,
  type SchemaEnv,
} from './env.js';

const ALIGNS: ReadonlySet<string> = new Set(['l', 'c', 'r']);

const BUILTIN_ATTRS: Readonly<Record<string, ReadonlySet<string>>> = {
  b: new Set(),
  i: new Set(),
  u: new Set(),
  s: new Set(),
  sub: new Set(),
  sup: new Set(),
  hl: new Set(['c']),
  tc: new Set(['c']),
  fs: new Set(['v']),
  tf: new Set(['v']),
  a: new Set(['href', 'file']),
  ul: new Set(),
  li: new Set(),
  ol: new Set(),
  oli: new Set(),
  tl: new Set(),
  tli: new Set(['ck']),
  quote: new Set(),
  float: new Set(['side', 'w']),
  details: new Set(['o']),
  summary: new Set(),
  code: new Set(['lang']),
  hr: new Set(),
  table: new Set(['sort', 'full']),
  tr: new Set(),
  td: new Set(['colspan', 'rowspan', 'th', 'bg']),
  img: new Set(['src', 'w']),
  youtube: new Set(['v', 'w']),
  fn: new Set(['t']),
};

const BUILTIN_BOOL_ATTRS: Readonly<Record<string, ReadonlySet<string>>> = {
  tli: new Set(['ck']),
  details: new Set(['o']),
  table: new Set(['sort', 'full']),
  td: new Set(['th']),
};
const BUILTIN_BOOL_KEYS: ReadonlySet<string> = new Set(['ck', 'o', 'sort', 'full', 'th']);

export function $hasBuiltinAttrSchema(w: string): boolean {
  return Object.prototype.hasOwnProperty.call(BUILTIN_ATTRS, w);
}

function sameAttrs(a: Attrs | undefined, b: Attrs | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((key) => a[key] === b[key]);
}

function paragraphAttrs(a: Attrs | undefined, wrapper: boolean, align = true): Attrs | undefined {
  if (!a) return undefined;
  const out: Record<string, AttrValue> = {};
  for (const [key, value] of Object.entries(a)) {
    if (key === 'a' && align && typeof value === 'string' && ALIGNS.has(value)) out['a'] = value;
    if (wrapper) continue;
    if (key === 'h' && typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6)
      out['h'] = value;
    if ((key === 'dc' || key === 'small') && value === 1) out[key] = 1;
  }
  if (out['h'] !== undefined) {
    delete out['a'];
    delete out['small'];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function wingAttrs(w: string, a: Attrs | undefined, env: SchemaEnv): Attrs | undefined {
  if (!a) return undefined;
  const closed = $hasClosedBuiltinAttrs(env, w);
  const schema = closed ? BUILTIN_ATTRS[w] : env.attrSchemas?.get(w);
  const out: Record<string, AttrValue> = {};
  for (const [key, value] of Object.entries(a)) {
    if (key.startsWith('_')) continue;
    if (schema && !schema.has(key)) continue;
    const builtinBool = closed && (BUILTIN_BOOL_ATTRS[w]?.has(key) ?? false);
    const customBool =
      !closed &&
      (env.boolAttrsByType?.get(w)?.has(key) ?? env.boolAttrs.has(key)) &&
      (!$usesClosedBuiltinAttrs(env) || !BUILTIN_BOOL_KEYS.has(key));
    if (builtinBool || customBool) {
      if (value === 1) out[key] = 1;
      continue;
    }
    if (typeof value === 'string') out[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sameChildren(a: readonly NabiNode[], b: readonly NabiNode[]): boolean {
  return a.length === b.length && a.every((node, i) => node === b[i]);
}

function rebuild(orig: ElementNode, w: string, a: Attrs | undefined, ch: readonly NabiNode[]): ElementNode {
  if (orig.w === w && sameAttrs(orig.a, a) && sameChildren(orig.ch, ch)) return orig;
  const next: { w: string; a?: Attrs; ch: readonly NabiNode[]; _id?: string } = { w, ch };
  if (a) next.a = a;
  if (orig._id !== undefined) next._id = orig._id;
  return next;
}

function repairOf(env: SchemaEnv, w: string): ((node: ElementNode) => ElementNode | null) | undefined {
  const repairs = env.repair;
  return repairs && Object.prototype.hasOwnProperty.call(repairs, w) ? repairs[w] : undefined;
}

function isUnknown(node: ElementNode, env: SchemaEnv): boolean {
  return !$isKnownType(env, node.w);
}

function repairResult(
  value: ElementNode,
  original: ElementNode,
  env: SchemaEnv,
  known: Readonly<WeakMap<object, NabiNode>>,
): ElementNode {
  const copied = $snapshotNodes([value], true, known)?.[0];
  if (!copied || !isElement(copied) || copied.w !== original.w) {
    throw new TypeError(`invalid repair result for ${original.w}`);
  }
  const attrs = wingAttrs(copied.w, copied.a, env);
  const children =
    env.voids.has(copied.w) || isInlineTerminal(copied.w, env)
      ? []
      : env.blockHolders.has(copied.w)
        ? blockChildren(copied.ch, env)
        : inlineChildren(copied.ch, env);
  return rebuild(copied, copied.w, attrs, children);
}

function runRepair(
  repair: (node: ElementNode) => ElementNode | null,
  original: ElementNode,
  env: SchemaEnv,
): ElementNode | null {
  const given = $callbackTree([original]);
  const value = repair(given.nodes[0] as ElementNode);
  return value === null ? null : repairResult(value, original, env, given.originals);
}

function splitAtBlocks(children: NabiNode[], env: SchemaEnv): (NabiNode[] | ElementNode)[] {
  const parts: (NabiNode[] | ElementNode)[] = [];
  let start = 0;
  for (let i = 0; i < children.length; i++) {
    const child = children[i] as NabiNode;
    if (!isLump(child, env)) continue;
    if (start < i) parts.push(children.slice(start, i));
    parts.push(child);
    start = i + 1;
  }
  if (start === 0) return [children];
  if (start < children.length) parts.push(children.slice(start));
  return parts;
}

function inlineChildren(nodes: readonly NabiNode[], env: SchemaEnv, liftBlocks = false): NabiNode[] {
  const out: NabiNode[] = [];
  const push = (node: NabiNode): void => {
    if (typeof node === 'string') {
      const lines = canonicalTextLines(node);
      if (lines.length > 1) {
        lines.forEach((line, index) => {
          if (index > 0) push({ w: BR, ch: [] });
          if (line !== '') push(line);
        });
        return;
      }
      if (node === '') return;
      const last = out[out.length - 1];
      if (typeof last === 'string') {
        out[out.length - 1] = last + node;
        return;
      }
    }
    out.push(node);
  };
  for (const node of nodes) {
    if (!isElement(node)) {
      push(node);
      continue;
    }
    if (node.w === BR) {
      push(rebuild(node, BR, undefined, node.ch.length === 0 ? node.ch : []));
      continue;
    }
    if (env.lumps.has(node.w)) {
      const block = liftBlocks && lumpNode(node, env);
      if (block) push(block);
      continue;
    }
    if (isInlineTerminal(node.w, env)) {
      const fixed = rebuild(node, node.w, wingAttrs(node.w, node.a, env), node.ch.length === 0 ? node.ch : []);
      const repair = repairOf(env, fixed.w);
      const kept = repair ? runRepair(repair, fixed, env) : fixed;
      if (kept !== null) push(kept);
      continue;
    }
    if (node.w === P || isUnknown(node, env)) {
      for (const inner of inlineChildren(node.ch, env, liftBlocks)) push(inner);
      continue;
    }
    const children = inlineChildren(
      node.ch,
      env,
      liftBlocks && !env.inlineHolders.has(node.w) && !env.blockHolders.has(node.w),
    );
    const attrs = wingAttrs(node.w, node.a, env);
    const repair = repairOf(env, node.w);
    for (const part of splitAtBlocks(children, env)) {
      if (!Array.isArray(part)) {
        push(part);
        continue;
      }
      const fixed = rebuild(node, node.w, attrs, part);
      const kept = repair ? runRepair(repair, fixed, env) : fixed;
      if (kept) push(kept);
      else for (const inner of fixed.ch) push(inner);
    }
  }
  return out;
}

function lumpNode(node: ElementNode, env: SchemaEnv): ElementNode | null {
  const a = wingAttrs(node.w, node.a, env);
  let next: ElementNode;
  if (env.voids.has(node.w)) {
    next = rebuild(node, node.w, a, node.ch.length === 0 ? node.ch : []);
  } else if (env.blockHolders.has(node.w)) {
    next = rebuild(node, node.w, a, blockChildren(node.ch, env));
  } else if (env.inlineHolders.has(node.w)) {
    next = rebuild(node, node.w, a, inlineChildren(node.ch, env));
  } else {
    next = rebuild(node, node.w, a, inlineChildren(node.ch, env));
  }
  const repair = repairOf(env, next.w);
  if (!repair) return next;
  return runRepair(repair, next, env);
}

function blockNode(node: ElementNode, env: SchemaEnv): ElementNode {
  const a = wingAttrs(node.w, node.a, env);
  let next: ElementNode;
  if (env.voids.has(node.w)) {
    next = rebuild(node, node.w, a, node.ch.length === 0 ? node.ch : []);
  } else if (env.blockHolders.has(node.w)) {
    next = rebuild(node, node.w, a, blockChildren(node.ch, env));
  } else if (env.inlineHolders.has(node.w)) {
    next = rebuild(node, node.w, a, inlineChildren(node.ch, env));
  } else {
    next = rebuild(node, node.w, a, inlineChildren(node.ch, env));
  }
  const repair = repairOf(env, next.w);
  if (!repair) return next;
  return runRepair(repair, next, env) ?? next;
}

function unwrapUnknown(nodes: readonly NabiNode[], env: SchemaEnv): NabiNode[] {
  const out: NabiNode[] = [];
  for (const node of nodes) {
    if (isElement(node) && isUnknown(node, env)) out.push(...unwrapUnknown(node.ch, env));
    else out.push(node);
  }
  return out;
}

function paragraph(node: ElementNode, env: SchemaEnv): ElementNode[] {
  const parts = splitAtBlocks(inlineChildren(node.ch, env, true), env);
  return parts.map((part) => {
    const text = Array.isArray(part);
    const attrs = paragraphAttrs(node.a, !text, text || !refusesAlign(part.w, env));
    const ch = text ? part : [part];
    if (parts.length === 1) return rebuild(node, P, attrs, ch);
    return attrs ? { w: P, a: attrs, ch } : { w: P, ch };
  });
}

function blockChildren(nodes: readonly NabiNode[], env: SchemaEnv): NabiNode[] {
  const out: NabiNode[] = [];
  let buffer: NabiNode[] = [];
  const flush = (): void => {
    if (buffer.length === 0) return;
    for (const part of paragraph({ w: P, ch: buffer }, env)) {
      if (part.ch.length) out.push(part);
    }
    buffer = [];
  };
  for (const node of unwrapUnknown(nodes, env)) {
    if (isElement(node) && node.w === P) {
      flush();
      out.push(...paragraph(node, env));
      continue;
    }
    if (isLump(node, env)) {
      const wrapped = lumpNode(node, env);
      if (!wrapped) continue;
      flush();
      out.push({ w: P, ch: [wrapped] });
      continue;
    }
    if (isElement(node) && (env.blockHolders.has(node.w) || env.inlineHolders.has(node.w))) {
      flush();
      out.push(blockNode(node, env));
      continue;
    }
    buffer.push(node);
  }
  flush();
  return out;
}

const SAFE_ID = /^[A-Za-z0-9._~-]+$/;

function collectIds(nodes: readonly NabiNode[], seen: Map<string, number>): void {
  for (const node of nodes) {
    if (!isElement(node)) continue;
    if (typeof node._id === 'string' && SAFE_ID.test(node._id)) {
      seen.set(node._id, (seen.get(node._id) ?? 0) + 1);
    }
    collectIds(node.ch, seen);
  }
}

function assignIds(doc: readonly ElementNode[]): NabiDoc {
  const existing = new Map<string, number>();
  collectIds(doc, existing);
  const taken = new Set<string>();

  const claim = (node: ElementNode, path: string): string => {
    const id = node._id;
    if (typeof id === 'string' && SAFE_ID.test(id) && !taken.has(id)) return id;
    let derived = `n${path}`;
    if (existing.has(derived) || taken.has(derived)) {
      let bump = 1;
      while (existing.has(`${derived}~${bump}`) || taken.has(`${derived}~${bump}`)) bump += 1;
      derived = `${derived}~${bump}`;
    }
    return derived;
  };

  const walk = (node: ElementNode, path: string): ElementNode => {
    const id = claim(node, path);
    taken.add(id);
    const ch = node.ch.map((child, i) => (isElement(child) ? walk(child, `${path}.${i}`) : child));
    if (id === node._id && sameChildren(node.ch, ch)) return node;
    const next: { w: string; a?: Attrs; ch: readonly NabiNode[]; _id: string } = { w: node.w, ch, _id: id };
    if (node.a) next.a = node.a;
    return next;
  };

  return doc.map((node, i) => walk(node, String(i)));
}

export function cocoon(input: readonly NabiNode[], env: SchemaEnv): NabiDoc {
  const blocks = blockChildren(input, env);
  const doc = blocks.filter(isElement);
  const settled = doc.length > 0 ? doc : [{ w: P, ch: [] } as ElementNode];
  const withIds = assignIds(settled);
  if (withIds.length === input.length && withIds.every((node, i) => node === input[i])) {
    return input as NabiDoc;
  }
  return withIds;
}
