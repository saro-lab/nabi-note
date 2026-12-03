import { P, isElement, isWrapper, type ElementNode, type NabiDoc, type NabiNode } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import {
  comparePositions,
  fromRuns,
  holderLength,
  holderRuns,
  holders,
  isHolder,
  nodeAt,
  replaceAt,
  splitParagraph,
  terminalOf,
  withChildren,
  type EditEnv,
  type Position,
} from '../../doc/index.js';
import { caretAt, isCollapsed, ordered, type Selection } from '../../caret/index.js';
import type { Command, CommandOutcome } from '../../editor/index.js';
import { listFamily, unwrapItem, type InputRule, type OnKey, type Wing } from '../../wing/index.js';
import type { MdBuilder } from '../../io/index.js';
import type { LocaleText } from '../../locale/index.js';
import { BULLET, ORDERED, TASK, LIST_TYPES, emptyParagraph, outcomeOf, type Family } from './helpers.js';

function isEmptyItem(item: ElementNode): boolean {
  if (item.ch.length === 0) return true;
  if (item.ch.length !== 1) return false;
  const only = item.ch[0];
  return isElement(only) && only.w === P && only.ch.length === 0;
}

function listIn(block: NabiNode, env: EditEnv): ElementNode | null {
  if (!isElement(block) || !isWrapper(block, env)) return null;
  const inner = block.ch[0];
  return isElement(inner) && LIST_TYPES.has(inner.w) ? inner : null;
}

function indent(doc: NabiDoc, itemPath: readonly number[], focus: Position, env: EditEnv): CommandOutcome | null {
  const listPath = itemPath.slice(0, -1);
  const list = nodeAt(doc, listPath);
  const index = itemPath[itemPath.length - 1] as number;
  if (!list || index <= 0) return null;
  const items = list.ch.filter(isElement);
  const item = items[index];
  const prev = items[index - 1];
  if (!item || !prev) return null;

  const last = prev.ch[prev.ch.length - 1];
  const sub = last !== undefined ? listIn(last, env) : null;
  const nested = sub && sub.w === list.w ? sub : null;

  let prevCh: NabiNode[];
  let head: number[];
  if (nested && isElement(last)) {
    prevCh = [...prev.ch.slice(0, -1), withChildren(last, [withChildren(nested, [...nested.ch, item])])];
    head = [...listPath, index - 1, prev.ch.length - 1, 0, nested.ch.length];
  } else {
    prevCh = [...prev.ch, { w: P, ch: [{ w: list.w, ch: [item] }] }];
    head = [...listPath, index - 1, prev.ch.length, 0, 0];
  }

  const nextItems = [...items.slice(0, index - 1), withChildren(prev, prevCh), ...items.slice(index + 1)];
  const next = replaceAt(doc, listPath, [withChildren(list, nextItems)]);
  const rest = focus.path.slice(itemPath.length);
  return { doc: next, selection: caretAt({ path: [...head, ...rest], offset: focus.offset }) };
}

