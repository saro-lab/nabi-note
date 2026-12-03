import { cocoon } from './cocoon.js';
import type { SchemaEnv } from './env.js';
import { $snapshotNodes } from './raw.js';
import { isElement, type ElementNode, type NabiDoc, type NabiNode } from './types.js';
export { $callbackTree, $ownDataArray, $ownDataObject, $snapshotNodes } from './raw.js';
export type { CallbackTree, DataDescriptors } from './raw.js';

export function $toJson(doc: NabiDoc): unknown[] {
  const strip = (node: NabiNode): unknown => {
    if (!isElement(node)) return node;
    const out: Record<string, unknown> = { w: node.w };
    if (node.a && Object.keys(node.a).length > 0) out['a'] = { ...node.a };
    out['ch'] = node.ch.map(strip);
    return out;
  };
  return doc.map(strip);
}

export function $fromJson(value: unknown, env: SchemaEnv): NabiDoc | null {
  const nodes = $snapshotNodes(value);
  if (!nodes) return null;
  return cocoon(nodes, env);
}

export function $guarded<T>(door: string, fallback: T, run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error(`[nabi-note] ${door}: broken document data rejected`, error);
    }
    return fallback;
  }
}

export function $parseJson(text: string, env: SchemaEnv): NabiDoc | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  return $guarded('parseJson', null, () => $fromJson(value, env));
}

export type { ElementNode, NabiDoc, NabiNode };
