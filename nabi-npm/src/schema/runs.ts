import { BR } from './reserved.js';
import { isElement, type ElementNode, type NabiNode } from './types.js';

export type Terminal = (w: string) => boolean;
const brOnly: Terminal = (w) => w === BR;

export interface TextRun {
  readonly kind: 'text';
  readonly text: string;
  readonly marks: readonly ElementNode[];
}

export interface NodeRun {
  readonly kind: 'node';
  readonly node: ElementNode;
  readonly marks: readonly ElementNode[];
}

export type Run = TextRun | NodeRun;

export function runsOf(holder: ElementNode, isTerminal: Terminal = brOnly): Run[] {
  const out: Run[] = [];
  const walk = (nodes: readonly NabiNode[], marks: readonly ElementNode[]): void => {
    for (const node of nodes) {
      if (!isElement(node)) {
        if (node === '') continue;
        const last = out[out.length - 1];
        if (last !== undefined && last.kind === 'text' && last.marks === marks) {
          out[out.length - 1] = { kind: 'text', text: last.text + node, marks };
          continue;
        }
        out.push({ kind: 'text', text: node, marks });
        continue;
      }
      if (isTerminal(node.w)) {
        out.push({ kind: 'node', node, marks });
        continue;
      }
      walk(node.ch, [...marks, node]);
    }
  };
  walk(holder.ch, []);
  return out;
}

export function runLength(run: Run): number {
  return run.kind === 'text' ? run.text.length : 1;
}

export function lengthOf(holder: ElementNode, isTerminal: Terminal = brOnly): number {
  let total = 0;
  for (const run of runsOf(holder, isTerminal)) total += runLength(run);
  return total;
}

export function marksBefore(
  holder: ElementNode,
  offset: number,
  isTerminal: Terminal = brOnly,
): readonly ElementNode[] {
  if (offset <= 0) return [];
  let at = 0;
  for (const run of runsOf(holder, isTerminal)) {
    const end = at + runLength(run);
    if (offset <= end) return run.marks;
    at = end;
  }
  return [];
}
