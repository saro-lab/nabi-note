import { isWrapper, type NabiDoc, type SchemaEnv } from '../schema/index.js';
import {
  comparePositions,
  holderRuns,
  isHolder,
  nodeAt,
  positionExists,
  runGraphemeBoundaries,
  terminalOf,
  type Position,
} from '../doc/index.js';
import { snapGraphemeOffset } from '../doc/grapheme.js';

export interface Selection {
  readonly anchor: Position;
  readonly focus: Position;
}

export function caretAt(pos: Position): Selection {
  return { anchor: pos, focus: pos };
}

export function isCollapsed(sel: Selection): boolean {
  return samePosition(sel.anchor, sel.focus);
}

export function samePosition(a: Position, b: Position): boolean {
  if (a.offset !== b.offset || a.path.length !== b.path.length) return false;
  return a.path.every((v, i) => v === b.path[i]);
}

export function sameSelection(a: Selection | null, b: Selection | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return samePosition(a.anchor, b.anchor) && samePosition(a.focus, b.focus);
}

export function ordered(sel: Selection): readonly [Position, Position] {
  return comparePositions(sel.anchor, sel.focus) <= 0 ? [sel.anchor, sel.focus] : [sel.focus, sel.anchor];
}

export function selectionExists(doc: NabiDoc, sel: Selection, env: SchemaEnv): boolean {
  return positionExists(doc, sel.anchor, env) && positionExists(doc, sel.focus, env);
}

function snapPosition(
  doc: NabiDoc,
  pos: Position,
  env: SchemaEnv,
  bias: 'backward' | 'forward' | 'nearest',
): Position | null {
  if (!positionExists(doc, pos, env)) return null;
  const holder = nodeAt(doc, pos.path);
  if (!holder || !isHolder(holder, env) || isWrapper(holder, env)) return pos;
  const boundaries = runGraphemeBoundaries(holderRuns(holder, terminalOf(env)));
  const offset = snapGraphemeOffset(boundaries, pos.offset, bias);
  return offset === pos.offset ? pos : { path: pos.path, offset };
}

export function normalizeSelection(doc: NabiDoc, sel: Selection, env: SchemaEnv): Selection | null {
  if (!selectionExists(doc, sel, env)) return null;
  if (samePosition(sel.anchor, sel.focus)) {
    const position = snapPosition(doc, sel.focus, env, 'nearest');
    return position ? { anchor: position, focus: position } : null;
  }
  const forward = comparePositions(sel.anchor, sel.focus) <= 0;
  const anchor = snapPosition(doc, sel.anchor, env, forward ? 'backward' : 'forward');
  const focus = snapPosition(doc, sel.focus, env, forward ? 'forward' : 'backward');
  return anchor && focus ? { anchor, focus } : null;
}

export function isObjectSelection(doc: NabiDoc, sel: Selection, env: SchemaEnv): boolean {
  if (sel.anchor.path.length !== sel.focus.path.length) return false;
  if (!sel.anchor.path.every((v, i) => v === sel.focus.path[i])) return false;
  const [start, end] = ordered(sel);
  if (start.offset !== 0 || end.offset !== 1) return false;
  const holder = nodeAt(doc, sel.anchor.path);
  return holder !== null && isWrapper(holder, env);
}

export function selectObject(path: readonly number[]): Selection {
  return { anchor: { path, offset: 0 }, focus: { path, offset: 1 } };
}
