import { isElement, isWrapper } from '../schema/index.js';
import { nodeAt } from '../doc/index.js';
import { ordered } from '../caret/index.js';
import { hostOf, type Nabi } from '../editor/index.js';

export const PICKED_ATTR = 'data-nabi-picked';

export interface PickedMarkOptions {
  readonly nabi: Nabi;
  readonly surface: HTMLElement;
}

export interface PickedMark {
  refresh(): void;
  unmount(): void;
}

export function mountPickedMark(options: PickedMarkOptions): PickedMark {
  const { nabi, surface } = options;
  let marked: Element | null = null;

  const clear = (): void => {
    marked?.removeAttribute(PICKED_ATTR);
    marked = null;
  };

  const pickedKey = (): string | null => {
    const sel = nabi.getSelection();
    const [start, end] = ordered(sel);
    if (start.path.length !== end.path.length || start.path.some((value, index) => value !== end.path[index]))
      return null;

    const doc = hostOf(nabi).doc();
    const top = nodeAt(doc, start.path);
    if (!top || !isWrapper(top, hostOf(nabi).env)) return null;
    const lump = top.ch[0];
    if (!isElement(lump) || typeof lump._id !== 'string') return null;
    const whole = start.offset === 0 && end.offset === 1;
    const tableEdge = lump.w === 'table' && start.offset === end.offset && (start.offset === 0 || start.offset === 1);
    if (!whole && !tableEdge) return null;
    return lump._id;
  };

  const refresh = (): void => {
    const key = pickedKey();
    if (key === null) {
      clear();
      return;
    }
    const el = surface.querySelector(`[data-key="${key.replace(/["\\]/g, '\\$&')}"]`);
    if (el === marked) return;
    clear();
    if (!el) return;
    el.setAttribute(PICKED_ATTR, '');
    marked = el;
  };

  const stop = nabi.onChange(refresh);
  refresh();

  return {
    refresh,
    unmount() {
      stop();
      clear();
    },
  };
}
