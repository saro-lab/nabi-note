import { isLump, isWrapper, type SchemaEnv } from '../schema/env.js';
import { P } from '../schema/reserved.js';
import { isElement, type ElementNode, type NabiDoc } from '../schema/types.js';
import type { ImportOptions } from './import.js';
import { parseHtml } from './parse.js';

export function fragmentOf(doc: NabiDoc): readonly ElementNode[] {
  if (doc.length !== 1) return doc;
  const only = doc[0];
  if (only !== undefined && only.w === P && only.ch.length === 0 && only.a === undefined) return [];
  return doc;
}

export function pasteFragment(html: string, options: ImportOptions): readonly ElementNode[] {
  return fragmentOf(parseHtml(html, options));
}

export function singleLumpOf(fragment: readonly ElementNode[], env: SchemaEnv): ElementNode | null {
  if (fragment.length !== 1) return null;
  const only = fragment[0];
  if (only === undefined || !isWrapper(only, env)) return null;
  const lump = only.ch[0];
  return lump !== undefined && isElement(lump) && isLump(lump, env) ? lump : null;
}
