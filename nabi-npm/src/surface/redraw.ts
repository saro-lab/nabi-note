import type { NabiDoc } from '../schema/index.js';
import type { NabiChange } from '../editor/index.js';

export type RedrawOp =
  | { readonly kind: 'remove'; readonly id: string }
  | { readonly kind: 'put'; readonly id: string; readonly index: number };

export function planRedraw(doc: NabiDoc, change: NabiChange): RedrawOp[] {
  const ops: RedrawOp[] = [];
  for (const id of change.removed) ops.push({ kind: 'remove', id });
  if (change.paragraphs.length === 0) return ops;

  const index = new Map<string, number>();
  doc.forEach((node, i) => {
    if (node._id !== undefined) index.set(node._id, i);
  });
  const puts: { readonly kind: 'put'; readonly id: string; readonly index: number }[] = [];
  for (const id of change.paragraphs) {
    const at = index.get(id);
    if (at !== undefined) puts.push({ kind: 'put', id, index: at });
  }
  puts.sort((a, b) => a.index - b.index);
  return [...ops, ...puts];
}