function outdent(doc: NabiDoc, itemPath: readonly number[], focus: Position, env: EditEnv): CommandOutcome | null {
  const listPath = itemPath.slice(0, -1);
  const wrapperPath = listPath.slice(0, -1);
  const list = nodeAt(doc, listPath);
  const wrapper = nodeAt(doc, wrapperPath);
  const index = itemPath[itemPath.length - 1] as number;
  if (!list || !wrapper || !isWrapper(wrapper, env)) return null;

  const grandPath = wrapperPath.slice(0, -1);
  const grand = grandPath.length > 0 ? nodeAt(doc, grandPath) : null;
  const outerList = grandPath.length > 1 ? nodeAt(doc, grandPath.slice(0, -1)) : null;
  const inItem = grand !== null && outerList !== null && LIST_TYPES.has(outerList.w) && outerList.ch.includes(grand);
  if (!inItem || !grand) return outcomeOf(unwrapItem(doc, itemPath, env));

  const items = list.ch.filter(isElement);
  const item = items[index];
  if (!item) return null;
  const before = items.slice(0, index);
  const after = items.slice(index + 1);

  const moved =
    after.length === 0
      ? item
      : withChildren(item, [...item.ch, { w: P, ch: [{ w: list.w, ch: after }] } as ElementNode]);

  const wrapperIndex = wrapperPath[wrapperPath.length - 1] as number;
  const keptCh =
    before.length > 0
      ? [
          ...grand.ch.slice(0, wrapperIndex),
          withChildren(wrapper, [withChildren(list, before)]),
          ...grand.ch.slice(wrapperIndex + 1),
        ]
      : [...grand.ch.slice(0, wrapperIndex), ...grand.ch.slice(wrapperIndex + 1)];
  const keptGrand = withChildren(grand, keptCh.length > 0 ? keptCh : [emptyParagraph()]);

  const next = replaceAt(doc, grandPath, [keptGrand, moved]);
  const grandIndex = grandPath[grandPath.length - 1] as number;
  const rest = focus.path.slice(itemPath.length);
  const caret: Position = { path: [...grandPath.slice(0, -1), grandIndex + 1, ...rest], offset: focus.offset };
  return { doc: next, selection: caretAt(caret) };
}

interface ItemEdge {
  readonly path: readonly number[];
  readonly blocked: boolean;
}

function joinsOnDelete(wrapper: ElementNode, env: EditEnv): boolean {
  const block = wrapper.ch[0];
  return isElement(block) && env.joinOnDelete?.has(block.w) === true && !env.isolating?.has(block.w);
}

function edgeHolderIn(root: ElementNode, env: EditEnv, dir: -1 | 1): ItemEdge | null {
  const walk = (node: ElementNode, path: readonly number[]): ItemEdge | null => {
    if (env.isolating?.has(node.w) || env.singleParagraph?.has(node.w)) return { path, blocked: true };
    if (isHolder(node, env) && (!isWrapper(node, env) || !joinsOnDelete(node, env))) {
      return { path, blocked: false };
    }
    for (let i = dir === 1 ? 0 : node.ch.length - 1; i >= 0 && i < node.ch.length; i += dir) {
      const child = node.ch[i];
      if (!isElement(child)) continue;
      const edge = walk(child, [...path, i]);
      if (edge) return edge;
    }
    return null;
  };
  return walk(root, []);
}

function selectBoundaryBlock(doc: NabiDoc, path: readonly number[], focus: Position, env: EditEnv): CommandOutcome {
  const current = nodeAt(doc, focus.path);
  const item = nodeAt(doc, focus.path.slice(0, -1));
  const next =
    current?.w === P && !isWrapper(current, env) && holderLength(current, env) === 0 && item && item.ch.length > 1
      ? replaceAt(doc, focus.path, [])
      : doc;
  return { doc: next, selection: { anchor: { path, offset: 0 }, focus: { path, offset: 1 } } };
}

function joinItems(
  doc: NabiDoc,
  listPath: readonly number[],
  index: number,
  focus: Position,
  env: EditEnv,
): CommandOutcome | null {
  const list = nodeAt(doc, listPath);
  if (!list || index <= 0) return null;
  const items = list.ch.filter(isElement);
  const item = items[index];
  const prev = items[index - 1];
  if (!item || !prev) return null;

  const edge = edgeHolderIn(prev, env, -1);
  const nextEdge = edgeHolderIn(item, env, 1);
  if (!edge || !nextEdge || edge.blocked || nextEdge.blocked) return { doc, selection: caretAt(focus) };
  const inner = edge.path;
  const target = nodeAt(doc, [...listPath, index - 1, ...inner]);
  if (!target) return null;
  if (isWrapper(target, env)) return selectBoundaryBlock(doc, [...listPath, index - 1, ...inner], focus, env);
  const sourcePath = [...listPath, index, ...nextEdge.path];
  const source = nodeAt(doc, sourcePath);
  if (source && isWrapper(source, env)) return selectBoundaryBlock(doc, sourcePath, focus, env);

  const terminal = terminalOf(env);
  const junction = holderLength(target, env);
  const head = item.ch[0];
  const rest = item.ch.slice(1);

  const joinable = head !== undefined && isElement(head) && isHolder(head, env) && !isWrapper(head, env);
  const filled = joinable
    ? withChildren(target, fromRuns([...holderRuns(target, terminal), ...holderRuns(head, terminal)]))
    : target;
  const tail = joinable ? rest : item.ch;

  let merged = replaceAt([prev], [0, ...inner], [filled])[0] as ElementNode;
  if (tail.length > 0) merged = withChildren(merged, [...merged.ch, ...tail]);

  const nextItems = [...items.slice(0, index - 1), merged, ...items.slice(index + 1)];
  const next = replaceAt(doc, listPath, [withChildren(list, nextItems)]);
  return { doc: next, selection: caretAt({ path: [...listPath, index - 1, ...inner], offset: junction }) };
}

