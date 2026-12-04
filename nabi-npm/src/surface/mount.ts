import type { LocaleInput } from '../locale/index.js';
import { $toJson, isElement, isWrapper, type NabiDoc } from '../schema/index.js';
import {
  comparePositions,
  holderLength,
  holders,
  insertText,
  isHolder,
  nodeAt,
  paragraphBeside,
  terminalOf,
  type Position,
} from '../doc/index.js';
import { caretAt, isCollapsed, ordered, sameSelection, selectObject, type Selection } from '../caret/index.js';
import { localeDirection, localeValue, makeTranslator } from '../locale/index.js';
import { hostOf, type Nabi, type NabiChange } from '../editor/index.js';
import { markSpanAt, type Registry } from '../wing/index.js';
import { $deleteSelectionAt } from '../wing/delete-selection.js';
import { FILLER_ATTR, renderEditorHtml, renderHtml, renderParagraphHtml, type HtmlOptions } from '../html/index.js';
import { cutTableSelection, tableClipboardOf } from '../wings/table/clipboard.js';
import type { IoFilter } from '../io/index.js';
import { makeSurfaceActions, type SurfaceActions } from './actions.js';
import { diffPlain, holderTextOf } from './text.js';
import { domTextOf, fromDomPoint, holderElOf, pathOfId, toDomPoint, ZERO_WIDTH } from './map.js';
import { clipboardBodyOf, clipHtmlOf, loadClipboard, NABI_CLIPBOARD_MIME } from './clipboard.js';
import { ioFiltersOf } from './filters.js';
import { makePasteFlow } from './paste.js';
import type { PasteUrlHandler } from './paste-url.js';
import { makeMediaDrag } from './media-drag.js';
import { mountMoveHandles } from './move-handles.js';
import { NARROW_CLASS, watchNarrow } from './narrow.js';
import { planRedraw } from './redraw.js';
import type { EditSurfacePort, ReadCaret } from './port.js';
import { claimMountRoot, DisposerStack, HostElementBaseline, HostElementLease } from '../lifecycle.js';
import { cssQuoted, projectDomEdit, samePath, type CompositionSpan, type TextInputHint } from './mount-helpers.js';

export { cssQuoted } from './mount-helpers.js';

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

const eventElement = (target: EventTarget | null): Element | null =>
  target !== null && (target as Node).nodeType === ELEMENT_NODE ? (target as Element) : null;

export interface SurfaceOptions {
  readonly nabi: Nabi;
  readonly registry: Registry;
  readonly root: HTMLElement;
  readonly hydrate?: boolean;
  readonly allowLocalUrls?: boolean;
  readonly locale?: LocaleInput;
  readonly placeholder?: string;
  readonly ioFilters?: readonly IoFilter[];
  readonly onPasteUrl?: PasteUrlHandler;
  readonly fileSink?: (files: readonly File[]) => void;
  readonly doubleEnterMs?: number;
  readonly correctionDeferMs?: number;
}

export interface Surface {
  readonly actions: SurfaceActions;
  readonly port: EditSurfacePort;
  focus(): void;
  redrawAll(): void;
  unmount(): void;
}

