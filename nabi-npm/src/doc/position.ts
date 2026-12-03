import {
  BR,
  P,
  isElement,
  isWrapper,
  lengthOf,
  type ElementNode,
  type NabiDoc,
  type NabiNode,
  type SchemaEnv,
  type Terminal,
} from '../schema/index.js';

export interface Position {
  readonly path: readonly number[];
  readonly offset: number;
}

export interface EditResult {
  readonly doc: NabiDoc;
  readonly caret: Position;
  readonly anchor?: Position;
}

export interface EditEnv extends SchemaEnv {
  readonly singleParagraph?: ReadonlySet<string>;
  readonly isolating?: ReadonlySet<string>;
  readonly joinOnDelete?: ReadonlySet<string>;
}

export function isolationPath(doc: NabiDoc, path: readonly number[], env: EditEnv): readonly number[] | null {
  for (let depth = path.length - 1; depth > 0; depth -= 1) {
    const at = path.slice(0, depth);
    const node = nodeAt(doc, at);
    if (node && (env.isolating?.has(node.w) || env.singleParagraph?.has(node.w))) return at;
  }
  return null;
}

export function terminalOf(env: SchemaEnv): Terminal {
  return (w) => w === BR || env.lumps.has(w) || (env.inlineTerminals?.has(w) ?? false);
}

export function nodeAt(doc: NabiDoc, path: readonly number[]): ElementNode | null {
  let nodes: readonly NabiNode[] = doc;
  let found: ElementNode | null = null;
  for (const index of path) {
    const node = nodes[index];
    if (node === undefined || !isElement(node)) return null;
    found = node;
    nodes = node.ch;
  }
  return found;
}

export function siblingsAt(doc: NabiDoc, path: readonly number[]): readonly NabiNode[] | null {
  if (path.length === 0) return null;
  if (path.length === 1) return doc;
  const parent = nodeAt(doc, path.slice(0, -1));
  return parent ? parent.ch : null;
}

export function replaceAt(doc: NabiDoc, path: readonly number[], replacement: readonly NabiNode[]): NabiDoc {
  if (path.length === 0) return doc;
  const walk = (nodes: readonly NabiNode[], depth: number): readonly NabiNode[] => {
    const index = path[depth] as number;
    const node = nodes[index];
    if (node === undefined) return nodes;
    if (depth === path.length - 1) {
      return [...nodes.slice(0, index), ...replacement, ...nodes.slice(index + 1)];
    }
    if (!isElement(node)) return nodes;
    const ch = walk(node.ch, depth + 1);
    if (ch === node.ch) return nodes;
    const next: ElementNode =
      node.a !== undefined
        ? { w: node.w, a: node.a, ch, ...(node._id !== undefined ? { _id: node._id } : {}) }
        : { w: node.w, ch, ...(node._id !== undefined ? { _id: node._id } : {}) };
    return [...nodes.slice(0, index), next, ...nodes.slice(index + 1)];
  };
  return walk(doc, 0) as NabiDoc;
}

export function isHolder(node: NabiNode, env: SchemaEnv): node is ElementNode {
  return isElement(node) && (node.w === P || env.inlineHolders.has(node.w));
}

export function holderLength(holder: ElementNode, env: SchemaEnv): number {
  if (isWrapper(holder, env)) return 1;
  return lengthOf(holder, terminalOf(env));
}

export function positionExists(doc: NabiDoc, pos: Position, env: SchemaEnv): boolean {
  const node = nodeAt(doc, pos.path);
  if (!node || !isHolder(node, env)) return false;
  return Number.isInteger(pos.offset) && pos.offset >= 0 && pos.offset <= holderLength(node, env);
}

export interface HolderAt {
  readonly path: readonly number[];
  readonly node: ElementNode;
}

export interface IndexedNode {
  readonly path: readonly number[];
  readonly node: ElementNode;
}

export class DocumentIndex {
  readonly holders: readonly HolderAt[];
  readonly top: readonly IndexedNode[];
  private readonly byId = new Map<string, IndexedNode>();
  private readonly byPath = new Map<string, IndexedNode>();

  constructor(
    readonly doc: NabiDoc,
    env: SchemaEnv,
  ) {
    const holderList: HolderAt[] = [];
    const top: IndexedNode[] = [];
    const walk = (nodes: readonly NabiNode[], base: readonly number[], topLevel: boolean): void => {
      nodes.forEach((node, i) => {
        if (!isElement(node)) return;
        const path = Object.freeze([...base, i]);
        const entry = Object.freeze({ path, node });
        this.byPath.set(pathKey(path), entry);
        if (topLevel) top.push(entry);
        if (typeof node._id === 'string' && !this.byId.has(node._id)) this.byId.set(node._id, entry);
        if (isHolder(node, env)) holderList.push(entry);
        walk(node.ch, path, false);
      });
    };
    walk(doc, [], true);
    this.holders = Object.freeze(holderList);
    this.top = Object.freeze(top);
  }

  byIdAt(id: string): IndexedNode | null {
    return this.byId.get(id) ?? null;
  }
  at(path: readonly number[]): IndexedNode | null {
    return this.byPath.get(pathKey(path)) ?? null;
  }
  ownerAt(path: readonly number[], w?: string): IndexedNode | null {
    for (let depth = path.length; depth >= 1; depth -= 1) {
      const found = this.at(path.slice(0, depth));
      if (found && (w === undefined || found.node.w === w)) return found;
    }
    return null;
  }
}

const indexCache = new WeakMap<object, WeakMap<object, DocumentIndex>>();

export function documentIndex(doc: NabiDoc, env: SchemaEnv): DocumentIndex {
  let byEnv = indexCache.get(doc);
  if (!byEnv) {
    byEnv = new WeakMap();
    indexCache.set(doc, byEnv);
  }
  let index = byEnv.get(env);
  if (!index) {
    index = new DocumentIndex(doc, env);
    byEnv.set(env, index);
  }
  return index;
}

function pathKey(path: readonly number[]): string {
  return path.join('.');
}

export function holders(doc: NabiDoc, env: SchemaEnv): HolderAt[] {
  return [...documentIndex(doc, env).holders];
}

export function comparePositions(a: Position, b: Position): number {
  const len = Math.min(a.path.length, b.path.length);
  for (let i = 0; i < len; i += 1) {
    const d = (a.path[i] as number) - (b.path[i] as number);
    if (d !== 0) return d;
  }
  if (a.path.length === b.path.length) return a.offset - b.offset;
  if (a.path.length < b.path.length) return a.offset <= 0 ? -1 : 1;
  return b.offset <= 0 ? 1 : -1;
}
