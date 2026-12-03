import { isWrapper } from '../schema/index.js';
import { holderLength, holders, isolationPath, nodeAt, type Position } from '../doc/index.js';
import {
  caretAt,
  docEnd,
  docStart,
  isCollapsed,
  marksAt,
  samePosition,
  stepBackward,
  stepForward,
} from '../caret/index.js';
import { hostOf, type Nabi } from '../editor/index.js';
import { routeKey, type KeyIntent, type Registry } from '../wing/index.js';
import { $deleteSelectionAt } from '../wing/delete-selection.js';
import { tryInputRule } from './autoformat.js';
import { canEscape, escapeVesselOp, vesselAt } from './vessel.js';

export type ArrowDir = 'left' | 'right' | 'up' | 'down';

export const TAP_MS = 350;

export interface SurfaceActionsOptions {
  readonly nabi: Nabi;
  readonly registry: Registry;
  readonly doubleEnterMs?: number;
  readonly now?: () => number;
  readonly plain?: () => boolean;
}

export interface SurfaceActions {
  enter(): boolean;
  shiftEnter(): boolean;
  tab(shift: boolean): boolean;
  backspace(): boolean;
  deleteForward(): boolean;
  arrow(dir: ArrowDir, atVisualEdge?: boolean): boolean;
  selectAll(): boolean;
  escapeKey(key: string, repeat?: boolean): boolean;
  breakDouble(): void;
  afterSpace(): boolean;
  dropcapBelow(): Position | null;
}

