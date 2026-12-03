import {
  runLength,
  runsOf,
  type Attrs,
  type ElementNode,
  type NabiNode,
  type Run,
  type Terminal,
} from '../schema/index.js';
import { graphemeBoundaries } from './grapheme.js';

export function sameMark(a: ElementNode, b: ElementNode): boolean {
  if (a === b) return true;
  if (a.w !== b.w) return false;
  const ka = a.a ? Object.keys(a.a) : [];
  const kb = b.a ? Object.keys(b.a) : [];
  if (ka.length !== kb.length) return false;
  return ka.every((key) => (a.a as Attrs)[key] === (b.a as Attrs)[key]);
}

export function fromRuns(runs: readonly Run[]): NabiNode[] {
  const build = (slice: readonly Run[], depth: number): NabiNode[] => {
    const out: NabiNode[] = [];
    let i = 0;
    while (i < slice.length) {
      const run = slice[i] as Run;
      const mark = run.marks[depth];
      if (mark === undefined) {
        if (run.kind === 'text') {
          const last = out[out.length - 1];
          if (typeof last === 'string') out[out.length - 1] = last + run.text;
          else if (run.text !== '') out.push(run.text);
        } else {
          out.push(run.node);
        }
        i += 1;
        continue;
      }
      let j = i;
      let sameRef = true;
      while (j < slice.length) {
        const next = (slice[j] as Run).marks[depth];
        if (next === undefined || !sameMark(next, mark)) break;
        if (next !== mark) sameRef = false;
        j += 1;
      }
      const ch = build(slice.slice(i, j), depth + 1);
      const el: ElementNode = {
        w: mark.w,
        ...(mark.a ? { a: mark.a } : {}),
        ch,
        ...(sameRef && mark._id !== undefined ? { _id: mark._id } : {}),
      };
      out.push(el);
      i = j;
    }
    return out;
  };
  return build(runs, 0);
}

export function sliceRuns(runs: readonly Run[], from: number, to: number): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const run of runs) {
    const end = at + runLength(run);
    const lo = Math.max(from, at);
    const hi = Math.min(to, end);
    if (lo < hi) {
      if (run.kind === 'text') {
        const text = run.text.slice(lo - at, hi - at);
        if (text !== '') out.push({ kind: 'text', text, marks: run.marks });
      } else {
        out.push(run);
      }
    }
    at = end;
  }
  return out;
}

export function holderRuns(holder: ElementNode, isTerminal: Terminal): Run[] {
  return runsOf(holder, isTerminal);
}

export function withChildren(holder: ElementNode, ch: readonly NabiNode[]): ElementNode {
  return {
    w: holder.w,
    ...(holder.a ? { a: holder.a } : {}),
    ch,
    ...(holder._id !== undefined ? { _id: holder._id } : {}),
  };
}

export function runGraphemeBoundaries(runs: readonly Run[]): readonly number[] {
  const out: number[] = [0];
  let offset = 0;
  let text = '';
  const flush = (): void => {
    if (text === '') return;
    for (const boundary of graphemeBoundaries(text)) {
      const absolute = offset + boundary;
      if (absolute !== out[out.length - 1]) out.push(absolute);
    }
    offset += text.length;
    text = '';
  };
  for (const run of runs) {
    if (run.kind === 'text') {
      text += run.text;
      continue;
    }
    flush();
    offset += 1;
    if (offset !== out[out.length - 1]) out.push(offset);
  }
  flush();
  return out;
}

export function stepBefore(runs: readonly Run[], offset: number): number {
  if (offset <= 0) return 0;
  const boundaries = runGraphemeBoundaries(runs);
  let before = 0;
  for (const boundary of boundaries) {
    if (boundary >= offset) return Math.max(0, offset - before);
    before = boundary;
  }
  return Math.max(0, offset - before);
}

export function stepAfter(runs: readonly Run[], offset: number): number {
  for (const boundary of runGraphemeBoundaries(runs)) {
    if (boundary > offset) return boundary - offset;
  }
  return 0;
}
