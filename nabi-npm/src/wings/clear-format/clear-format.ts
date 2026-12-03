import { P, isWrapper, runsOf, type Attrs, type ElementNode, type NabiDoc, type Run } from '../../schema/index.js';
import {
  comparePositions,
  fromRuns,
  holderLength,
  holders,
  nodeAt,
  replaceAt,
  sameMark,
  sliceRuns,
  terminalOf,
  withChildren,
  type EditEnv,
  type Position,
} from '../../doc/index.js';
import { isCollapsed, ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import type { Wing } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';

const CLEAR_NAME: LocaleText = {
  ko: '서식 지우기',
  en: 'Clear formatting',
  ja: '書式をクリア',
  zh: '清除格式',
  de: 'Formatierung löschen',
  fr: 'Effacer la mise en forme',
  es: 'Borrar formato',
  pt: 'Limpar formatação',
  ru: 'Очистить форматирование',
  ar: 'مسح التنسيق',
  hi: 'फ़ॉर्मैटिंग हटाएँ',
  bn: 'ফরম্যাটিং মুছুন',
  ur: 'فارمیٹنگ ہٹائیں',
  id: 'Hapus format',
};

const CLEAR_ICON = 'clear-format-clear';

export const CLEARED_MARKS: readonly string[] = ['b', 'i', 'u', 's', 'sub', 'sup', 'hl', 'tc', 'fs', 'tf', 'a'];

export const CLEARED_ATTRS: readonly string[] = ['h', 'a', 'dc', 'small'];

function strippable(mark: ElementNode, env: EditEnv): boolean {
  if (!env.clearableMarks?.has(mark.w)) return false;
  return !(mark.w === 'a' && mark.a?.['file'] !== undefined);
}

function withoutAttrs(node: ElementNode, wrapper: boolean, env: EditEnv): ElementNode {
  const a = node.a;
  if (!a) return node;
  const kept: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(a)) {
    const drop = env.clearableAttrs?.has(key) === true && !(wrapper && key === 'a');
    if (!drop) kept[key] = value;
  }
  if (Object.keys(kept).length === Object.keys(a).length) return node;
  const next: Attrs | undefined = Object.keys(kept).length > 0 ? kept : undefined;
  return {
    w: node.w,
    ...(next ? { a: next } : {}),
    ch: node.ch,
    ...(node._id !== undefined ? { _id: node._id } : {}),
  };
}

function strippedHolder(holder: ElementNode, from: number, to: number, env: EditEnv): ElementNode {
  const runs = runsOf(holder, terminalOf(env));
  const inside = sliceRuns(runs, from, to);
  if (!inside.some((run) => run.marks.some((mark) => strippable(mark, env)))) return holder;
  const peeled = inside.map((run): Run =>
    run.kind === 'text'
      ? { kind: 'text', text: run.text, marks: run.marks.filter((mark) => !strippable(mark, env)) }
      : { kind: 'node', node: run.node, marks: run.marks.filter((mark) => !strippable(mark, env)) },
  );
  return withChildren(
    holder,
    fromRuns([...sliceRuns(runs, 0, from), ...peeled, ...sliceRuns(runs, to, Number.MAX_SAFE_INTEGER)]),
  );
}

function clearRange(doc: NabiDoc, start: Position, end: Position, env: EditEnv): NabiDoc {
  let next = doc;
  for (const { path } of holders(doc, env)) {
    const node = nodeAt(next, path);
    if (!node) continue;
    const wrapper = isWrapper(node, env);
    const length = holderLength(node, env);
    if (comparePositions({ path, offset: length }, start) < 0) continue;
    if (comparePositions({ path, offset: 0 }, end) > 0) continue;

    let rebuilt = node;
    if (!wrapper) {
      const samePathAs = (p: Position): boolean =>
        p.path.length === path.length && p.path.every((v, i) => v === path[i]);
      const from = samePathAs(start) ? start.offset : 0;
      const to = samePathAs(end) ? end.offset : length;
      if (from < to) rebuilt = strippedHolder(rebuilt, from, to, env);
    }
    if (rebuilt.w === P) rebuilt = withoutAttrs(rebuilt, wrapper, env);
    if (rebuilt !== node) next = replaceAt(next, path, [rebuilt]);
  }
  return next;
}

function clearAtCaret(doc: NabiDoc, caret: Position, env: EditEnv): NabiDoc {
  const holder = nodeAt(doc, caret.path);
  if (!holder) return doc;
  if (!isWrapper(holder, env)) {
    const runs = runsOf(holder, terminalOf(env));
    let acc = 0;
    let at = -1;
    for (let i = 0; i < runs.length; i += 1) {
      const run = runs[i] as Run;
      const size = run.kind === 'text' ? run.text.length : 1;
      if (caret.offset > acc && caret.offset <= acc + size) at = i;
      acc += size;
    }
    const target = at === -1 ? undefined : [...(runs[at] as Run).marks].reverse().find((mark) => strippable(mark, env));
    if (target) {
      let lo = at;
      let hi = at;
      while (lo > 0 && (runs[lo - 1] as Run).marks.some((mark) => sameMark(mark, target))) lo -= 1;
      while (hi + 1 < runs.length && (runs[hi + 1] as Run).marks.some((mark) => sameMark(mark, target))) hi += 1;
      const peeled = runs.map((run, i): Run =>
        i < lo || i > hi
          ? run
          : run.kind === 'text'
            ? { kind: 'text', text: run.text, marks: run.marks.filter((mark) => !sameMark(mark, target)) }
            : { kind: 'node', node: run.node, marks: run.marks.filter((mark) => !sameMark(mark, target)) },
      );
      return replaceAt(doc, caret.path, [withChildren(holder, fromRuns(peeled))]);
    }
  }
  if (holder.w !== P) return doc;
  const bare = withoutAttrs(holder, isWrapper(holder, env), env);
  return bare === holder ? doc : replaceAt(doc, caret.path, [bare]);
}

const clearFormat: Command = (doc, sel, _args, env) => {
  if (isCollapsed(sel)) {
    const next = clearAtCaret(doc, sel.focus, env);
    return next === doc ? null : { doc: next, selection: sel };
  }
  const [start, end] = ordered(sel);
  const next = clearRange(doc, start, end, env);
  return next === doc ? null : { doc: next, selection: sel };
};

export const clearFormatWing: Wing = {
  w: 'clearFormat',
  place: 'tool',
  basic: true,
  commands: { clearFormat },
  doubleKeys: { Escape: 'clearFormat' },
  button: {
    group: 'clear',
    icon: CLEAR_ICON,
    label: CLEAR_NAME,
    action: { kind: 'command', command: 'clearFormat' },
  },
};
