import { runsOf, type ElementNode, type Terminal } from '../schema/index.js';

export function holderTextOf(holder: ElementNode, terminal: Terminal): string {
  let out = '';
  for (const run of runsOf(holder, terminal)) out += run.kind === 'text' ? run.text : '\n';
  return out;
}

export interface TextChange {
  readonly start: number;
  readonly removedEnd: number;
  readonly inserted: string;
}

export function diffPlain(before: string, after: string): TextChange | null {
  if (before === after) return null;
  const max = Math.min(before.length, after.length);
  let p = 0;
  while (p < max && before[p] === after[p]) p += 1;
  let s = 0;
  while (s < max - p && before[before.length - 1 - s] === after[after.length - 1 - s]) s += 1;
  return { start: p, removedEnd: before.length - s, inserted: after.slice(p, after.length - s) };
}