export function makeSurfaceActions(options: SurfaceActionsOptions): SurfaceActions {
  const { nabi, registry } = options;
  const enterMs = options.doubleEnterMs ?? 180;
  const doubleMs = options.doubleEnterMs ?? TAP_MS;
  const now = options.now ?? (() => Date.now());
  let lastEnterAt = 0;
  let lastEscapeAt = 0;
  let escapeTaps = 0;

  const plain = (): boolean => hostOf(nabi).lockedBy() === null && (options.plain?.() ?? true);

  const route = (intent: KeyIntent): boolean => {
    const host = hostOf(nabi);
    const doc = host.doc();
    const outcome = routeKey(intent, doc, nabi.getSelection(), host.env, registry);
    if (outcome === null) return false;
    host.applyRaw((given) => (outcome.doc === doc ? { ...outcome, doc: given } : outcome), `key:${intent.key}`);
    return true;
  };

  const enter = (): boolean => {
    const t = now();
    const quick = t - lastEnterAt <= enterMs;
    if (tryInputRule(nabi, registry, 'enter')) {
      lastEnterAt = 0;
      return true;
    }
    if (route({ key: 'enter' })) {
      lastEnterAt = 0;
      return true;
    }
    lastEnterAt = t;
    if (quick) {
      const sel = nabi.getSelection();
      if (isCollapsed(sel)) {
        const vessel = vesselAt(hostOf(nabi).doc(), sel.focus, registry);
        const boundary = isolationPath(hostOf(nabi).doc(), sel.focus.path, hostOf(nabi).env);
        if (
          vessel &&
          (!boundary || vessel.path.length > boundary.length) &&
          canEscape(hostOf(nabi).doc(), sel.focus, vessel, hostOf(nabi).env)
        ) {
          if (hostOf(nabi).applyRaw(escapeVesselOp(vessel), 'escapeVessel')) {
            lastEnterAt = 0;
            return true;
          }
        }
      }
    }
    nabi.applyCommand('splitParagraph');
    return true;
  };

  const arrow = (dir: ArrowDir, atVisualEdge?: boolean): boolean => {
    lastEnterAt = 0;
    if (route({ key: 'arrow', dir, ...(atVisualEdge !== undefined ? { atVisualEdge } : {}) })) return true;
    const sel = nabi.getSelection();
    if (!isCollapsed(sel)) return false;
    const doc = hostOf(nabi).doc();
    const env = hostOf(nabi).env;
    const holder = nodeAt(doc, sel.focus.path);
    if (!holder) return false;
    const wrapped = isWrapper(holder, env);
    const back = dir === 'left' || dir === 'up';

    if (dir === 'up' || dir === 'down') return false;

    const atEdge = back ? sel.focus.offset === 0 : sel.focus.offset === holderLength(holder, env);
    if (!wrapped && !atEdge) return false;
    const target = back ? stepBackward(doc, sel.focus, env) : stepForward(doc, sel.focus, env);
    if (!samePosition(target, sel.focus)) nabi.select(caretAt(target));
    return true;
  };

  const aimVessel = (): boolean => {
    const sel = nabi.getSelection();
    if (!isCollapsed(sel) || sel.focus.offset !== 0) return false;
    const doc = hostOf(nabi).doc();
    const env = hostOf(nabi).env;
    const vessel = vesselAt(doc, sel.focus, registry);
    if (!vessel) return false;

    const inside = holders([vessel.node], env);
    const first = inside[0];
    if (!first) return false;
    const firstPath = [...vessel.path, ...first.path.slice(1)];
    if (firstPath.length !== sel.focus.path.length) return false;
    if (!firstPath.every((v, i) => v === sel.focus.path[i])) return false;

    const wrapPath = vessel.path.slice(0, -1);
    const wrap = nodeAt(doc, wrapPath);
    if (!wrap || !isWrapper(wrap, env)) return false;
    return nabi.select({ anchor: { path: wrapPath, offset: 0 }, focus: { path: wrapPath, offset: 1 } });
  };

  const aimInline = (forward: boolean): boolean => {
    const host = hostOf(nabi);
    const selected = $deleteSelectionAt(registry.attaches, host.doc(), nabi.getSelection(), host.env, forward);
    return selected ? nabi.select(selected) : false;
  };

  return {
    enter,
    shiftEnter() {
      lastEnterAt = 0;
      if (route({ key: 'enter', shift: true })) return true;
      nabi.applyCommand('insertLine');
      return true;
    },
    tab(shift) {
      lastEnterAt = 0;
      if (route({ key: shift ? 'shiftTab' : 'tab' })) return true;
      if (!shift && isCollapsed(nabi.getSelection())) nabi.applyCommand('insertText', { text: '    ' });
      return true;
    },
    backspace() {
      lastEnterAt = 0;
      if (aimInline(false)) return true;
      if (route({ key: 'backspace' })) return true;
      if (aimVessel()) return true;
      nabi.applyCommand('deleteBackward');
      return true;
    },
    deleteForward() {
      lastEnterAt = 0;
      if (aimInline(true)) return true;
      if (route({ key: 'delete' })) return true;
      nabi.applyCommand('deleteForward');
      return true;
    },
    arrow,
    selectAll() {
      lastEnterAt = 0;
      const doc = hostOf(nabi).doc();
      const env = hostOf(nabi).env;
      const start = docStart(doc, env);
      const end = docEnd(doc, env);
      if (!start || !end) return false;
      nabi.select({ anchor: start, focus: end });
      return true;
    },
    escapeKey(key, repeat) {
      lastEnterAt = 0;
      const counts = registry.doubles.has(key) && repeat !== true && plain();
      const t = now();
      escapeTaps = counts ? (t - lastEscapeAt <= doubleMs ? escapeTaps + 1 : 1) : 0;
      lastEscapeAt = counts ? t : 0;
      const quick = escapeTaps === 2;

      const escapeStages = (): boolean => {
        if (key === 'Escape' && hostOf(nabi).armed.peek().plus.length > 0) {
          hostOf(nabi).armed.clear();
          return true;
        }
        const sel = nabi.getSelection();
        const declared = registry.escapes.get(key);
        if (declared && isCollapsed(sel)) {
          const marks = marksAt(hostOf(nabi).doc(), sel.focus, hostOf(nabi).env);
          const hit = declared.filter((w) => marks.some((mark) => mark.w === w));
          if (hit.length > 0) {
            for (const w of hit) hostOf(nabi).armed.escape(w);
            return true;
          }
        }
        if (key === 'Escape' && !hostOf(nabi).armed.isEmpty()) {
          hostOf(nabi).armed.clear();
          return true;
        }
        return false;
      };
      const consumed = escapeStages();

      const double = quick ? registry.doubles.get(key) : undefined;
      if (double !== undefined && nabi.applyCommand(double)) return true;
      return consumed;
    },
    breakDouble() {
      lastEnterAt = 0;
      escapeTaps = 0;
      lastEscapeAt = 0;
    },
    afterSpace() {
      lastEnterAt = 0;
      return tryInputRule(nabi, registry, 'space');
    },
    dropcapBelow() {
      const sel = nabi.getSelection();
      if (!isCollapsed(sel)) return null;
      const doc = hostOf(nabi).doc();
      const env = hostOf(nabi).env;
      const all = holders(doc, env);
      const at = all.findIndex(
        (h) => h.path.length === sel.focus.path.length && h.path.every((v, i) => v === sel.focus.path[i]),
      );
      const next = at >= 0 ? all[at + 1] : undefined;
      if (!next || next.node.a?.['dc'] !== 1) return null;
      return { path: next.path, offset: 0 };
    },
  };
}