function pullAfterList(
  doc: NabiDoc,
  listPath: readonly number[],
  itemPath: readonly number[],
  focus: Position,
  env: EditEnv,
): CommandOutcome | null {
  const wrapperPath = listPath.slice(0, -1);
  if (wrapperPath.length === 0) return null;
  const parentPath = wrapperPath.slice(0, -1);
  const at = wrapperPath[wrapperPath.length - 1] as number;
  const siblings = parentPath.length === 0 ? doc : (nodeAt(doc, parentPath)?.ch ?? []);
  const after = siblings[at + 1];
  if (after === undefined || !isElement(after)) return null;

  const item = nodeAt(doc, itemPath);
  if (!item) return null;
  const edge = edgeHolderIn(item, env, -1);
  if (!edge || edge.blocked) return { doc, selection: caretAt(focus) };
  const inner = edge.path;
  const target = nodeAt(doc, [...itemPath, ...inner]);
  if (!target) return null;
  if (isWrapper(target, env)) return selectBoundaryBlock(doc, [...itemPath, ...inner], focus, env);

  if (isWrapper(after, env)) {
    const afterPath = [...parentPath, at + 1];
    if (!joinsOnDelete(after, env)) return selectBoundaryBlock(doc, afterPath, focus, env);
    const nextEdge = edgeHolderIn(after, env, 1);
    if (!nextEdge || nextEdge.blocked) return { doc, selection: caretAt(focus) };
    const sourcePath = [...afterPath, ...nextEdge.path];
    const source = nodeAt(doc, sourcePath);
    if (source && isWrapper(source, env)) return selectBoundaryBlock(doc, sourcePath, focus, env);
  }

  const terminal = terminalOf(env);
  const junction = holderLength(target, env);
  const caret = caretAt({ path: [...itemPath, ...inner], offset: junction });

  const lump = isWrapper(after, env) ? after.ch[0] : undefined;
  if (lump !== undefined && isElement(lump) && LIST_TYPES.has(lump.w)) {
    const first = lump.ch.filter(isElement)[0];
    if (first === undefined) return null;
    const firstHead = first.ch[0];
    const joinable =
      firstHead !== undefined && isElement(firstHead) && isHolder(firstHead, env) && !isWrapper(firstHead, env);
    const filled = joinable
      ? withChildren(target, fromRuns([...holderRuns(target, terminal), ...holderRuns(firstHead, terminal)]))
      : target;
    const tail = joinable ? first.ch.slice(1) : first.ch;
    let grown = replaceAt(doc, [...itemPath, ...inner], [filled]);
    if (tail.length > 0) {
      const owner = nodeAt(grown, itemPath);
      if (owner) grown = replaceAt(grown, itemPath, [withChildren(owner, [...owner.ch, ...tail])]);
    }
    const kept = lump.ch.filter(isElement).slice(1);
    const nextDoc =
      kept.length > 0
        ? replaceAt(grown, [...parentPath, at + 1, 0], [withChildren(lump, kept)])
        : spliceSiblings(grown, parentPath, at + 1, 1);
    return { doc: nextDoc, selection: caret };
  }

  if (!isHolder(after, env) || isWrapper(after, env)) return null;
  const filled = withChildren(target, fromRuns([...holderRuns(target, terminal), ...holderRuns(after, terminal)]));
  const grown = replaceAt(doc, [...itemPath, ...inner], [filled]);
  return { doc: spliceSiblings(grown, parentPath, at + 1, 1), selection: caret };
}

