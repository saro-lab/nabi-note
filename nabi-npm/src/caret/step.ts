import { isElement, isWrapper, runsOf, type NabiDoc, type NabiNode } from '../schema/index.js';
import {
  holderLength,
  isHolder,
  nodeAt,
  stepAfter,
  stepBefore,
  terminalOf,
  type EditEnv,
  type Position,
} from '../doc/index.js';

interface Stop {
  readonly t: 'h' | 'w0' | 'w1';
  readonly path: readonly number[];
}

function collectStops(doc: NabiDoc, env: EditEnv): Stop[] {
  const out: Stop[] = [];
  const walk = (nodes: readonly NabiNode[], base: readonly number[]): void => {
    nodes.forEach((node, i) => {
      if (!isElement(node)) return;
      const path = [...base, i];
      const kids = node.ch;
      if (isWrapper(node, env)) {
        out.push({ t: 'w0', path });
        walk(kids, path);
        out.push({ t: 'w1', path });
        return;
      }
      if (isHolder(node, env)) {
        out.push({ t: 'h', path });
        return;
      }
      walk(kids, path);
    });
  };
  walk(doc, []);
  return out;
}

function samePath(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function stopIndexOf(stops: readonly Stop[], doc: NabiDoc, pos: Position, env: EditEnv): number {
  const holder = nodeAt(doc, pos.path);
  if (!holder) return -1;
  const wrapped = isWrapper(holder, env);
  const want: Stop['t'] = wrapped ? (pos.offset <= 0 ? 'w0' : 'w1') : 'h';
  return stops.findIndex((stop) => stop.t === want && samePath(stop.path, pos.path));
}

function enterStop(stop: Stop, doc: NabiDoc, env: EditEnv, fromBehind: boolean): Position {
  if (stop.t === 'w0') return { path: stop.path, offset: 0 };
  if (stop.t === 'w1') return { path: stop.path, offset: 1 };
  const holder = nodeAt(doc, stop.path);
  const len = holder ? holderLength(holder, env) : 0;
  return { path: stop.path, offset: fromBehind ? len : 0 };
}

export function stepForward(doc: NabiDoc, pos: Position, env: EditEnv): Position {
  const holder = nodeAt(doc, pos.path);
  if (!holder) return pos;
  if (!isWrapper(holder, env)) {
    const len = holderLength(holder, env);
    if (pos.offset < len) {
      const step = stepAfter(runsOf(holder, terminalOf(env)), pos.offset);
      return { path: pos.path, offset: pos.offset + step };
    }
  }
  const stops = collectStops(doc, env);
  const at = stopIndexOf(stops, doc, pos, env);
  if (at < 0) return pos;
  const next = stops[at + 1];
  if (next === undefined) return pos;
  return enterStop(next, doc, env, false);
}

export function stepBackward(doc: NabiDoc, pos: Position, env: EditEnv): Position {
  const holder = nodeAt(doc, pos.path);
  if (!holder) return pos;
  if (!isWrapper(holder, env) && pos.offset > 0) {
    const step = stepBefore(runsOf(holder, terminalOf(env)), pos.offset);
    return { path: pos.path, offset: pos.offset - step };
  }
  const stops = collectStops(doc, env);
  const at = stopIndexOf(stops, doc, pos, env);
  if (at <= 0) return pos;
  const prev = stops[at - 1] as Stop;
  return enterStop(prev, doc, env, true);
}

export function docStart(doc: NabiDoc, env: EditEnv): Position | null {
  const first = collectStops(doc, env)[0];
  return first === undefined ? null : enterStop(first, doc, env, false);
}

export function docEnd(doc: NabiDoc, env: EditEnv): Position | null {
  const stops = collectStops(doc, env);
  const last = stops[stops.length - 1];
  return last === undefined ? null : enterStop(last, doc, env, true);
}
