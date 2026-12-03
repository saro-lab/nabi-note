import { attachCodePaint, type CodePaintOptions } from './code-paint.js';
import { attachTableSort, type TableSortOptions } from './table-sort.js';
import { attachFootnotes } from './footnotes.js';
import { mountOutline, type OutlineAttachment, type OutlineOptions } from './outline.js';
import { claimMountRoot } from '../lifecycle.js';

export interface ViewerOptions extends TableSortOptions, CodePaintOptions {
  readonly footnotes?: boolean;
  readonly outline?: OutlineOptions | false;
}

export interface ViewerAttachment {
  readonly outline?: OutlineAttachment;
  refresh(): void;
  unmount(): void;
}

export function attachViewer(root: HTMLElement, options: ViewerOptions = {}): ViewerAttachment {
  const releaseRoot = claimMountRoot(root);

  let outline: OutlineAttachment | undefined;
  let detachers: (() => void)[] = [];
  let disposed = false;
  let refreshing = false;
  let pending = false;
  let releaseDeferred = false;
  const clear = (): void => {
    const active = detachers;
    detachers = [];
    for (const detach of active.reverse()) {
      try {
        detach();
      } catch {}
    }
  };
  const refresh = (): void => {
    if (disposed) return;
    if (refreshing) {
      pending = true;
      return;
    }
    let reran = false;
    do {
      pending = false;
      refreshing = true;
      const next: (() => void)[] = [];
      const rollback = (): void => {
        for (const detach of next.reverse()) {
          try {
            detach();
          } catch {}
        }
      };
      try {
        clear();
        next.push(attachTableSort(root, options));
        next.push(attachCodePaint(root, options));
        if (options.footnotes !== false) next.push(attachFootnotes(root));
        if (disposed) {
          rollback();
          return;
        }
        detachers = next;
        outline?.refresh();
      } catch (error) {
        pending = false;
        rollback();
        throw error;
      } finally {
        refreshing = false;
        if (releaseDeferred) {
          releaseDeferred = false;
          releaseRoot();
        }
      }
      if (disposed || reran || !pending) return;
      reran = true;
    } while (true);
  };
  const attachment: ViewerAttachment = {
    refresh,
    get outline() {
      return outline;
    },
    unmount() {
      if (disposed) return;
      disposed = true;
      outline?.unmount();
      clear();
      if (refreshing) releaseDeferred = true;
      else releaseRoot();
    },
  };
  try {
    refresh();
    if (options.outline) outline = mountOutline(root, { locale: options.locale, ...options.outline });
  } catch (error) {
    disposed = true;
    outline?.unmount();
    clear();
    releaseRoot();
    throw error;
  }
  return attachment;
}