function spliceSiblings(doc: NabiDoc, parentPath: readonly number[], at: number, count: number): NabiDoc {
  if (parentPath.length === 0) return [...doc.slice(0, at), ...doc.slice(at + count)];
  const parent = nodeAt(doc, parentPath);
  if (!parent) return doc;
  return replaceAt(doc, parentPath, [
    withChildren(parent, [...parent.ch.slice(0, at), ...parent.ch.slice(at + count)]),
  ]);
}

function splitItem(doc: NabiDoc, itemPath: readonly number[], focus: Position, env: EditEnv): CommandOutcome | null {
  const split = splitParagraph(doc, focus, env);
  if (split.doc === doc) return null;
  const item = nodeAt(split.doc, itemPath);
  if (!item) return null;

  const cut = split.caret.path[itemPath.length] as number;
  const head = item.ch.slice(0, cut);
  const tail = item.ch.slice(cut);

  const headEmpty =
    head.length === 0 ||
    head.every((block) => isElement(block) && isHolder(block, env) && holderLength(block, env) === 0);
  const withAttrs = (ch: readonly NabiNode[]): ElementNode => ({ w: item.w, ...(item.a ? { a: item.a } : {}), ch });
  const bare = (ch: readonly NabiNode[]): ElementNode => ({ w: item.w, ch });
  const dress = headEmpty ? bare : withAttrs;
  const dressTail = headEmpty ? withAttrs : bare;
  const next = replaceAt(split.doc, itemPath, [
    dress(head.length > 0 ? head : [emptyParagraph()]),
    dressTail(tail.length > 0 ? tail : [emptyParagraph()]),
  ]);

  const index = itemPath[itemPath.length - 1] as number;
  const rest = split.caret.path.slice(itemPath.length + 1);
  const caret: Position = {
    path: [...itemPath.slice(0, -1), index + 1, 0, ...rest],
    offset: split.caret.offset,
  };
  return { doc: next, selection: caretAt(caret) };
}

function pathOfKey(doc: NabiDoc, id: string): readonly number[] | null {
  let found: readonly number[] | null = null;
  const walk = (nodes: readonly NabiNode[], base: readonly number[]): void => {
    for (let i = 0; i < nodes.length && !found; i += 1) {
      const node = nodes[i];
      if (!isElement(node)) continue;
      const path = [...base, i];
      if (node._id === id) {
        found = path;
        return;
      }
      walk(node.ch, path);
    }
  };
  walk(doc, []);
  return found;
}

const keyAt = (doc: NabiDoc, path: readonly number[]): string | null => {
  const node = nodeAt(doc, path);
  return typeof node?._id === 'string' ? node._id : null;
};

function itemsInRange(doc: NabiDoc, sel: Selection, env: EditEnv, family: Family): string[] {
  const [start, end] = ordered(sel);
  const ids: string[] = [];
  for (const { path, node } of holders(doc, env)) {
    if (isWrapper(node, env)) continue;
    if (comparePositions({ path, offset: holderLength(node, env) }, start) < 0) continue;
    if (comparePositions({ path, offset: 0 }, end) > 0) continue;
    for (let depth = path.length - 1; depth >= 1; depth -= 1) {
      const owner = nodeAt(doc, path.slice(0, depth));
      if (!owner || owner.w !== family.item) continue;
      if (typeof owner._id === 'string' && !ids.includes(owner._id)) ids.push(owner._id);
      break;
    }
  }
  return ids;
}

