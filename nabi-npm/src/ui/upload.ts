import { Translations } from './parts/translation.js';
import type { LocaleInput } from '../locale/index.js';
import { iconHtml } from '../style/icon.js';
import { hostOf, type Nabi } from '../editor/index.js';
import { ordered } from '../caret/index.js';
import { nodeAt } from '../doc/index.js';
import { commandScopePath } from '../wing/scope.js';
import type { Translator } from '../locale/index.js';
import { makeTranslator } from '../locale/index.js';
import type { StartedTask, UploadMount } from '../surface/index.js';
import { extensionOf, formatBytes } from '../wings/upload/upload.js';
import { suppressMousedownTap } from './parts/button.js';
import { make } from './parts/dom.js';
import { createTicker, type Ticker } from './parts/ticker.js';

const BOX_TAG = 'nabi-upload';
const GRID_TAG = 'nabi-grid';
const TILE_TAG = 'nabi-tile';

const TILE_TARGET = 42;
const TILE_MIN = 2;
const TILE_MAX = 16;
const TILE_SPAN = 25;

export interface UploadViewOptions {
  readonly nabi: Nabi;
  readonly surface: HTMLElement;
  readonly upload?: Pick<UploadMount, 'cancel'>;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
  readonly bandwidth?: number;
}

export interface UploadView {
  start(tasks: readonly StartedTask[]): void;
  progress(id: string, percent: number): void;
  settle(): Promise<void>;
  done(): void;
  unmount(): void;
}

interface Box {
  readonly id: string;
  readonly el: HTMLElement;
  readonly ticker: Ticker;
  revoke?: () => void;
}

