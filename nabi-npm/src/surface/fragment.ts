import {
  BR,
  P,
  cocoon,
  isElement,
  isInlineTerminal,
  isWrapper,
  runsOf,
  type ElementNode,
  type NabiDoc,
  type NabiNode,
  type SchemaEnv,
} from '../schema/index.js';
import {
  fromRuns,
  holderLength,
  holders,
  isHolder,
  isolationPath,
  nodeAt,
  replaceAt,
  sliceRuns,
  splitParagraph,
  terminalOf,
  withChildren,
  type Position,
} from '../doc/index.js';
import { caretAt, isCollapsed, type Selection } from '../caret/index.js';
import { insertLump } from '../wing/index.js';
import { singleLumpOf } from '../html/index.js';
import type { Command } from '../editor/index.js';

function caretAfter(doc: NabiDoc, lastTop: number, env: SchemaEnv, endAtFragment = false): Position {
  const all = holders(doc, env);
  if (endAtFragment) {
    for (let index = all.length - 1; index >= 0; index -= 1) {
      const last = all[index]!;
      if (last.path[0] === lastTop) return { path: last.path, offset: holderLength(last.node, env) };
    }
  }
  for (const holder of all) {
    if ((holder.path[0] as number) > lastTop) return { path: holder.path, offset: 0 };
  }
  const last = all[all.length - 1];
  return last ? { path: last.path, offset: holderLength(last.node, env) } : { path: [0], offset: 0 };
}

function pressToInline(fragment: readonly ElementNode[], env: SchemaEnv): NabiNode[] {
  const inlineOf = (nodes: readonly NabiNode[]): NabiNode[] => {
    const inline: NabiNode[] = [];
    for (const node of nodes) {
      if (typeof node === 'string') {
        if (node !== '') inline.push(node);
        continue;
      }
      if (!isElement(node)) continue;
      if (node.w === BR) inline.push({ w: BR, ch: [] });
      else if (isInlineTerminal(node.w, env)) inline.push(node);
      else if (
        !env.lumps.has(node.w) &&
        !env.blockHolders.has(node.w) &&
        !env.inlineHolders.has(node.w) &&
        node.ch.length > 0
      ) {
        inline.push(node);
      }
    }
    return inline;
  };
  const linesOf = (node: NabiNode): NabiNode[][] => {
    if (typeof node === 'string') return node === '' ? [] : [[node]];
    if (!isElement(node)) return [];
    if (node.w === P) {
      if (isWrapper(node, env)) return node.ch.flatMap(linesOf);
      return [inlineOf(node.ch)];
    }
    if (env.inlineHolders.has(node.w)) return [inlineOf(node.ch)];
    if (env.blockHolders.has(node.w)) return node.ch.flatMap(linesOf);
    if (isInlineTerminal(node.w, env)) return [[node]];
    if (env.lumps.has(node.w) || node.ch.length === 0) return [];
    return [[node]];
  };
  const lines = fragment.flatMap(linesOf);
  const out: NabiNode[] = [];
  lines.forEach((line, index) => {
    if (index > 0) out.push({ w: BR, ch: [] });
    out.push(...line);
  });
  return out;
}

function spliceInline(
  doc: NabiDoc,
  focus: Position,
  holder: ElementNode,
  fragment: readonly ElementNode[],
  env: SchemaEnv,
): { doc: NabiDoc; selection: Selection } | null {
  const inline = pressToInline(fragment, env);
  if (inline.length === 0) return null;
  const terminal = terminalOf(env);
  const runs = runsOf(holder, terminal);
  const length = holderLength(holder, env);
  const at = Math.max(0, Math.min(focus.offset, length));
  let middle = runsOf({ w: P, ch: inline }, terminal);
  if (holder.w === 'code') {
    middle = middle.filter((run) => run.kind === 'text' || run.node.w === BR).map((run) => ({ ...run, marks: [] }));
  }
  if (middle.length === 0) return null;
  const next = fromRuns([...sliceRuns(runs, 0, at), ...middle, ...sliceRuns(runs, at, length)]);
  const grown = middle.reduce((total, run) => total + (run.kind === 'text' ? run.text.length : 1), 0);
  return {
    doc: replaceAt(doc, focus.path, [withChildren(holder, next)]),
    selection: caretAt({ path: focus.path, offset: at + grown }),
  };
}

function inlineFragment(fragment: readonly ElementNode[], env: SchemaEnv): boolean {
  if (fragment.length !== 1) return false;
  const only = fragment[0];
  return only !== undefined && only.w === P && only.a === undefined && !isWrapper(only, env);
}