function moveItems(doc: NabiDoc, sel: Selection, env: EditEnv, family: Family, back: boolean): CommandOutcome | null {
  const ids = itemsInRange(doc, sel, env, family);
  if (ids.length === 0) return null;

  const anchorKey = keyAt(doc, sel.anchor.path);
  const focusKey = keyAt(doc, sel.focus.path);

  let next = doc;
  let moved = false;
  for (const id of back ? [...ids].reverse() : ids) {
    const at = pathOfKey(next, id);
    if (!at) continue;
    const head: Position = { path: [...at, 0], offset: 0 };
    const out = back ? outdent(next, at, head, env) : indent(next, at, head, env);
    if (!out) continue;
    next = out.doc;
    moved = true;
  }
  if (!moved) return null;

  const settle = (pos: Position, key: string | null): Position => {
    const at = key === null ? null : pathOfKey(next, key);
    return at === null ? pos : { path: at, offset: pos.offset };
  };
  return { doc: next, selection: { anchor: settle(sel.anchor, anchorKey), focus: settle(sel.focus, focusKey) } };
}

function listKeys(family: Family): OnKey {
  return (intent, doc, sel, env, owner) => {
    if (intent.key === 'enter' && intent.shift) return null;
    if (owner.node.w !== family.item) return null;
    if (!isCollapsed(sel)) {
      if (intent.key !== 'tab' && intent.key !== 'shiftTab') return null;
      return moveItems(doc, sel, env, family, intent.key === 'shiftTab');
    }
    const itemPath = owner.path;
    const focus = sel.focus;
    if (focus.path.length !== itemPath.length + 1) return null;
    if (!itemPath.every((v, i) => v === focus.path[i])) return null;
    const current = nodeAt(doc, focus.path);
    if ((intent.key === 'backspace' || intent.key === 'delete') && current && isWrapper(current, env)) return null;

    switch (intent.key) {
      case 'backspace': {
        const blockIndex = focus.path[itemPath.length] as number;
        if (blockIndex !== 0 || focus.offset !== 0) return null;
        const listPath = itemPath.slice(0, -1);
        const index = itemPath[itemPath.length - 1] as number;
        return joinItems(doc, listPath, index, focus, env) ?? outdent(doc, itemPath, focus, env);
      }
      case 'delete': {
        const item = nodeAt(doc, itemPath);
        if (!item) return null;
        const edge = edgeHolderIn(item, env, -1);
        if (edge?.blocked) return null;
        const inner = edge?.path;
        const here = focus.path.slice(itemPath.length);
        if (!inner || inner.length !== here.length || !inner.every((v, i) => v === here[i])) return null;
        const holder = nodeAt(doc, focus.path);
        if (!holder || focus.offset !== holderLength(holder, env)) return null;

        const listPath = itemPath.slice(0, -1);
        const index = itemPath[itemPath.length - 1] as number;
        const list = nodeAt(doc, listPath);
        if (list && index + 1 < list.ch.filter(isElement).length)
          return joinItems(doc, listPath, index + 1, focus, env);
        return pullAfterList(doc, listPath, itemPath, focus, env);
      }
      case 'tab':
        return indent(doc, itemPath, focus, env) ?? { doc, selection: sel };
      case 'shiftTab':
        return outdent(doc, itemPath, focus, env);
      case 'enter':
        return isEmptyItem(owner.node) ? outdent(doc, itemPath, focus, env) : splitItem(doc, itemPath, focus, env);
      default:
        return null;
    }
  };
}

