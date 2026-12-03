import { hostOf, type Nabi, type Toast } from '../editor/index.js';
import { MOTION_TOAST_MS } from '../style/tokens.js';
import { make } from './parts/dom.js';

export interface ToastSlot {
  readonly seq: number;
  readonly ends: number;
}

export function toastOrder<T extends ToastSlot>(slots: readonly T[]): readonly T[] {
  return [...slots].sort((a, b) => b.ends - a.ends || b.seq - a.seq);
}

export function toastOverflow<T extends ToastSlot>(slots: readonly T[], max: number): readonly T[] {
  if (slots.length <= Math.max(0, max)) return [];
  return [...slots].sort((a, b) => a.ends - b.ends || a.seq - b.seq).slice(0, slots.length - max);
}

export const TOAST_FADE_MS = MOTION_TOAST_MS;

export interface ToastMountOptions {
  readonly nabi: Nabi;
  readonly root: HTMLElement;
}

export interface ToastMount {
  readonly toast: Toast;
  unmount(): void;
}

interface Item extends ToastSlot {
  readonly el: HTMLElement;
  readonly fade: ReturnType<typeof setTimeout>;
  readonly end: ReturnType<typeof setTimeout>;
}

export function mountToast(options: ToastMountOptions): ToastMount {
  const { nabi, root } = options;
  const owner = root.ownerDocument;
  let shelf: HTMLElement | null = null;
  let seq = 0;
  const items: Item[] = [];

  const drop = (item: Item): void => {
    const at = items.indexOf(item);
    if (at === -1) return;
    items.splice(at, 1);
    clearTimeout(item.fade);
    clearTimeout(item.end);
    item.el.remove();
    if (items.length === 0) {
      shelf?.remove();
      shelf = null;
    }
  };

  const say: Toast = (level, message, ms) => {
    const live = Math.max(0, ms ?? hostOf(nabi).toastMs);
    const el = make(owner, 'div', 'nabi-toast', { 'data-level': level });
    el.textContent = message;

    const fadeAt = Math.max(0, live - TOAST_FADE_MS);
    if (live < TOAST_FADE_MS) el.style.transitionDuration = `${live}ms`;

    const item: Item = {
      seq: seq++,
      ends: Date.now() + live,
      el,
      fade: setTimeout(() => el.classList.add('is-fading'), fadeAt),
      end: setTimeout(() => drop(item), live),
    };
    items.push(item);

    for (const gone of toastOverflow(items, hostOf(nabi).toastMax)) drop(gone);
    if (!items.includes(item)) return;

    if (!shelf) {
      shelf = make(owner, 'div', 'nabi-toasts', { role: 'status', 'aria-live': 'polite' });
      root.append(shelf);
    }
    const order = toastOrder(items);
    const below = order[order.indexOf(item) + 1];
    shelf.insertBefore(el, below ? below.el : null);

    el.addEventListener('click', () => drop(item));
  };

  const unbind = hostOf(nabi).bindToast(say);

  return {
    toast: say,
    unmount() {
      unbind();
      for (const item of [...items]) drop(item);
    },
  };
}
