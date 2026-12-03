import type { Translations } from './translation.js';
import { MARK_STROKE, HTML_ICON, MARKDOWN_ICON, TEXT_ICON, NABI_MARK } from '../../io/index.js';
import { iconHtml } from '../../style/icon.js';
import { make } from './dom.js';

export const GRID_COLS = 3;

export function initialChoice(len: number): number {
  return len >= 3 ? 1 : 0;
}

export function gridStep(at: number, len: number, key: string, cols = GRID_COLS, rtl = false): number {
  if (len <= 0 || cols <= 0) return -1;
  const wrap = (to: number): number => ((to % len) + len) % len;
  const across = key === 'ArrowRight' ? (rtl ? -1 : 1) : key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
  if (across !== 0) return wrap(at + across);
  const down = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
  if (down === 0) return -1;
  if (len <= cols) return wrap(at + down);
  const lines = Math.ceil(len / cols);
  const line = (((Math.floor(at / cols) + down) % lines) + lines) % lines;
  return Math.min(line * cols + (at % cols), len - 1);
}

export interface GridCell {
  readonly label: string;
  readonly icon?: string;
  readonly note?: string;
  readonly ariaLabel?: string;
}

export interface GridOptions {
  readonly translations?: Translations;
  readonly cells: readonly GridCell[];
  readonly prefix: string;
  readonly rtl?: boolean;
  readonly aimBy?: 'arrows' | 'tab';
  readonly onAim?: (at: number) => void;
  readonly onPick: (at: number) => void;
}

export interface Grid {
  readonly list: HTMLElement;
  readonly aimed: () => number;
  readonly aim: (at: number) => void;
  readonly key: (event: KeyboardEvent) => boolean;
}

export function makeGrid(owner: Document, options: GridOptions): Grid {
  const { cells, prefix } = options;
  const list = make(owner, 'div', `${prefix}-list`, { role: 'listbox' });
  const cols = Math.min(Math.max(cells.length, 1), GRID_COLS);
  list.style.setProperty('--nabi-grid-cols', String(cols));

  let aimed = initialChoice(cells.length);

  const rows: HTMLElement[] = cells.map((cell, at) => {
    const row = make(owner, 'button', `${prefix}-row`, {
      type: 'button',
      role: 'option',
      tabindex: '-1',
      ...(cell.ariaLabel !== undefined ? { 'aria-label': cell.ariaLabel } : {}),
    });
    if (cell.icon !== undefined && cell.icon !== '') {
      const mark = make(owner, 'span', `${prefix}-icon`);
      const builtin = new Map([
        [HTML_ICON, 'format-html'],
        [MARKDOWN_ICON, 'format-markdown'],
        [TEXT_ICON, 'format-text'],
        [NABI_MARK, 'format-nabi'],
      ]).get(cell.icon);
      mark.innerHTML = iconHtml(
        `${prefix.replace('nabi-', 'panel-')}-${builtin ?? `choice-${at}`}`,
        builtin,
        builtin ? undefined : cell.icon,
        MARK_STROKE,
      );
      row.append(mark);
    }
    const label = make(owner, 'span', `${prefix}-label`);
    label.textContent = cell.label;
    options.translations?.text(label, () => cell.label);
    if (cell.ariaLabel !== undefined)
      options.translations?.attribute(row, 'aria-label', () => cell.ariaLabel ?? cell.label);
    row.append(label);
    if (cell.note !== undefined && cell.note !== '') {
      const note = make(owner, 'small', `${prefix}-note`);
      note.textContent = cell.note;
      options.translations?.text(note, () => cell.note ?? '');
      row.append(note);
    }
    row.addEventListener('click', () => options.onPick(at));
    row.addEventListener('mousemove', () => aim(at));
    list.append(row);
    return row;
  });

  const paint = (): void => {
    rows.forEach((row, at) => {
      row.setAttribute('aria-selected', at === aimed ? 'true' : 'false');
    });
  };

  function aim(at: number): void {
    if (at === aimed || at < 0 || at >= rows.length) return;
    aimed = at;
    paint();
    options.onAim?.(at);
  }

  const key = (event: KeyboardEvent): boolean => {
    const rtl = options.rtl === true;
    const byTab = options.aimBy === 'tab';
    const aimKey =
      event.key === 'Tab'
        ? byTab
          ? event.shiftKey !== rtl
            ? 'ArrowLeft'
            : 'ArrowRight'
          : ''
        : byTab
          ? ''
          : event.key;
    const next = aimKey === '' ? -1 : gridStep(aimed, rows.length, aimKey, GRID_COLS, rtl);
    if (next >= 0) {
      event.preventDefault();
      aim(next);
      return true;
    }
    if (byTab && event.key === 'Tab') {
      event.preventDefault();
      return true;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      options.onPick(aimed);
      return true;
    }
    return false;
  };

  paint();
  return { list, aimed: () => aimed, aim, key };
}