function toggleList(family: Family): Command {
  return (doc, sel, args, env) => {
    const [start, end] = ordered(sel);
    const a = (start.path[0] ?? 0) as number;
    const b = (end.path[0] ?? a) as number;
    const covered = doc.slice(a, b + 1);
    if (covered.length === 0) return null;
    const checked = family.list === TASK.list && args['ck'] === 1;

    const moves = new Map<string, readonly number[]>();
    const key = (path: readonly number[], depth: number): string => path.slice(0, depth).join('.');
    const remap = (pos: Position, depth: number): Position => {
      const head = moves.get(key(pos.path, depth));
      return head === undefined ? pos : { path: [...head, ...pos.path.slice(depth)], offset: pos.offset };
    };
    const settle = (next: NabiDoc, depth: number): CommandOutcome => ({
      doc: next,
      selection: { anchor: remap(sel.anchor, depth), focus: remap(sel.focus, depth) },
    });

    if (covered.every((block) => listIn(block, env)?.w === family.list)) {
      const blocks: ElementNode[] = [];
      covered.forEach((block, bi) => {
        const list = listIn(block, env) as ElementNode;
        list.ch.forEach((item, ii) => {
          if (!isElement(item)) return;
          item.ch.forEach((inner, ki) => {
            if (!isElement(inner)) return;
            moves.set(`${a + bi}.0.${ii}.${ki}`, [a + blocks.length]);
            blocks.push(inner);
          });
        });
      });
      const freed = blocks.length > 0 ? blocks : [emptyParagraph()];
      const next = [...doc.slice(0, a), ...freed, ...doc.slice(b + 1)] as NabiDoc;
      return settle(next, 4);
    }

    const items: ElementNode[] = [];
    const makeItem = (ch: readonly NabiNode[]): ElementNode =>
      checked ? { w: family.item, a: { ck: 1 }, ch } : { w: family.item, ch };

    covered.forEach((block, bi) => {
      const list = listIn(block, env);
      if (list) {
        list.ch.forEach((item, ii) => {
          if (!isElement(item)) return;
          moves.set(`${a + bi}.0.${ii}`, [a, 0, items.length]);
          items.push(makeItem(item.ch));
        });
        return;
      }
      moves.set(`${a + bi}`, [a, 0, items.length, 0]);
      items.push(makeItem([block]));
    });

    const wrapper: ElementNode = { w: P, ch: [{ w: family.list, ch: items }] };
    const next = [...doc.slice(0, a), wrapper, ...doc.slice(b + 1)] as NabiDoc;
    const deep = (pos: Position): Position => (moves.has(key(pos.path, 3)) ? remap(pos, 3) : remap(pos, 1));
    return { doc: next, selection: { anchor: deep(sel.anchor), focus: deep(sel.focus) } };
  };
}

function pathOfItem(doc: NabiDoc, id: string, item: string): readonly number[] | null {
  let found: readonly number[] | null = null;
  const walk = (nodes: readonly NabiNode[], base: readonly number[]): void => {
    nodes.forEach((node, i) => {
      if (found || !isElement(node)) return;
      const path = [...base, i];
      if (node.w === item && node._id === id) {
        found = path;
        return;
      }
      walk(node.ch, path);
    });
  };
  walk(doc, []);
  return found;
}

function itemPathAt(doc: NabiDoc, focus: Position, item: string): readonly number[] | null {
  for (let depth = focus.path.length; depth > 0; depth -= 1) {
    const path = focus.path.slice(0, depth);
    if (nodeAt(doc, path)?.w === item) return path;
  }
  return null;
}

function toggleCheck(family: Family): Command {
  return (doc, sel, args) => {
    const id = args['id'];
    const path =
      typeof id === 'string' && id !== ''
        ? pathOfItem(doc, id, family.item)
        : itemPathAt(doc, ordered(sel)[1], family.item);
    if (!path) return null;
    const item = nodeAt(doc, path);
    if (!item) return null;
    const now = item.a?.['ck'] === 1;
    const raw = args['ck'];
    const next = raw === 1 || raw === '1' ? true : raw === 0 || raw === '0' ? false : !now;
    if (next === now) return null;
    const a = { ...(item.a ?? {}) };
    if (next) a['ck'] = 1;
    else delete a['ck'];
    const rebuilt: ElementNode = {
      w: item.w,
      ...(Object.keys(a).length > 0 ? { a } : {}),
      ch: item.ch,
      ...(item._id !== undefined ? { _id: item._id } : {}),
    };
    return { doc: replaceAt(doc, path, [rebuilt]), selection: sel };
  };
}

export const CHECKBOX_HIT_EM = 2;
const FALLBACK_FONT_SIZE = 16;

