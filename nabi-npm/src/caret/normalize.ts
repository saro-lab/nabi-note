import { isWrapper, marksBefore, type ElementNode, type NabiDoc } from '../schema/index.js';
import { nodeAt, terminalOf, type EditEnv, type Position } from '../doc/index.js';

export function marksAt(doc: NabiDoc, pos: Position, env: EditEnv): readonly ElementNode[] {
  const holder = nodeAt(doc, pos.path);
  if (!holder) return [];
  if (isWrapper(holder, env)) return [];
  return marksBefore(holder, pos.offset, terminalOf(env));
}
