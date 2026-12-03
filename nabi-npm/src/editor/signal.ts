import type { NabiDoc } from '../schema/index.js';

export interface NabiChange {
  readonly doc: boolean;
  readonly selection: boolean;
  readonly armed: boolean;
  readonly loaded?: boolean;
  readonly paragraphs: readonly string[];
  readonly removed: readonly string[];
}

export function diffParagraphs(
  prev: NabiDoc,
  next: NabiDoc,
): { readonly paragraphs: readonly string[]; readonly removed: readonly string[] } {
  if (prev === next) return { paragraphs: [], removed: [] };
  const prevRefs = new Set(prev);
  const prevIndexes = new Map(prev.map((node, index) => [node, index] as const));
  const nextIds = new Set<string>();
  const paragraphs: string[] = [];
  for (const [index, node] of next.entries()) {
    if (node._id !== undefined) nextIds.add(node._id);
    if ((!prevRefs.has(node) || prevIndexes.get(node) !== index) && node._id !== undefined) paragraphs.push(node._id);
  }
  const removed: string[] = [];
  for (const node of prev) {
    if (node._id !== undefined && !nextIds.has(node._id)) removed.push(node._id);
  }
  return { paragraphs, removed };
}