const taskAttach: Wing['attach'] = ({ root, nabi }) => {
  const onClick = (event: MouseEvent): void => {
    const target = event.target as Node | null;
    if (target?.nodeType !== 1) return;
    const element = target as Element;
    const item = element.closest('li[data-nabi-checked]');
    if (!item || !root.contains(item)) return;
    const id = item.getAttribute('data-key');
    if (!id) return;
    const style = item.ownerDocument.defaultView?.getComputedStyle(item);
    const fontSize = Number.parseFloat(style?.fontSize ?? '') || FALLBACK_FONT_SIZE;
    const band = CHECKBOX_HIT_EM * fontSize;
    const rect = item.getBoundingClientRect();
    const hit = style?.direction === 'rtl' ? event.clientX >= rect.right - band : event.clientX <= rect.left + band;
    if (!hit) return;
    event.preventDefault();
    nabi.applyCommand('toggleCheck', { id });
  };
  root.addEventListener('click', onClick as EventListener);
  return () => root.removeEventListener('click', onClick as EventListener);
};

const LIST_CSS = `
.nabi-content :where(ul) { list-style: disc outside; }
.nabi-content :where(ul ul) { list-style: circle outside; }
.nabi-content :where(ul ul ul) { list-style: square outside; }
.nabi-content :where(ol) { list-style: decimal outside; }
.nabi-content :where(ol ol) { list-style: lower-alpha outside; }
.nabi-content :where(ol ol ol) { list-style: lower-roman outside; }

.nabi-content :where(ul, ol) { margin: 0 0.65em; padding-inline-start: 1.6em; }
.nabi-content li :where(ul, ol) { margin-block-end: 0; }
.nabi-content li { margin-block:.15em; }
.nabi-content li > p { margin: 0; }

.nabi-content ul[data-nabi-list="task"] { list-style: none; padding-inline-start: 0; }
.nabi-content ul[data-nabi-list="task"] > li { position: relative; padding-inline-start: 2em; }
.nabi-content ul[data-nabi-list="task"] > li::before {
  content: ""; position: absolute; inset-inline-start: 0; inset-block-start:.25em;
  inline-size: 1em; block-size: 1em; box-sizing: border-box;
  border: none; border-radius: var(--nabi-radius-xs);
  background: color-mix(in srgb, var(--nabi-line) 60%, transparent);
  cursor: pointer;
}
.nabi-content ul[data-nabi-list="task"] > li[data-nabi-checked="true"]::before {
  background: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20vector-effect%3D%22non-scaling-stroke%22%20d%3D%22M1%201l14%2014M15%201l-14%2014%22%2F%3E%3C%2Fsvg%3E") center / 75% no-repeat, var(--nabi-accent);
}
.nabi-content ul[data-nabi-list="task"] > li[data-nabi-checked="true"] {
  color: var(--nabi-muted); text-decoration: line-through;
}
`;

const BULLET_ICON = 'list-bullet';
const ORDERED_ICON = 'list-ordered';
const TASK_ICON = 'list-task';

const BULLET_NAME: LocaleText = {
  ko: '글머리 목록',
  en: 'Bullet list',
  ja: '箇条書き',
  zh: '项目符号列表',
  de: 'Aufzählung',
  fr: 'Liste à puces',
  es: 'Lista con viñetas',
  pt: 'Lista com marcadores',
  ru: 'Маркированный список',
  ar: 'قائمة نقطية',
  hi: 'बुलेट सूची',
  bn: 'বুলেট তালিকা',
  ur: 'بلٹ فہرست',
  id: 'Daftar berpoin',
};
const ORDERED_NAME: LocaleText = {
  ko: '번호 목록',
  en: 'Numbered list',
  ja: '番号付きリスト',
  zh: '编号列表',
  de: 'Nummerierte Liste',
  fr: 'Liste numérotée',
  es: 'Lista numerada',
  pt: 'Lista numerada',
  ru: 'Нумерованный список',
  ar: 'قائمة مرقمة',
  hi: 'क्रमांकित सूची',
  bn: 'সংখ্যাযুক্ত তালিকা',
  ur: 'نمبر شدہ فہرست',
  id: 'Daftar bernomor',
};
const TASK_NAME: LocaleText = {
  ko: '체크리스트',
  en: 'Checklist',
  ja: 'チェックリスト',
  zh: '任务列表',
  de: 'Checkliste',
  fr: 'Liste de tâches',
  es: 'Lista de tareas',
  pt: 'Lista de tarefas',
  ru: 'Список задач',
  ar: 'قائمة المهام',
  hi: 'चेकलिस्ट',
  bn: 'চেকলিস্ট',
  ur: 'چیک لسٹ',
  id: 'Daftar tugas',
};

