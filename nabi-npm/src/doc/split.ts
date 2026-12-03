import { P, isWrapper, type Attrs, type AttrValue, type ElementNode, type NabiDoc } from '../schema/index.js';
import { insertLine } from './insert.js';
import {
  holderLength,
  nodeAt,
  replaceAt,
  terminalOf,
  type EditEnv,
  type EditResult,
  type Position,
} from './position.js';
import { fromRuns, holderRuns, sliceRuns } from './runs-edit.js';

export function paragraphBeside(doc: NabiDoc, edge: Position, env: EditEnv): EditResult | null {
  const wrapper = nodeAt(doc, edge.path);
  if (!wrapper || !isWrapper(wrapper, env)) return null;
  const parent = edge.path.slice(0, -1);
  const index = edge.path[edge.path.length - 1] as number;
  const before = edge.offset === 0;
  const path = [...parent, index + (before ? -1 : 1)];
  const adjacent = nodeAt(doc, path);
  if (adjacent?.w === P && !isWrapper(adjacent, env)) {
    return { doc, caret: { path, offset: before ? holderLength(adjacent, env) : 0 } };
  }
  const container = nodeAt(doc, parent);
  if (container && env.singleParagraph?.has(container.w)) return null;
  return splitParagraph(doc, edge, env);
}

function splitAttrs(a: Attrs | undefined, keepDc: boolean, hasText: boolean): Attrs | undefined {
  if (!a) return undefined;
  const out: Record<string, AttrValue> = {};
  if (hasText && a['h'] !== undefined) out['h'] = a['h'];
  if (a['a'] !== undefined) out['a'] = a['a'];
  if (a['small'] === 1) out['small'] = 1;
  if (keepDc && a['dc'] !== undefined) out['dc'] = a['dc'];
  return Object.keys(out).length > 0 ? out : undefined;
}

export function splitParagraph(doc: NabiDoc, pos: Position, env: EditEnv): EditResult {
  const holder = nodeAt(doc, pos.path);
  if (!holder) return { doc, caret: pos };

  if (isWrapper(holder, env)) {
    const fresh: ElementNode = { w: P, ch: [] };
    const before = pos.offset === 0;
    const next = replaceAt(doc, pos.path, before ? [fresh, holder] : [holder, fresh]);
    const parent = pos.path.slice(0, -1);
    const index = pos.path[pos.path.length - 1] as number;
    return { doc: next, caret: { path: before ? pos.path : [...parent, index + 1], offset: 0 } };
  }

  if (env.inlineHolders.has(holder.w)) return insertLine(doc, pos, env);
  const parentNode = pos.path.length > 1 ? nodeAt(doc, pos.path.slice(0, -1)) : null;
  if (parentNode && env.singleParagraph?.has(parentNode.w)) return insertLine(doc, pos, env);

  const terminal = terminalOf(env);
  const runs = holderRuns(holder, terminal);
  const headRuns = sliceRuns(runs, 0, pos.offset);
  const tailRuns = sliceRuns(runs, pos.offset, Number.MAX_SAFE_INTEGER);
  const headKeepsDc = pos.offset > 0;

  const headAttrs = splitAttrs(holder.a, headKeepsDc, headRuns.length > 0);
  const head: ElementNode = {
    w: holder.w,
    ...(headAttrs ? { a: headAttrs } : {}),
    ch: fromRuns(headRuns),
    ...(holder._id !== undefined ? { _id: holder._id } : {}),
  };
  const tailAttrs = splitAttrs(holder.a, !headKeepsDc, tailRuns.length > 0);
  const tail: ElementNode = {
    w: P,
    ...(tailAttrs ? { a: tailAttrs } : {}),
    ch: fromRuns(tailRuns),
  };

  const next = replaceAt(doc, pos.path, [head, tail]);
  const parent = pos.path.slice(0, -1);
  const index = pos.path[pos.path.length - 1] as number;
  return { doc: next, caret: { path: [...parent, index + 1], offset: 0 } };
}