export function mountUploadView(options: UploadViewOptions): UploadView {
  const owner = options.surface.ownerDocument;
  const t = options.translator ?? makeTranslator(options.locale);
  const { nabi, surface } = options;
  const copy = new Translations(t);

  let boxes: Box[] = [];
  let anchorKey: string | null = null;
  let scopeKey: string | null = null;
  let running = false;

  const anchorNow = (): string | null => {
    const host = hostOf(nabi);
    const [, end] = ordered(nabi.getSelection());
    const scope = commandScopePath(host.doc(), end.path, host.env, 'commitUpload');
    const path = end.path.slice(0, (scope?.length ?? 0) + 1);
    scopeKey = scope ? (nodeAt(host.doc(), scope)?._id ?? null) : null;
    return nodeAt(host.doc(), path)?._id ?? null;
  };

  const place = (): void => {
    let anchor: Element | null = anchorKey
      ? surface.querySelector(`[data-key="${anchorKey.replace(/["\\]/g, '\\$&')}"]`)
      : null;
    const parent = scopeKey ? surface.querySelector(`[data-key="${scopeKey.replace(/["\\]/g, '\\$&')}"]`) : surface;
    if (!parent || !anchor || anchor.parentElement !== parent) return;

    for (const box of boxes) {
      if (!box.el.isConnected) {
        anchor.insertAdjacentElement('afterend', box.el);
      }
      anchor = box.el;
    }
    boxes[0]?.el.scrollIntoView?.({ block: 'nearest' });
  };

  const aim = (): void => {
    boxes[0]?.el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  const stopWatch = nabi.onChange(() => {
    if (!running) return;
    queueMicrotask(() => {
      if (running) place();
    });
  });

  const seedOf = (id: string): number => {
    const digits = id.replace(/\D/g, '');
    return digits === '' ? 1 : Number(digits);
  };

  const shuffledRanks = (count: number, seed: number): number[] => {
    const ranks = Array.from({ length: count }, (_, index) => index);
    let state = Math.imul(seed, 2654435761) >>> 0 || 1;
    for (let i = count - 1; i > 0; i -= 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const pick = state % (i + 1);
      const held = ranks[i] as number;
      ranks[i] = ranks[pick] as number;
      ranks[pick] = held;
    }
    return ranks;
  };

  const tileCount = (size: number): number =>
    size > 0 ? Math.min(TILE_MAX, Math.max(TILE_MIN, Math.round(size / TILE_TARGET))) : 0;

  const buildGrid = (id: string, width: number, height: number): HTMLElement | null => {
    const columns = tileCount(width);
    const rows = tileCount(height);
    if (columns === 0 || rows === 0) return null;

    const grid = owner.createElement(GRID_TAG);
    grid.style.setProperty('--nabi-cols', String(columns));
    const total = columns * rows;
    const step = total > 1 ? (100 - TILE_SPAN) / (total - 1) : 0;

    for (const rank of shuffledRanks(total, seedOf(id))) {
      const tile = owner.createElement(TILE_TAG);
      tile.style.setProperty('--nabi-t', String(Math.round(rank * step * 10) / 10));
      grid.append(tile);
    }
    return grid;
  };

  const blobUrlOf = (file: unknown): string | null => {
    const view = owner.defaultView;
    if (!view || typeof view.URL?.createObjectURL !== 'function') return null;
    const Blob_ = (view as unknown as { Blob?: unknown }).Blob;
    if (typeof Blob_ !== 'function' || !(file instanceof (Blob_ as new () => object))) return null;
    try {
      return view.URL.createObjectURL(file as Blob);
    } catch {
      return null;
    }
  };

  const paint = (el: HTMLElement, value: number): void => {
    el.setAttribute('data-nabi-per', String(value));
    el.style.setProperty('--nabi-per', String(value));
  };

  const clipParts = (): HTMLElement[] => {
    const clip = make(owner, 'span', 'nabi-upload-clip');
    clip.innerHTML = iconHtml('upload-attachment', 'attachment');
    const what = make(owner, 'span', 'nabi-upload-what');
    copy.text(what, () => t.t('upload.attachment'));
    return [clip, what];
  };

  const drawBox = (task: StartedTask): Box => {
    const el = owner.createElement(BOX_TAG);
    el.setAttribute('data-nabi-id', task.id);
    el.setAttribute('contenteditable', 'false');
    el.setAttribute('data-nabi-label', extensionOf(task.name).toUpperCase() || '');
    el.setAttribute('data-nabi-name', task.name);
    el.setAttribute('data-nabi-size', formatBytes(task.size));
    paint(el, 0);

    let revoke: (() => void) | undefined;
    const url = task.image ? blobUrlOf(task.file) : null;
    if (url) revoke = () => owner.defaultView?.URL.revokeObjectURL(url);

    if (url) {
      const preview = owner.createElement('img');
      preview.alt = '';
      preview.addEventListener(
        'error',
        () => {
          if (!el.isConnected) return;
          preview.remove();
          el.setAttribute('data-nabi-kind', 'file');
          el.prepend(...clipParts());
        },
        { once: true },
      );
      preview.addEventListener(
        'load',
        () => {
          if (!preview.isConnected) return;
          const rect = preview.getBoundingClientRect();
          const grid = buildGrid(task.id, rect.width, rect.height);
          if (grid) el.append(grid);
        },
        { once: true },
      );
      preview.src = url;
      el.append(preview);
    } else {
      el.setAttribute('data-nabi-kind', 'file');
      el.append(...clipParts());
    }

    if (options.upload) {
      const stop = owner.createElement('button');
      stop.type = 'button';
      stop.className = 'nabi-upload-stop';
      stop.setAttribute('contenteditable', 'false');
      copy.button(stop, () => t.t('cancel'));
      stop.innerHTML = iconHtml('upload-cancel', 'close');
      suppressMousedownTap(stop);
      stop.addEventListener('click', () => options.upload?.cancel());
      el.append(stop);
    }

    const box: Box = {
      id: task.id,
      el,
      ...(revoke ? { revoke } : {}),
      ticker: createTicker({
        size: task.size,
        ...(options.bandwidth === undefined ? {} : { bandwidth: options.bandwidth }),
        onChange: (value) => paint(el, value),
      }),
    };
    return box;
  };

  const clearBoxes = (): void => {
    copy.clear();
    for (const box of boxes) {
      box.ticker.stop();
      box.revoke?.();
      box.el.remove();
    }
    boxes = [];
    running = false;
  };

  return {
    start(tasks) {
      clearBoxes();
      anchorKey = anchorNow();
      boxes = tasks.map(drawBox);
      running = true;
      place();
      aim();
    },

    progress(id, percent) {
      boxes.find((box) => box.id === id)?.ticker.report(percent);
    },

    async settle() {
      await Promise.all(boxes.map((box) => box.ticker.finish()));
    },

    done() {
      clearBoxes();
    },

    unmount() {
      copy.dispose();
      stopWatch();
      clearBoxes();
    },
  };
}