const MD_MARKER: Readonly<Record<string, (node: ElementNode) => string>> = {
  li: () => '- ',
  oli: () => '1. ',
  tli: (node) => (node.a?.['ck'] === 1 ? '- [x] ' : '- [ ] '),
};

const MD_PAD: Readonly<Record<string, string>> = { li: '  ', oli: '   ', tli: '  ' };

const itemMd = (item: string): MdBuilder => {
  const marker = MD_MARKER[item] as (node: ElementNode) => string;
  const pad = MD_PAD[item] as string;
  return (node, ctx) => {
    const lines = ctx.children('\n', pad).split('\n');
    lines[0] = marker(node) + (lines[0] as string).slice(pad.length);
    return lines.join('\n');
  };
};

const listMd: MdBuilder = (_node, ctx) => ctx.children('\n');

const orderedMd: MdBuilder = (_node, ctx) => {
  let at = 0;
  return ctx
    .children('\n')
    .split('\n')
    .map((line) => (line.startsWith('1. ') ? `${(at += 1)}. ${line.slice(3)}` : line))
    .join('\n');
};

function listWing(
  family: Family,
  command: string,
  rules: readonly InputRule[],
  icon: string,
  label: LocaleText,
  itemDecl?: { boolAttrs: string[] },
  extra?: Partial<Wing>,
): Wing {
  return {
    ...listFamily({
      w: family.list,
      item: family.item,
      ...(itemDecl ? { itemDecl } : {}),
      onKey: listKeys(family),
      inputRules: rules,
      button: {
        group: 'list',
        icon: icon,
        label,
        action: { kind: 'command', command },
      },
      styles: LIST_CSS,
    }),
    basic: true,
    toMd: family.list === ORDERED.list ? orderedMd : listMd,
    partMd: { [family.item]: itemMd(family.item) },
    commands: { [command]: toggleList(family) },
    ...(extra ?? {}),
  };
}

export const bulletListWing: Wing = listWing(
  BULLET,
  'toggleBulletList',
  [{ trigger: 'space', pattern: /^-$/, run: () => ({ name: 'toggleBulletList' }) }],
  BULLET_ICON,
  BULLET_NAME,
);

export const orderedListWing: Wing = listWing(
  ORDERED,
  'toggleOrderedList',
  [{ trigger: 'space', pattern: /^\d{1,9}\.$/, run: () => ({ name: 'toggleOrderedList' }) }],
  ORDERED_ICON,
  ORDERED_NAME,
);

export const taskListWing: Wing = listWing(
  TASK,
  'toggleTaskList',
  [
    {
      trigger: 'space',
      pattern: /^\[( |x|X)\]$/,
      run: (m) => ({
        name: 'toggleTaskList',
        args: m[1]?.toLowerCase() === 'x' ? { ck: 1 } : {},
      }),
    },
  ],
  TASK_ICON,
  TASK_NAME,
  { boolAttrs: ['ck'] },
  {
    commands: { toggleTaskList: toggleList(TASK), toggleCheck: toggleCheck(TASK) },
    attach: taskAttach,
  },
);

export const listWings: readonly Wing[] = [bulletListWing, orderedListWing, taskListWing];

$markBuiltinAttrOwner(bulletListWing, ['ul', 'li']);
$markBuiltinAttrOwner(orderedListWing, ['ol', 'oli']);
$markBuiltinAttrOwner(taskListWing, ['tl', 'tli']);
