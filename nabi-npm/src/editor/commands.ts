import {
  deleteBackward as docDeleteBackward,
  deleteForward as docDeleteForward,
  deleteRange as docDeleteRange,
  insertLine as docInsertLine,
  insertText as docInsertText,
  setMark as docSetMark,
  setParagraphAttr as docSetParagraphAttr,
  splitParagraph as docSplitParagraph,
  toggleMark as docToggleMark,
  type EditEnv,
  type EditResult,
  type Position,
} from '../doc/index.js';
import { caretAt, isCollapsed, isObjectSelection, ordered, type Selection } from '../caret/index.js';
import type { Attrs, AttrValue, ElementNode, NabiDoc } from '../schema/index.js';

export type CommandArgs = Readonly<Record<string, unknown>>;

export interface CommandOutcome {
  readonly doc: NabiDoc;
  readonly selection: Selection;
  readonly arm?: ElementNode;
}

export type Command = (doc: NabiDoc, sel: Selection, args: CommandArgs, env: EditEnv) => CommandOutcome | null;

function outcome(r: EditResult): CommandOutcome {
  return {
    doc: r.doc,
    selection: r.anchor ? { anchor: r.anchor, focus: r.caret } : caretAt(r.caret),
  };
}

function collapsedAt(doc: NabiDoc, sel: Selection, env: EditEnv): { readonly doc: NabiDoc; readonly caret: Position } {
  if (isCollapsed(sel)) return { doc, caret: sel.focus };
  const [start, end] = ordered(sel);
  const r = docDeleteRange(doc, { anchor: start, focus: end }, env);
  return { doc: r.doc, caret: r.caret };
}

function breakAt(doc: NabiDoc, sel: Selection, env: EditEnv): { readonly doc: NabiDoc; readonly caret: Position } {
  return isObjectSelection(doc, sel, env) ? { doc, caret: sel.focus } : collapsedAt(doc, sel, env);
}

export function markArg(args: CommandArgs): ElementNode | null {
  const mark = args['mark'];
  if (mark === null || typeof mark !== 'object' || Array.isArray(mark)) return null;
  const node = mark as { readonly w?: unknown; readonly ch?: unknown };
  if (typeof node.w !== 'string' || !Array.isArray(node.ch)) return null;
  return mark as ElementNode;
}

export function attrsArg(args: CommandArgs): Attrs | null | undefined {
  const a = args['a'];
  if (a === null) return null;
  if (typeof a !== 'object' || Array.isArray(a)) return undefined;
  return a as Attrs;
}

export function coreCommands(): Readonly<Record<string, Command>> {
  return {
    insertText(doc, sel, args, env) {
      const text = args['text'];
      if (typeof text !== 'string' || text === '') return null;
      const marks = args['marks'] as readonly ElementNode[] | undefined;
      const base = collapsedAt(doc, sel, env);
      return outcome(docInsertText(base.doc, base.caret, text, env, marks));
    },

    insertLine(doc, sel, _args, env) {
      const base = breakAt(doc, sel, env);
      return outcome(docInsertLine(base.doc, base.caret, env));
    },

    splitParagraph(doc, sel, _args, env) {
      const base = breakAt(doc, sel, env);
      return outcome(docSplitParagraph(base.doc, base.caret, env));
    },

    deleteBackward(doc, sel, _args, env) {
      if (!isCollapsed(sel)) {
        const [start, end] = ordered(sel);
        return outcome(docDeleteRange(doc, { anchor: start, focus: end }, env));
      }
      return outcome(docDeleteBackward(doc, sel.focus, env));
    },

    deleteForward(doc, sel, _args, env) {
      if (!isCollapsed(sel)) {
        const [start, end] = ordered(sel);
        return outcome(docDeleteRange(doc, { anchor: start, focus: end }, env));
      }
      return outcome(docDeleteForward(doc, sel.focus, env));
    },

    deleteRange(doc, sel, _args, env) {
      if (isCollapsed(sel)) return null;
      const [start, end] = ordered(sel);
      return outcome(docDeleteRange(doc, { anchor: start, focus: end }, env));
    },

    toggleMark(doc, sel, args, env) {
      const mark = markArg(args);
      if (!mark || isCollapsed(sel)) return null;
      return outcome(docToggleMark(doc, { anchor: sel.anchor, focus: sel.focus }, mark, env));
    },

    setMark(doc, sel, args, env) {
      const w = args['w'];
      const a = attrsArg(args);
      if (typeof w !== 'string' || a === undefined || isCollapsed(sel)) return null;
      return outcome(docSetMark(doc, { anchor: sel.anchor, focus: sel.focus }, w, a, env));
    },

    setParagraphAttr(doc, sel, args, env) {
      const key = args['key'];
      const value = args['value'];
      if (typeof key !== 'string') return null;
      if (value !== null && typeof value !== 'string' && typeof value !== 'number') return null;
      return outcome(
        docSetParagraphAttr(doc, { anchor: sel.anchor, focus: sel.focus }, key, value as AttrValue | null, env),
      );
    },
  };
}
