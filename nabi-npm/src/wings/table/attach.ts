import { isCollapsed } from '../../caret/index.js';
import type { Attach } from '../../wing/index.js';
import type { Position } from '../../doc/index.js';
import { cellBoundary, cellCtxOf, selectionBox } from './selection.js';

export const CELL_SELECTED = 'data-nabi-cell-selected';
export const CELL_BOXED = 'data-nabi-cell-boxed';

export const attachCellRange: Attach = ({ root, nabi, doc, pathOfKey, env }) => {
  let painted: Element[] = [];
  let boxedTable: Element | null = null;

  const clear = (): void => {
    for (const el of painted) el.removeAttribute(CELL_SELECTED);
    painted = [];
    boxedTable?.removeAttribute(CELL_BOXED);
    boxedTable = null;
  };

  const paint = (): void => {
    clear();
    const boxed = selectionBox(doc(), nabi.getSelection());
    if (!boxed) return;
    for (const item of boxed.cells) {
      const id = item.cell._id;
      if (typeof id !== 'string') continue;
      const el = root.querySelector(`[data-key="${id}"]`);
      if (!el) continue;
      el.setAttribute(CELL_SELECTED, '1');
      painted.push(el);
    }
    boxedTable = painted[0]?.closest('table') ?? null;
    boxedTable?.setAttribute(CELL_BOXED, '1');
  };

  const cellKeyAt = (target: EventTarget | null): string | null => {
    const node = target as Node | null;
    const el = node?.nodeType === 1 ? (node as Element).closest('td, th') : null;
    if (!el || !root.contains(el)) return null;
    const key = el.getAttribute('data-key');
    return key === null || key === '' ? null : key;
  };

  const caretInCell = (key: string): Position | null => {
    const path = pathOfKey(key);
    if (!path) return null;
    const ctx = cellCtxOf(doc(), { path: [...path, 0], offset: 0 });
    return ctx ? cellBoundary(ctx.tablePath, ctx.cell, env) : null;
  };

  let fromKey: string | null = null;

  const onMouseUp = (): void => {
    fromKey = null;
    root.classList.remove('nabi-cell-dragging');
  };

  const onMouseDown = (ev: MouseEvent): void => {
    onMouseUp();
    fromKey = ev.button === 0 ? cellKeyAt(ev.target) : null;
  };

  const onMouseMove = (ev: MouseEvent): void => {
    if (fromKey === null) return;
    if ((ev.buttons & 1) === 0) {
      onMouseUp();
      return;
    }
    const overKey = cellKeyAt(ev.target);
    if (overKey === null || overKey === fromKey) return;
    const anchor = caretInCell(fromKey);
    const focus = caretInCell(overKey);
    if (!anchor || !focus) return;
    ev.preventDefault();
    nabi.select({ anchor, focus });
    root.classList.toggle('nabi-cell-dragging', selectionBox(doc(), nabi.getSelection()) !== null);
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Escape') return;
    onMouseUp();
    if (painted.length === 0) return;
    const sel = nabi.getSelection();
    if (!isCollapsed(sel)) {
      ev.preventDefault();
      nabi.select({ anchor: sel.focus, focus: sel.focus });
    }
  };

  const off = nabi.onChange(() => paint());
  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('mousedown', onMouseDown);
  root.addEventListener('mousemove', onMouseMove);
  const owner = root.ownerDocument;
  owner.addEventListener('mouseup', onMouseUp);
  owner.defaultView?.addEventListener('blur', onMouseUp);
  paint();

  return () => {
    onMouseUp();
    owner.defaultView?.removeEventListener('blur', onMouseUp);
    owner.removeEventListener('mouseup', onMouseUp);
    root.removeEventListener('mousemove', onMouseMove);
    root.removeEventListener('mousedown', onMouseDown);
    root.removeEventListener('keydown', onKeyDown);
    off();
    clear();
  };
};