export function insertFragmentOp(fragment: readonly ElementNode[], endAtFragment = false): Command {
  const insert: Command = (doc, sel, _args, env) => {
    if (fragment.length === 0 || !isCollapsed(sel)) return null;
    const focus = sel.focus;
    const holder = nodeAt(doc, focus.path);
    if (!holder) return null;
    if (holder.w === 'code') return spliceInline(doc, focus, holder, fragment, env);

    if (focus.path.length > 1 && holder.w === P) {
      const parentPath = focus.path.slice(0, -1);
      const parent = nodeAt(doc, parentPath);
      if (!parent || !parent.ch.every(isElement)) return null;
      const local = caretAt({ path: focus.path.slice(-1), offset: focus.offset });
      const result = insert(parent.ch as NabiDoc, local, _args, env);
      if (!result) return null;
      const global = (at: Position): Position => ({ path: [...parentPath, ...at.path], offset: at.offset });
      return {
        ...result,
        doc: replaceAt(doc, parentPath, [{ ...parent, ch: result.doc }]),
        selection: { anchor: global(result.selection.anchor), focus: global(result.selection.focus) },
      };
    }

    const lump = singleLumpOf(fragment, env);
    if (lump) {
      const dress = fragment[0]?.a;
      const r = insertLump(doc, focus, lump, env, dress);
      const placed = nodeAt(r.doc, r.caret.path);
      const next =
        dress !== undefined && placed !== null && isWrapper(placed, env) && placed.a !== dress
          ? replaceAt(r.doc, r.caret.path, [{ ...placed, a: dress }])
          : r.doc;
      return { doc: next, selection: caretAt(r.caret) };
    }

    const top = focus.path[0] as number;
    const topNode = doc[top];
    if (topNode === undefined) return null;

    if (topNode.w === P && topNode.ch.length === 0) {
      const next = [...doc.slice(0, top), ...fragment, ...doc.slice(top + 1)] as NabiDoc;
      return { doc: next, selection: caretAt(caretAfter(next, top + fragment.length - 1, env, endAtFragment)) };
    }

    if (inlineFragment(fragment, env) && isHolder(holder, env) && !isWrapper(holder, env)) {
      const spliced = spliceInline(doc, focus, holder, fragment, env);
      if (spliced) return spliced;
    }

    if (focus.path.length === 1 && topNode.w === P && topNode.ch.length > 0 && !isWrapper(topNode, env)) {
      const split = splitParagraph(doc, focus, env);
      const at = split.caret.path[0] as number;
      const next = [...split.doc.slice(0, at), ...fragment, ...split.doc.slice(at)] as NabiDoc;
      const tail: Position = {
        path: [at + fragment.length, ...split.caret.path.slice(1)],
        offset: split.caret.offset,
      };
      return { doc: next, selection: caretAt(tail) };
    }

    if (focus.path.length > 1 && env.inlineHolders.has(holder.w)) {
      return spliceInline(doc, focus, holder, fragment, env);
    }

    const before = focus.path.length === 1 && focus.offset <= 0;
    const at = before ? top : top + 1;
    const next = [...doc.slice(0, at), ...fragment, ...doc.slice(at)] as NabiDoc;
    return { doc: next, selection: caretAt(caretAfter(next, at + fragment.length - 1, env, endAtFragment)) };
  };
  return (doc, selection, args, env) => {
    const path = isolationPath(doc, selection.focus.path, env);
    const owner = path ? nodeAt(doc, path) : null;
    if (!path || !owner || !env.isolating?.has(owner.w)) return insert(doc, selection, args, env);
    if (!isCollapsed(selection) || !owner.ch.every(isElement)) return null;
    const repaired = cocoon([{ ...owner, ch: fragment }], env)[0];
    if (!repaired || repaired.w !== owner.w || !repaired.ch.every(isElement)) return null;
    const local = caretAt({ path: selection.focus.path.slice(path.length), offset: selection.focus.offset });
    const result = insertFragmentOp(repaired.ch as readonly ElementNode[], endAtFragment)(
      owner.ch as NabiDoc,
      local,
      args,
      env,
    );
    if (!result) return null;
    const global = (at: Position): Position => ({ path: [...path, ...at.path], offset: at.offset });
    return {
      ...result,
      doc: replaceAt(doc, path, [{ ...owner, ch: result.doc }]),
      selection: { anchor: global(result.selection.anchor), focus: global(result.selection.focus) },
    };
  };
}