export function mountSurface(options: SurfaceOptions): Surface {
  const { nabi, registry, root } = options;
  const baseline = new HostElementBaseline(root);
  const lifecycle = new DisposerStack();
  lifecycle.add(claimMountRoot(root));
  try {
    const env = hostOf(nabi).env;
    const owner = root.ownerDocument;
    const view = owner.defaultView;
    const doc = (): NabiDoc => hostOf(nabi).doc();
    const htmlOptions: HtmlOptions = {
      env,
      builders: registry.builders,
      appendices: registry.appendices,
      ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
    };
    const layered = '.nabi-scrim, .nabi-panel';
    const plain = (): boolean =>
      root.closest('.is-fullscreen') === null &&
      root.closest('.nabi-hinting') === null &&
      owner.querySelector(layered) === null;

    const actions = makeSurfaceActions({
      nabi,
      registry,
      plain,
      ...(options.doubleEnterMs !== undefined ? { doubleEnterMs: options.doubleEnterMs } : {}),
    });

    const pasteLifetime = new AbortController();
    lifecycle.add(() => pasteLifetime.abort());
    const takePaste = makePasteFlow({
      nabi,
      filters: ioFiltersOf({
        registry,
        ...(options.ioFilters ? { extra: options.ioFilters } : {}),
        ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
      }),
      locale: () => (options.locale === undefined ? hostOf(nabi).locale() : localeValue(options.locale)),
      ...(options.fileSink ? { fileSink: options.fileSink } : {}),
      ...(options.onPasteUrl ? { onPasteUrl: options.onPasteUrl } : {}),
      ...(view ? { origin: view.location.origin } : {}),
      signal: pasteLifetime.signal,
    });

    let composing = false;
    let reconciling = false;
    let syncing = false;
    let expected: Selection | null = null;
    let lastCorrectionAt = 0;
    let correctionQueued = false;
    let correctionFrame = 0;
    let replaySelectAll = false;
    let deferred: (() => void)[] = [];
    let compositionPath: readonly number[] | null = null;
    let compositionSelection: Selection | null = null;
    let compositionAnchorId: string | null = null;
    let compositionHolderId: string | null = null;
    let compositionTopIds: readonly string[] = [];
    let compositionTopRefs = new Map<string, NabiDoc[number]>();
    let redrawAfterComposition = false;
    let compositionConflict = false;
    let caretSlot: Text | null = null;
    let pendingTextInput: TextInputHint | null = null;
    let pendingChangedHolders: readonly string[] = [];
    let compositionParagraph: HTMLElement | null = null;
    let compositionSpan: CompositionSpan | null = null;
    let pressedMedia: readonly number[] | null = null;
    let tookLump = false;
    let pressedTrailingSpace = false;
    const canEdit = (): boolean => !composing && hostOf(nabi).lockedBy() === null && root.contentEditable !== 'false';
    const mediaDrag = makeMediaDrag({
      nabi,
      root,
      htmlOptions,
      canEdit,
      onEnd: () => {
        pressedMedia = null;
        tookLump = false;
        if (owner.activeElement === root) writeCaret(nabi.getSelection());
      },
    });
    lifecycle.add(() => mediaDrag.unmount());

    const isCaretSlot = (node: Text): boolean => node === caretSlot;

    const changedHolderIds = (selection: Selection): readonly string[] => {
      const [start, end] = ordered(selection);
      const ids: string[] = [];
      for (const entry of holders(doc(), env)) {
        if (isWrapper(entry.node, env) || typeof entry.node._id !== 'string') continue;
        const first = { path: entry.path, offset: 0 };
        const last = { path: entry.path, offset: holderLength(entry.node, env) };
        if (comparePositions(last, start) < 0 || comparePositions(first, end) > 0) continue;
        ids.push(entry.node._id);
      }
      return ids;
    };

    const childOf = (id: string): Element | null => {
      for (const el of Array.from(root.children)) if (el.getAttribute('data-key') === id) return el;
      return null;
    };

    const renderAll = (): void => {
      root.innerHTML = renderEditorHtml(doc(), htmlOptions);
    };

    const adopted = (): boolean => {
      const expected = owner.createElement('template');
      expected.innerHTML = renderEditorHtml(doc(), htmlOptions);
      const actualNodes = Array.from(root.childNodes);
      const expectedNodes = Array.from(expected.content.childNodes);
      return (
        actualNodes.length === expectedNodes.length &&
        actualNodes.every((node, index) => node.isEqualNode(expectedNodes[index] ?? null))
      );
    };

    const applyRedraw = (change: NabiChange): void => {
      for (const op of planRedraw(doc(), change)) {
        if (op.kind === 'remove') {
          childOf(op.id)?.remove();
          continue;
        }
        const node = doc()[op.index];
        if (node === undefined) continue;
        const html = renderParagraphHtml(node, htmlOptions, true);
        const existing = childOf(op.id);
        if (existing) {
          const anchor = root.children[op.index];
          if (anchor !== existing) {
            if (anchor) root.insertBefore(existing, anchor);
            else root.append(existing);
          }
          existing.outerHTML = html;
          continue;
        }
        const anchor = root.children[op.index];
        if (anchor) anchor.insertAdjacentHTML('beforebegin', html);
        else root.insertAdjacentHTML('beforeend', html);
      }
    };

    const redrawTopAt = (path: readonly number[]): void => {
      const top = nodeAt(doc(), [path[0] as number]);
      if (top && typeof top._id === 'string') {
        applyRedraw({ doc: true, selection: false, armed: false, paragraphs: [top._id], removed: [] });
      }
    };

    const domSelection = (): globalThis.Selection | null => owner.getSelection?.() ?? view?.getSelection() ?? null;

    const writeCaret = (sel: Selection): void => {
      const s = domSelection();
      if (!s) return;
      const anchor = toDomPoint(root, doc(), env, sel.anchor, isCaretSlot);
      const focus = toDomPoint(root, doc(), env, sel.focus, isCaretSlot);
      if (!anchor || !focus) return;
      expected = sel;
      try {
        s.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
        if (owner.activeElement === root || root.contains(owner.activeElement)) ensureCaretSlot();
      } catch {
        expected = null;
      }
    };

    const readCaret = (): ReadCaret | null => {
      const s = domSelection();
      if (!s || s.rangeCount === 0 || !s.anchorNode || !s.focusNode) return null;
      const anchor = fromDomPoint(root, doc(), env, s.anchorNode, s.anchorOffset, isCaretSlot);
      const focus = fromDomPoint(root, doc(), env, s.focusNode, s.focusOffset, isCaretSlot);
      if (!anchor || !focus) return null;
      return {
        selection: { anchor: anchor.pos, focus: focus.pos },
        corrected: anchor.corrected || focus.corrected,
      };
    };

    const adoptSelection = (selection: Selection): void => {
      expected = null;
      if (!sameSelection(nabi.getSelection(), selection)) {
        syncing = true;
        try {
          nabi.select(selection);
        } finally {
          syncing = false;
        }
      }
      const settled = nabi.getSelection();
      if (!sameSelection(settled, selection)) writeCaret(settled);
    };

    const syncSelectionNow = (): void => {
      const read = readCaret();
      if (read) adoptSelection(read.selection);
    };

    const adoptLiveSelection = (): boolean => {
      const read = readCaret();
      if (!read) return false;
      adoptSelection(read.selection);
      const settled = nabi.getSelection();
      if (read.corrected) writeCaret(settled);
      const checked = readCaret();
      return checked !== null && sameSelection(checked.selection, settled);
    };

    const targetSelectionOf = (ev: InputEvent): Selection | null => {
      let ranges: readonly StaticRange[];
      try {
        ranges = ev.getTargetRanges();
      } catch {
        return null;
      }
      const range = ranges[0];
      if (!range) return null;
      const anchor = fromDomPoint(root, doc(), env, range.startContainer, range.startOffset, isCaretSlot);
      const focus = fromDomPoint(root, doc(), env, range.endContainer, range.endOffset, isCaretSlot);
      if (!anchor || !focus) return null;
      return { anchor: anchor.pos, focus: focus.pos };
    };

    const objectEdge = (selection: Selection): Position | null => {
      if (!samePath(selection.anchor.path, selection.focus.path)) return null;
      const holder = nodeAt(doc(), selection.focus.path);
      return holder && isWrapper(holder, env) ? selection.focus : null;
    };

    const syncSelectionForInput = (ev: InputEvent): void => {
      const live = readCaret();
      const entering =
        ev.inputType === 'insertText' || ev.inputType === 'insertParagraph' || ev.inputType === 'insertLineBreak';
      if (live && entering && objectEdge(live.selection)) {
        adoptSelection(live.selection);
        return;
      }
      const target = targetSelectionOf(ev);
      if (target) {
        const crosses = !samePath(target.anchor.path, target.focus.path);
        const backward = ev.inputType === 'deleteContentBackward';
        const deleting = backward || ev.inputType === 'deleteContentForward';
        const at = live?.selection.focus;
        const holder = at ? nodeAt(doc(), at.path) : null;
        const boundary =
          deleting &&
          at &&
          holder &&
          (isWrapper(holder, env) || (backward ? at.offset === 0 : at.offset === holderLength(holder, env)));
        const inline = deleting && live && $deleteSelectionAt(registry.attaches, doc(), live.selection, env, !backward);
        if (!(live && isCollapsed(live.selection) && (crosses || boundary || inline))) {
          adoptSelection(target);
          return;
        }
      }
      if (live) adoptSelection(live.selection);
    };

    const typeBesideObject = (edge: Position, text: string): void => {
      hostOf(nabi).applyRaw((given, _selection, _args, editEnv) => {
        const at = paragraphBeside(given, edge, editEnv);
        if (!at) return null;
        const typed = insertText(at.doc, at.caret, text, editEnv);
        return { doc: typed.doc, selection: caretAt(typed.caret) };
      }, 'typeBesideObject');
    };

    const visualEdge = (dir: 'up' | 'down'): boolean | undefined => {
      const selection = nabi.getSelection();
      const focus = selection.focus;
      if (focus.path.length < 2 || !isCollapsed(selection)) return undefined;
      const holder = nodeAt(doc(), focus.path);
      if (!holder || isWrapper(holder, env)) return undefined;
      const offset = dir === 'up' ? 0 : holderLength(holder, env);
      if (focus.offset === offset) return true;
      const point = toDomPoint(root, doc(), env, { path: focus.path, offset }, isCaretSlot);
      const live = domSelection();
      if (!point || !live?.rangeCount) return undefined;
      const range = owner.createRange();
      range.setStart(point.node, point.offset);
      range.collapse(true);
      let edge: DOMRect | undefined = range.getBoundingClientRect?.();
      const liveRange = live.getRangeAt(0);
      let caret: DOMRect | undefined = liveRange.getBoundingClientRect?.();
      if ((!edge?.height || !caret?.height) && holder._id) {
        const element = holderElOf(root, holder._id);
        if (!element) return undefined;
        range.selectNodeContents(element);
        const lines = range.getClientRects?.();
        if (!edge?.height) edge = lines?.[dir === 'up' ? 0 : lines.length - 1];
        if (!caret?.height) {
          range.setStart(liveRange.startContainer, liveRange.startOffset);
          caret = range.getClientRects?.()[0] ?? lines?.[lines.length - 1];
        }
      }
      if (!edge?.height || !caret?.height) return undefined;
      return caret.top < edge.bottom && edge.top < caret.bottom;
    };

    const caretRect = (): { top: number; bottom: number; left: number; right: number } | null => {
      const s = domSelection();
      if (!s || s.rangeCount === 0) return null;
      const rect = s.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return null;
      return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
    };

    const port: EditSurfacePort = {
      focus() {
        root.focus({ preventScroll: true });
      },
      readCaret,
      writeCaret,
      onInput(handler) {
        root.addEventListener('input', handler);
        return () => root.removeEventListener('input', handler);
      },
      caretRect,
    };

    const onSelectionChange = (): void => {
      if (composing || reconciling || pressedMedia || mediaDrag.active()) return;
      const active = owner.activeElement;
      if (active !== root && !root.contains(active)) return;
      const read = readCaret();
      if (!read) return;
      if (expected && sameSelection(read.selection, expected)) {
        expected = null;
        return;
      }
      adoptSelection(read.selection);
      if (read.corrected) {
        const deferMs = options.correctionDeferMs ?? 80;
        const t = Date.now();
        if (t - lastCorrectionAt < deferMs) {
          if (!correctionQueued && view) {
            correctionQueued = true;
            correctionFrame = view.requestAnimationFrame(() => {
              correctionFrame = 0;
              correctionQueued = false;
              writeCaret(nabi.getSelection());
            });
          }
        } else {
          writeCaret(nabi.getSelection());
        }
        lastCorrectionAt = t;
      }
    };

    const offChange = nabi.onChange((change) => {
      if (change.doc) pressedMedia = null;
      if (composing) {
        if (change.doc) {
          redrawAfterComposition = true;
          if (
            compositionTopIds.some((id) => {
              if (change.removed.includes(id)) return true;
              if (!change.paragraphs.includes(id)) return false;
              return doc().find((node) => node._id === id) !== compositionTopRefs.get(id);
            })
          ) {
            compositionConflict = true;
          }
        }
        return;
      }
      if (reconciling) return;
      if (change.doc) applyRedraw(change);
      if ((change.doc || change.selection) && !syncing) writeCaret(nabi.getSelection());
    });
    lifecycle.add(offChange);

    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.defaultPrevented) return;
      if (composing || ev.isComposing || ev.keyCode === 229) {
        actions.breakDouble();
        if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && (ev.key.toLowerCase() === 'a' || ev.code === 'KeyA')) {
          replaySelectAll = true;
        }
        return;
      }
      const mod = ev.metaKey || ev.ctrlKey;
      if (mod && !ev.altKey) {
        const letter = ev.key.length === 1 ? ev.key.toLowerCase() : '';
        if (letter === 'z' || ev.code === 'KeyZ') {
          ev.preventDefault();
          actions.breakDouble();
          if (ev.shiftKey) nabi.redo();
          else nabi.undo();
          return;
        }
        if (letter === 'y' || ev.code === 'KeyY') {
          ev.preventDefault();
          actions.breakDouble();
          nabi.redo();
          return;
        }
        if (!ev.shiftKey && (letter === 'a' || ev.code === 'KeyA')) {
          ev.preventDefault();
          actions.selectAll();
          return;
        }
      }
      if (ev.key === 'Tab') {
        ev.preventDefault();
        syncSelectionNow();
        actions.tab(ev.shiftKey);
        return;
      }
      if (ev.key === 'Enter') {
        ev.preventDefault();
        syncSelectionNow();
        if (ev.shiftKey) actions.shiftEnter();
        else actions.enter();
        return;
      }
      if (ev.key === 'Backspace' && !mod) {
        ev.preventDefault();
        syncSelectionNow();
        actions.backspace();
        return;
      }
      if (ev.key === 'Delete' && !mod) {
        ev.preventDefault();
        syncSelectionNow();
        actions.deleteForward();
        return;
      }
      const dir =
        ev.key === 'ArrowLeft'
          ? 'left'
          : ev.key === 'ArrowRight'
            ? 'right'
            : ev.key === 'ArrowUp'
              ? 'up'
              : ev.key === 'ArrowDown'
                ? 'down'
                : null;
      if (dir && !mod && !ev.shiftKey && !ev.altKey) {
        syncSelectionNow();
        const vertical = dir === 'up' || dir === 'down';
        if (vertical && root.contentEditable === 'false') return;
        if (actions.arrow(dir, vertical ? visualEdge(dir) : undefined)) {
          ev.preventDefault();
          return;
        }
        return;
      }
      syncSelectionNow();
      if (actions.escapeKey(ev.key, ev.repeat)) ev.preventDefault();
    };

    const onBeforeInput = (ev: InputEvent): void => {
      const t = ev.inputType;
      if (t === 'deleteByDrag' && mediaDrag.pending()) {
        ev.preventDefault();
        return;
      }
      pendingChangedHolders = [];
      if (t !== 'insertText') pendingTextInput = null;
      if (t !== 'insertParagraph') actions.breakDouble();
      if (composing || ev.isComposing || t.includes('Composition')) {
        if (t === 'insertParagraph' || t === 'insertLineBreak') {
          ev.preventDefault();
          deferred.push(() => {
            if (t === 'insertParagraph') actions.enter();
            else actions.shiftEnter();
          });
        }
        return;
      }
      if (t === 'insertParagraph') {
        ev.preventDefault();
        syncSelectionForInput(ev);
        actions.enter();
        return;
      }
      if (t === 'insertLineBreak') {
        ev.preventDefault();
        syncSelectionForInput(ev);
        actions.shiftEnter();
        return;
      }
      if (t === 'deleteContentBackward') {
        ev.preventDefault();
        syncSelectionForInput(ev);
        actions.backspace();
        return;
      }
      if (t === 'deleteContentForward') {
        ev.preventDefault();
        syncSelectionForInput(ev);
        actions.deleteForward();
        return;
      }
      if (t === 'historyUndo') {
        ev.preventDefault();
        nabi.undo();
        return;
      }
      if (t === 'historyRedo') {
        ev.preventDefault();
        nabi.redo();
        return;
      }
      if (t === 'insertFromPaste' || t === 'insertFromDrop') {
        ev.preventDefault();
        return;
      }
      if (t === 'insertText') {
        syncSelectionForInput(ev);
        const sel = nabi.getSelection();
        const edge = objectEdge(sel);
        if (edge) {
          ev.preventDefault();
          if (ev.data) typeBesideObject(edge, ev.data);
          return;
        }
        const holder = nodeAt(doc(), sel.focus.path);
        const crosses = !samePath(sel.anchor.path, sel.focus.path);
        const [start, end] = ordered(sel);
        pendingTextInput =
          typeof ev.data === 'string' && !crosses && holder && !isWrapper(holder, env)
            ? {
                path: start.path,
                before: holderTextOf(holder, terminalOf(env)),
                start: start.offset,
                end: end.offset,
                data: ev.data,
              }
            : null;
        if (crosses || (holder && isWrapper(holder, env))) {
          pendingTextInput = null;
          ev.preventDefault();
          if (typeof ev.data === 'string' && ev.data !== '') {
            nabi.applyCommand('insertText', { text: ev.data });
          }
        }
        return;
      }
      syncSelectionForInput(ev);
      pendingChangedHolders = changedHolderIds(nabi.getSelection());
    };

    const reconcile = (pathHint?: readonly number[], inputHint?: TextInputHint): void => {
      const read = readCaret();
      const focusPath = pathHint ?? read?.selection.focus.path;
      if (!focusPath) return;
      const holder = nodeAt(doc(), focusPath);
      if (!holder || typeof holder._id !== 'string' || isWrapper(holder, env)) return;
      const el = holderElOf(root, holder._id);
      if (!el) return;

      const before = holderTextOf(holder, terminalOf(env));
      const actual = domTextOf(el, isCaretSlot);
      const after = projectDomEdit(
        before,
        actual,
        inputHint && samePath(inputHint.path, focusPath) ? inputHint : undefined,
      );
      const change = diffPlain(before, after);
      const armed = hostOf(nabi).armed;
      let hadArmed = !armed.isEmpty();

      if (change) {
        const start = { path: focusPath, offset: change.start };
        const link = change.inserted !== '' ? markSpanAt(doc(), start, 'a', env) : null;
        const point =
          link?.selection.focus.offset === change.start ? toDomPoint(root, doc(), env, start, isCaretSlot) : null;
        const element = point?.node.nodeType === TEXT_NODE ? point.node.parentElement : null;
        const leavesLink = element !== null && !element.closest('a') && !armed.isArmed('a');
        reconciling = true;
        try {
          nabi.select({
            anchor: { path: focusPath, offset: change.start },
            focus: { path: focusPath, offset: change.removedEnd },
          });
          if (leavesLink) {
            armed.escape('a');
            hadArmed = true;
          }
          if (change.inserted === '') {
            nabi.applyCommand('deleteRange');
          } else if (!change.inserted.includes('\n')) {
            nabi.applyCommand('insertText', { text: change.inserted });
          } else {
            const parts = change.inserted.split('\n');
            nabi.group(() => {
              if (change.start !== change.removedEnd) nabi.applyCommand('deleteRange');
              parts.forEach((part, i) => {
                if (i > 0) nabi.applyCommand('insertLine');
                if (part !== '') nabi.applyCommand('insertText', { text: part });
              });
            });
          }
        } finally {
          reconciling = false;
        }

        if (hadArmed) {
          redrawTopAt(focusPath);
          writeCaret(nabi.getSelection());
          return;
        }

        if (change.inserted === ' ' && actions.afterSpace()) return;

        const current = nodeAt(doc(), focusPath);
        if (current?.a?.['dc'] === 1) {
          const now = readCaret();
          if (now) adoptSelection(now.selection);
          redrawTopAt(focusPath);
          writeCaret(nabi.getSelection());
          return;
        }
      }

      const now = readCaret();
      if (now) {
        syncing = true;
        try {
          nabi.select(now.selection);
        } finally {
          syncing = false;
        }
        const settled = nabi.getSelection();
        if (!sameSelection(settled, now.selection)) writeCaret(settled);
      }
    };

    const onInput = (ev: Event): void => {
      const input = ev as InputEvent;
      const hint = pendingTextInput;
      const changed = pendingChangedHolders;
      pendingTextInput = null;
      pendingChangedHolders = [];
      if (composing || input.isComposing) return;
      if (input.inputType === 'insertText' && input.data === ZERO_WIDTH && caretSlot?.data === ZERO_WIDTH) {
        caretSlot = null;
      }
      if (changed.length > 0) {
        const tops = new Set<number>();
        for (const id of changed) {
          const path = pathOfId(doc(), env, id);
          if (!path) continue;
          tops.add(path[0] as number);
          reconcile(path);
        }
        for (const top of tops) redrawTopAt([top]);
        writeCaret(nabi.getSelection());
        cleanupZeroWidth();
        return;
      }
      const matchedHint =
        input.inputType === 'insertText' && typeof input.data === 'string' && input.data === hint?.data
          ? hint
          : undefined;
      reconcile(undefined, matchedHint);
      cleanupZeroWidth();
    };

    function ensureCaretSlot(path: readonly number[] = nabi.getSelection().focus.path): void {
      const s = domSelection();
      if (s?.anchorNode?.nodeType === TEXT_NODE && root.contains(s.anchorNode)) return;
      const holder = nodeAt(doc(), path);
      if (!holder || typeof holder._id !== 'string' || isWrapper(holder, env)) return;
      const el = holderElOf(root, holder._id);
      if (!el || domTextOf(el, isCaretSlot) !== '') return;
      const slot = owner.createTextNode(ZERO_WIDTH);
      caretSlot = slot;
      el.replaceChildren(slot);
      expected = null;
      if (!s) return;
      try {
        s.setBaseAndExtent(slot, 1, slot, 1);
      } catch {}
    }

    const onCompositionStart = (): void => {
      if (composing) return;
      composing = true;
      pendingTextInput = null;
      replaySelectAll = false;
      actions.breakDouble();
      const live = readCaret();
      compositionSelection = live?.selection ?? nabi.getSelection();
      compositionPath = compositionSelection.focus.path;
      const anchor = nodeAt(doc(), compositionSelection.anchor.path);
      compositionAnchorId = anchor && typeof anchor._id === 'string' ? anchor._id : null;
      const holder = nodeAt(doc(), compositionPath);
      compositionHolderId = holder && typeof holder._id === 'string' ? holder._id : null;
      const topIds = [compositionSelection.anchor.path[0], compositionSelection.focus.path[0]]
        .map((index) => nodeAt(doc(), [index as number]))
        .flatMap((node) => (node && typeof node._id === 'string' ? [node._id] : []));
      compositionTopIds = [...new Set(topIds)];
      compositionTopRefs = new Map(
        compositionTopIds.flatMap((id) => {
          const node = doc().find((top) => top._id === id);
          return node ? [[id, node] as const] : [];
        }),
      );
      const [start, end] = ordered(compositionSelection);
      const startHolder = nodeAt(doc(), start.path);
      const endHolder = nodeAt(doc(), end.path);
      if (
        !samePath(start.path, end.path) &&
        startHolder &&
        typeof startHolder._id === 'string' &&
        endHolder &&
        typeof endHolder._id === 'string'
      ) {
        const startText = holderTextOf(startHolder, terminalOf(env));
        const endText = holderTextOf(endHolder, terminalOf(env));
        const linear = holders(doc(), env);
        const startIndex = linear.findIndex((entry) => samePath(entry.path, start.path));
        const endIndex = linear.findIndex((entry) => samePath(entry.path, end.path));
        const middle =
          startIndex >= 0 && endIndex > startIndex
            ? linear
                .slice(startIndex + 1, endIndex)
                .flatMap((entry) =>
                  typeof entry.node._id === 'string'
                    ? [{ id: entry.node._id, text: holderTextOf(entry.node, terminalOf(env)) }]
                    : [],
                )
            : [];
        compositionSpan = {
          startId: startHolder._id,
          endId: endHolder._id,
          startOffset: start.offset,
          endOffset: end.offset,
          prefix: startText.slice(0, start.offset),
          suffix: endText.slice(end.offset),
          startText,
          endText,
          middle,
        };
      } else {
        compositionSpan = null;
      }
      redrawAfterComposition = false;
      compositionConflict = false;
      if (holder && compositionHolderId && objectEdge(compositionSelection)) {
        const wrapper = holderElOf(root, compositionHolderId);
        if (wrapper) {
          compositionParagraph = owner.createElement('p');
          const slot = owner.createTextNode(ZERO_WIDTH);
          compositionParagraph.append(slot);
          wrapper.insertAdjacentElement(
            compositionSelection.focus.offset === 0 ? 'beforebegin' : 'afterend',
            compositionParagraph,
          );
          domSelection()?.collapse(slot, 1);
          return;
        }
      }
      ensureCaretSlot(compositionPath);
    };

    const cleanupZeroWidth = (restoreEmpty = false): void => {
      const slot = caretSlot;
      if (!slot) return;
      if (!root.contains(slot)) {
        caretSlot = null;
        return;
      }
      const s = domSelection();
      const range = s && s.rangeCount > 0 ? s.getRangeAt(0) : null;
      const parent = slot.parentElement;
      const caretHere = range !== null && range.collapsed && range.startContainer === slot;
      const marker = slot.data.startsWith(ZERO_WIDTH);
      const cleaned = marker ? slot.data.slice(1) : slot.data;
      if (cleaned === '') {
        if (restoreEmpty && parent) {
          slot.remove();
          caretSlot = null;
          if (parent.childNodes.length === 0) {
            const filler = owner.createElement('br');
            filler.setAttribute(FILLER_ATTR, '');
            parent.append(filler);
          }
          return;
        }
        if (parent && domTextOf(parent, isCaretSlot) !== '') {
          slot.remove();
          caretSlot = null;
          if (caretHere) writeCaret(nabi.getSelection());
          return;
        }
        return;
      }
      const offset = caretHere ? Math.max(0, range.startOffset - (marker ? 1 : 0)) : 0;
      slot.data = cleaned;
      caretSlot = null;
      if (caretHere && s) {
        try {
          s.collapse(slot, Math.min(offset, slot.data.length));
        } catch {}
      }
    };

    const compositionReplacement = (span: CompositionSpan): string | null => {
      const start = holderElOf(root, span.startId);
      if (!start) return null;
      const actual = domTextOf(start, isCaretSlot);
      const end = holderElOf(root, span.endId);
      const endActual = end ? domTextOf(end, isCaretSlot) : null;
      const middleUnchanged = span.middle.every(({ id, text }) => {
        const el = holderElOf(root, id);
        return el !== null && domTextOf(el, isCaretSlot) === text;
      });
      if (actual === span.startText && endActual === span.endText && middleUnchanged) return null;

      const middleLost = span.middle.every(({ id }) => {
        const el = holderElOf(root, id);
        return el === null || domTextOf(el, isCaretSlot) === '';
      });
      if (middleLost && actual === span.prefix && endActual === span.suffix) return '';
      if (endActual !== null || !middleLost) return null;
      if (actual.length < span.prefix.length + span.suffix.length) return null;
      const head = actual.slice(0, span.prefix.length);
      const tail = actual.slice(actual.length - span.suffix.length);
      if (span.prefix !== head || span.suffix !== tail) return null;
      return actual.slice(span.prefix.length, actual.length - span.suffix.length);
    };

    const finishComposition = (data: string | null): void => {
      if (!composing && compositionPath === null) return;
      composing = false;
      const path = compositionHolderId
        ? (pathOfId(doc(), env, compositionHolderId) ?? compositionPath)
        : compositionPath;
      const anchorPath = compositionAnchorId
        ? pathOfId(doc(), env, compositionAnchorId)
        : compositionSelection?.anchor.path;
      const focusPath = compositionHolderId
        ? pathOfId(doc(), env, compositionHolderId)
        : compositionSelection?.focus.path;
      const fallbackRange =
        compositionSelection && anchorPath && focusPath
          ? {
              anchor: { path: anchorPath, offset: compositionSelection.anchor.offset },
              focus: { path: focusPath, offset: compositionSelection.focus.offset },
            }
          : null;
      const span = compositionSpan;
      const startPath = span ? pathOfId(doc(), env, span.startId) : null;
      const endPath = span ? pathOfId(doc(), env, span.endId) : null;
      const orderedRange =
        span && startPath && endPath
          ? {
              anchor: { path: startPath, offset: span.startOffset },
              focus: { path: endPath, offset: span.endOffset },
            }
          : null;
      const staged = compositionParagraph;
      compositionParagraph = null;
      const typed = data || staged?.textContent?.replace(/^\u200b/, '') || '';
      staged?.remove();
      const crosses = span !== null;
      const conflict = compositionConflict;
      const redraw = redrawAfterComposition;
      const inferred = !conflict && span && (data === null || data === '') ? compositionReplacement(span) : null;
      const replacement = data !== null && data !== '' ? data : inferred;
      compositionPath = null;
      compositionSelection = null;
      compositionAnchorId = null;
      compositionHolderId = null;
      compositionSpan = null;
      compositionTopIds = [];
      compositionTopRefs = new Map();
      redrawAfterComposition = false;
      compositionConflict = false;
      if (staged) {
        if (!conflict && fallbackRange) {
          nabi.select(fallbackRange);
          if (typed) typeBesideObject(fallbackRange.focus, typed);
        }
        writeCaret(nabi.getSelection());
      } else if (!conflict && crosses) {
        const range = replacement !== null ? orderedRange : fallbackRange;
        if (range) {
          reconciling = true;
          try {
            nabi.select(range);
            if (replacement !== null && orderedRange) {
              if (replacement === '') nabi.applyCommand('deleteRange');
              else nabi.applyCommand('insertText', { text: replacement });
            }
          } finally {
            reconciling = false;
          }
        }
      } else if (!conflict) {
        reconcile(path ?? undefined);
      }
      cleanupZeroWidth();
      if (redraw || crosses || conflict) {
        renderAll();
        writeCaret(nabi.getSelection());
      }
      const queued = deferred;
      deferred = [];
      for (const fn of queued) fn();
      if (replaySelectAll) {
        replaySelectAll = false;
        actions.selectAll();
      }
    };

    const onCompositionEnd = (event: CompositionEvent): void => {
      finishComposition(event.data);
    };

    const onFocus = (): void => {
      ensureCaretSlot();
    };

    const onBlur = (): void => {
      finishComposition(null);
      cleanupZeroWidth(true);
    };

    const onPaste = (ev: ClipboardEvent): void => {
      ev.preventDefault();
      const cd = ev.clipboardData;
      let files: File[];
      let types: string[];
      let custom: string;
      let html: string;
      let plain: string;
      try {
        files = cd ? Array.from(cd.files) : [];
        types = cd ? Array.from(cd.types) : [];
        custom = cd?.getData(NABI_CLIPBOARD_MIME) ?? '';
        html = cd?.getData('text/html') ?? '';
        plain = cd?.getData('text/plain') ?? '';
      } catch {
        return;
      }
      if (!adoptLiveSelection()) return;
      takePaste(
        {
          custom,
          html,
          plain,
          files,
          types,
        },
        files,
      );
    };

    const onCopyOrCut = (ev: ClipboardEvent): void => {
      if (!adoptLiveSelection()) {
        if (ev.type === 'cut') ev.preventDefault();
        return;
      }
      const s = domSelection();
      const table = tableClipboardOf(doc(), nabi.getSelection());
      if (!s || s.rangeCount === 0 || (s.isCollapsed && !table)) return;
      const range = s.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return;
      const cutting = ev.type === 'cut';
      if (cutting) ev.preventDefault();
      const html = table ? renderHtml(table.body, htmlOptions) : clipHtmlOf(range, root, owner);
      const cd = ev.clipboardData;
      if (!cd) return;
      const plain = table?.plain ?? (s.toString() || range.toString());
      const body = $toJson(table?.body ?? clipboardBodyOf(doc(), nabi.getSelection(), env));
      const written = loadClipboard(cd, body, html, plain);
      if (!written) return;
      if (!cutting) ev.preventDefault();
      if (cutting) {
        if (table) hostOf(nabi).applyRaw(cutTableSelection, 'deleteRange');
        else nabi.applyCommand('deleteRange');
      }
    };

    const onDrop = (ev: DragEvent): void => {
      if (mediaDrag.drop(ev)) {
        pressedMedia = null;
        return;
      }
      const transfer = ev.dataTransfer;
      if (!transfer) return;
      let types: string[];
      let files: File[];
      let custom: string;
      let html: string;
      let plain: string;
      try {
        types = Array.from(transfer.types);
      } catch {
        return;
      }
      const supported = ['Files', NABI_CLIPBOARD_MIME, 'text/html', 'text/plain'].some((type) => types.includes(type));
      if (!supported) return;
      ev.preventDefault();
      try {
        files = Array.from(transfer.files);
        custom = transfer.getData(NABI_CLIPBOARD_MIME);
        html = transfer.getData('text/html');
        plain = transfer.getData('text/plain');
      } catch {
        return;
      }

      const pointOwner = owner as Document & {
        caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
      };
      const position = pointOwner.caretPositionFromPoint?.(ev.clientX, ev.clientY);
      const range = position ? null : pointOwner.caretRangeFromPoint?.(ev.clientX, ev.clientY);
      const node = position?.offsetNode ?? range?.startContainer ?? null;
      const offset = position?.offset ?? range?.startOffset ?? 0;
      if (!node || !root.contains(node)) return;
      const mapped = fromDomPoint(root, doc(), env, node, offset, isCaretSlot);
      if (!mapped) return;
      root.focus({ preventScroll: true });
      takePaste(
        {
          custom,
          html,
          plain,
          files,
          types,
        },
        files,
        caretAt(mapped.pos),
      );
    };

    const onDragOver = (ev: DragEvent): void => {
      if (mediaDrag.over(ev)) return;
      const types = ev.dataTransfer ? Array.from(ev.dataTransfer.types) : [];
      if (['Files', NABI_CLIPBOARD_MIME, 'text/html', 'text/plain'].some((type) => types.includes(type))) {
        ev.preventDefault();
      }
    };

    const lumpUnder = (target: Element): readonly number[] | null => {
      let el: Element | null = target.closest('[data-key]');
      while (el && root.contains(el)) {
        const id = el.getAttribute('data-key') ?? '';
        const path = pathOfId(doc(), env, id);
        const holder = path ? nodeAt(doc(), path) : null;
        if (holder && isWrapper(holder, env)) {
          const lump = holder.ch[0];
          const void_ = isElement(lump) && env.voids.has(lump.w);
          return void_ ? path : null;
        }
        if (holder && isHolder(holder, env)) return null;
        el = el.parentElement?.closest('[data-key]') ?? null;
      }
      return null;
    };

    const inTrailingSpace = (ev: MouseEvent): boolean => {
      const last = root.lastElementChild;
      return (
        ev.button === 0 &&
        !ev.shiftKey &&
        !ev.altKey &&
        !ev.ctrlKey &&
        !ev.metaKey &&
        ev.target === root &&
        root.classList.contains(NARROW_CLASS) &&
        canEdit() &&
        last?.hasAttribute('data-nabi-p') === true &&
        ev.clientY >= last.getBoundingClientRect().bottom
      );
    };

    const onMouseDown = (ev: MouseEvent): void => {
      tookLump = false;
      pressedMedia = null;
      pressedTrailingSpace = inTrailingSpace(ev);
      if (ev.button !== 0) return;
      if (pressedTrailingSpace) {
        ev.preventDefault();
        return;
      }
      const target = eventElement(ev.target);
      if (!target) return;
      const path = lumpUnder(target);
      if (!path) return;
      tookLump = true;
      pressedMedia = mediaDrag.source(target);
      if (pressedMedia) return;
      ev.preventDefault();
      root.focus({ preventScroll: true });
      nabi.select(selectObject(path));
      writeCaret(nabi.getSelection());
    };

    const onMouseUp = (ev: MouseEvent): void => {
      if (!tookLump) return;
      ev.preventDefault();
      const media = pressedMedia;
      pressedMedia = null;
      if (media && !mediaDrag.active()) nabi.select(selectObject(media));
      writeCaret(nabi.getSelection());
    };

    const onDocumentMouseUp = (): void => {
      pressedMedia = null;
    };

    const onClick = (ev: MouseEvent): void => {
      const fromTrailingSpace = pressedTrailingSpace;
      pressedTrailingSpace = false;
      if (fromTrailingSpace && inTrailingSpace(ev)) {
        ev.preventDefault();
        if (
          hostOf(nabi).applyRaw((given, _selection, _args, editEnv) => {
            const next = paragraphBeside(given, { path: [given.length - 1], offset: 1 }, editEnv);
            return next && { doc: next.doc, selection: caretAt(next.caret) };
          }, 'appendParagraph')
        ) {
          port.focus();
          writeCaret(nabi.getSelection());
        }
        return;
      }
      if (tookLump) {
        tookLump = false;
        ev.preventDefault();
        writeCaret(nabi.getSelection());
        return;
      }
      const target = eventElement(ev.target);
      if (!target) return;
      const anchor = target.closest('a');
      if (anchor && root.contains(anchor)) ev.preventDefault();
    };

    const attributes = new HostElementLease(root);
    lifecycle.add(() => attributes.dispose());
    attributes.attribute('contenteditable', 'true');
    attributes.className('nabi-editing', true);
    lifecycle.add(watchNarrow(root, root.parentElement ?? owner.body, 'viewport'));
    const translator = makeTranslator(options.locale ?? hostOf(nabi).locale());
    const localize = (): void => {
      if (options.locale !== undefined) attributes.attribute('dir', localeDirection(translator.locale));
      const placeholder = options.placeholder ?? translator.t('placeholder');
      if (placeholder !== '') attributes.style('--nabi-placeholder', cssQuoted(placeholder));
    };
    lifecycle.add(
      mountMoveHandles({
        nabi,
        registry,
        root,
        translator,
        drag: mediaDrag,
        canEdit,
      }),
    );
    localize();
    if (translator.onChange) lifecycle.add(translator.onChange(localize));
    if (!(options.hydrate === true && adopted())) renderAll();

    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('beforeinput', onBeforeInput as EventListener);
    root.addEventListener('input', onInput);
    root.addEventListener('compositionstart', onCompositionStart);
    root.addEventListener('compositionend', onCompositionEnd);
    root.addEventListener('focus', onFocus);
    root.addEventListener('blur', onBlur);
    root.addEventListener('paste', onPaste as EventListener);
    root.addEventListener('copy', onCopyOrCut as EventListener);
    root.addEventListener('cut', onCopyOrCut as EventListener);
    root.addEventListener('drop', onDrop as EventListener);
    root.addEventListener('dragover', onDragOver as EventListener);
    root.addEventListener('dragstart', mediaDrag.start);
    owner.addEventListener('mouseup', onDocumentMouseUp);
    root.addEventListener('mousedown', onMouseDown);
    root.addEventListener('mouseup', onMouseUp);
    root.addEventListener('click', onClick);
    owner.addEventListener('selectionchange', onSelectionChange);

    lifecycle.add(() => {
      if (correctionFrame !== 0) view?.cancelAnimationFrame?.(correctionFrame);
      correctionFrame = 0;
      correctionQueued = false;
      root.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('beforeinput', onBeforeInput as EventListener);
      root.removeEventListener('input', onInput);
      compositionParagraph?.remove();
      root.removeEventListener('compositionstart', onCompositionStart);
      root.removeEventListener('compositionend', onCompositionEnd);
      root.removeEventListener('focus', onFocus);
      root.removeEventListener('blur', onBlur);
      root.removeEventListener('paste', onPaste as EventListener);
      root.removeEventListener('copy', onCopyOrCut as EventListener);
      root.removeEventListener('cut', onCopyOrCut as EventListener);
      root.removeEventListener('drop', onDrop as EventListener);
      root.removeEventListener('dragover', onDragOver as EventListener);
      root.removeEventListener('dragstart', mediaDrag.start);
      owner.removeEventListener('mouseup', onDocumentMouseUp);
      root.removeEventListener('click', onClick);
      root.removeEventListener('mouseup', onMouseUp);
      root.removeEventListener('mousedown', onMouseDown);
      owner.removeEventListener('selectionchange', onSelectionChange);
    });

    for (const attach of registry.attaches) {
      const attached = new DisposerStack();
      lifecycle.add(() => attached.dispose());
      let attaching = true;
      try {
        const dispose = attach({
          root,
          nabi,
          doc,
          env,
          pathOfKey: (id) => pathOfId(doc(), env, id),
          onDispose: (registered) => {
            if (!attaching) throw new Error('Attach cleanup must be registered while attach() is running');
            attached.add(registered);
          },
        });
        attaching = false;
        attached.add(dispose);
      } catch (error) {
        attaching = false;
        attached.dispose();
        throw error;
      }
    }

    let unmounted = false;

    return {
      actions,
      port,
      focus: port.focus,
      redrawAll() {
        renderAll();
        writeCaret(nabi.getSelection());
      },
      unmount() {
        if (unmounted) return;
        unmounted = true;
        try {
          finishComposition(null);
        } finally {
          try {
            cleanupZeroWidth(true);
          } finally {
            lifecycle.dispose();
            root.innerHTML = nabi.getHtml();
          }
        }
      },
    };
  } catch (error) {
    lifecycle.dispose();
    baseline.restore();
    throw error;
  }
}
