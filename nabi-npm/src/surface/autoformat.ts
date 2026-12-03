import { P, isWrapper, runsOf, type ElementNode, type Terminal } from '../schema/index.js';
import { nodeAt, sliceRuns, terminalOf } from '../doc/index.js';
import { caretAt, isCollapsed } from '../caret/index.js';
import { hostOf, type Nabi } from '../editor/index.js';
import type { Registry } from '../wing/index.js';
import { holderTextOf } from './text.js';

function wordStartOf(text: string, at: number): number {
  let start = at;
  while (start > 0 && !/\s/.test(text[start - 1] as string)) start -= 1;
  return start;
}

function alreadyMarked(holder: ElementNode, from: number, to: number, w: string, terminal: Terminal): boolean {
  const runs = sliceRuns(runsOf(holder, terminal), from, to);
  const texts = runs.filter((run) => run.kind === 'text');
  return texts.length > 0 && texts.every((run) => run.marks.some((mark) => mark.w === w));
}

export function tryInputRule(nabi: Nabi, registry: Registry, trigger: 'space' | 'enter'): boolean {
  const env = hostOf(nabi).env;
  const doc = hostOf(nabi).doc();
  const sel = nabi.getSelection();
  if (!isCollapsed(sel)) return false;
  const focus = sel.focus;
  const holder = nodeAt(doc, focus.path);
  if (!holder || holder.w !== P || isWrapper(holder, env)) return false;

  const terminal = terminalOf(env);
  const text = holderTextOf(holder, terminal);
  const scanTo = trigger === 'space' ? focus.offset - 1 : focus.offset;
  if (scanTo < 0 || scanTo > text.length) return false;
  const prefix = text.slice(0, scanTo);
  const lineStart = prefix.lastIndexOf('\n') + 1;
  const blockPrefix = lineStart === 0 ? prefix : '';
  const wordStart = wordStartOf(text, scanTo);
  const word = text.slice(wordStart, scanTo);

  for (const rule of registry.inputRules) {
    if (rule.trigger !== trigger) continue;
    const candidate = rule.scope === 'word' ? word : blockPrefix;
    if (candidate === '') continue;
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    try {
      match = rule.pattern.exec(candidate);
    } finally {
      rule.pattern.lastIndex = 0;
    }
    if (!match) continue;
    const target = rule.run(match);

    if (rule.scope === 'word') {
      if (alreadyMarked(holder, wordStart, scanTo, rule.w, terminal)) continue;
      const back = caretAt(focus);
      let done = false;
      nabi.group(() => {
        nabi.select({
          anchor: { path: focus.path, offset: wordStart },
          focus: { path: focus.path, offset: scanTo },
        });
        done = nabi.applyCommand(target.name, target.args ?? {});
      });
      nabi.select(back);
      if (done) return true;
      continue;
    }

    let done = false;
    nabi.group(() => {
      const to = trigger === 'space' ? scanTo + 1 : scanTo;
      if (to > 0) {
        nabi.select({
          anchor: { path: focus.path, offset: 0 },
          focus: { path: focus.path, offset: to },
        });
        nabi.applyCommand('deleteRange');
      }
      done = nabi.applyCommand(target.name, target.args ?? {});
    });
    if (done) return true;
    nabi.undo();
    nabi.select(caretAt(focus));
  }
  return false;
}
