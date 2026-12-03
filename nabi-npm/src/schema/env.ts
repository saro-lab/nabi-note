import { P } from './reserved.js';
import { isElement, type ElementNode, type NabiNode } from './types.js';

export interface SchemaEnv {
  readonly lumps: ReadonlySet<string>;
  readonly voids: ReadonlySet<string>;
  readonly blockHolders: ReadonlySet<string>;
  readonly inlineHolders: ReadonlySet<string>;
  readonly inlineTerminals?: ReadonlySet<string>;
  readonly boolAttrs: ReadonlySet<string>;
  readonly attrSchemas?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly boolAttrsByType?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly clearableMarks?: ReadonlySet<string>;
  readonly clearableAttrs?: ReadonlySet<string>;
  readonly noAlign?: ReadonlySet<string>;
  readonly repair?: Readonly<Record<string, (node: ElementNode) => ElementNode | null>>;
}

const CLOSED_ATTR_TYPES = Symbol('nabi.closedAttrTypes');
const BUILTIN_ATTR_OWNER = Symbol('nabi.builtinAttrOwner');
const KNOWN_TYPES = Symbol('nabi.knownTypes');

interface BuiltinAttrOwner {
  readonly ownerW: string;
  readonly attrTypes: readonly string[];
}

type InternalSchemaEnv = SchemaEnv & {
  readonly [CLOSED_ATTR_TYPES]?: ReadonlySet<string>;
  readonly [KNOWN_TYPES]?: ReadonlySet<string>;
};

export function $closeKnownTypes(env: SchemaEnv, types: Iterable<string>): void {
  Object.defineProperty(env, KNOWN_TYPES, { value: new Set(types) });
}

export function $copyKnownTypes(from: SchemaEnv, to: SchemaEnv): void {
  const types = (from as InternalSchemaEnv)[KNOWN_TYPES];
  if (types) $closeKnownTypes(to, types);
}

export function $isKnownType(env: SchemaEnv, w: string): boolean {
  const types = (env as InternalSchemaEnv)[KNOWN_TYPES];
  return types === undefined || types.has(w);
}

export function $closeBuiltinAttrs(env: SchemaEnv, types: Iterable<string>): void {
  Object.defineProperty(env, CLOSED_ATTR_TYPES, { value: new Set(types) });
}

export function $markBuiltinAttrOwner(owner: object, types: Iterable<string>): void {
  const marked = $builtinAttrTypes(owner) ?? [];
  const combined = [...new Set([...marked, ...types])];
  if ($builtinAttrTypes(owner) !== undefined && combined.length === marked.length) return;
  const ownerW = (owner as { readonly w?: unknown }).w;
  if (typeof ownerW !== 'string') return;
  Object.defineProperty(owner, BUILTIN_ATTR_OWNER, {
    value: Object.freeze({ ownerW, attrTypes: Object.freeze(combined) }),
    enumerable: true,
    configurable: true,
  });
}

export function $isBuiltinWing(owner: object): boolean {
  return $builtinAttrTypes(owner) !== undefined;
}

export function $builtinAttrTypes(owner: object): readonly string[] | undefined {
  const marker = (owner as { readonly [BUILTIN_ATTR_OWNER]?: BuiltinAttrOwner })[BUILTIN_ATTR_OWNER];
  const currentW = (owner as { readonly w?: unknown }).w;
  return marker && marker.ownerW === currentW ? marker.attrTypes : undefined;
}

export function $hasClosedBuiltinAttrs(env: SchemaEnv, w: string): boolean {
  return (env as InternalSchemaEnv)[CLOSED_ATTR_TYPES]?.has(w) ?? false;
}

export function $usesClosedBuiltinAttrs(env: SchemaEnv): boolean {
  return (env as InternalSchemaEnv)[CLOSED_ATTR_TYPES] !== undefined;
}

export function makeEnv(draft: {
  readonly lumps?: readonly string[];
  readonly voids?: readonly string[];
  readonly blockHolders?: readonly string[];
  readonly inlineHolders?: readonly string[];
  readonly inlineTerminals?: readonly string[];
  readonly boolAttrs?: readonly string[];
  readonly attrSchemas?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly boolAttrsByType?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly clearableMarks?: readonly string[];
  readonly clearableAttrs?: readonly string[];
  readonly noAlign?: readonly string[];
  readonly repair?: Readonly<Record<string, (node: ElementNode) => ElementNode | null>>;
}): SchemaEnv {
  return {
    lumps: new Set(draft.lumps ?? []),
    voids: new Set(draft.voids ?? []),
    blockHolders: new Set(draft.blockHolders ?? []),
    inlineHolders: new Set(draft.inlineHolders ?? []),
    ...(draft.inlineTerminals && draft.inlineTerminals.length > 0
      ? { inlineTerminals: new Set(draft.inlineTerminals) }
      : {}),
    boolAttrs: new Set(draft.boolAttrs ?? []),
    ...(draft.attrSchemas ? { attrSchemas: draft.attrSchemas } : {}),
    ...(draft.boolAttrsByType ? { boolAttrsByType: draft.boolAttrsByType } : {}),
    ...(draft.clearableMarks ? { clearableMarks: new Set(draft.clearableMarks) } : {}),
    ...(draft.clearableAttrs ? { clearableAttrs: new Set(draft.clearableAttrs) } : {}),
    ...(draft.noAlign && draft.noAlign.length > 0 ? { noAlign: new Set(draft.noAlign) } : {}),
    ...(draft.repair ? { repair: draft.repair } : {}),
  };
}

export function isLump(node: NabiNode, env: SchemaEnv): node is ElementNode {
  return isElement(node) && env.lumps.has(node.w);
}

export function isInlineTerminal(w: string, env: SchemaEnv): boolean {
  return env.inlineTerminals?.has(w) ?? false;
}

export function isWrapper(node: NabiNode, env: SchemaEnv): boolean {
  return isElement(node) && node.w === P && node.ch.length === 1 && isLump(node.ch[0] as NabiNode, env);
}

export function refusesAlign(w: string, env: SchemaEnv): boolean {
  return env.noAlign?.has(w) ?? false;
}

export function takesAlign(node: NabiNode, env: SchemaEnv): boolean {
  if (!isElement(node) || node.w !== P) return false;
  if (!isWrapper(node, env)) {
    const heading = node.a?.['h'];
    return !(typeof heading === 'number' && Number.isInteger(heading) && heading >= 1 && heading <= 6);
  }
  return !refusesAlign((node.ch[0] as ElementNode).w, env);
}
