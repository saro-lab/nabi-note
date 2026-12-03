import type { Nabi } from '../editor/index.js';
import {
  KEYBOARD_STEPS,
  REVEAL_STEPS,
  bandFix,
  bandOf,
  isIos,
  placeWalk,
  revealFix,
  revealWalk,
  underWalk,
  type Band,
  type Rect,
} from './band.js';
import { watchSettle, type Settle } from './parts/settle.js';
import { HostElementLease } from '../lifecycle.js';

export const KEYBOARD_TOP_VAR = '--nabi-keyboard-top';
export const KEYBOARD_BOTTOM_VAR = '--nabi-keyboard-bottom';
const BAR_HEIGHT_VAR = '--nabi-bar-height';

const KEYBOARD_JUMP = 120;
const KEYBOARD_RATIO = 0.15;
const USER_QUIET = 250;

const VIEW_QUIET = 300;

const TINY_FIX = 1.5;
const same = (a: number, b: number): boolean => Math.abs(a - b) < 1;

export interface StickyOptions {
  readonly root: HTMLElement;
  readonly surface: HTMLElement;
  readonly chrome?: HTMLElement;
  readonly settle?: Settle;
  readonly nabi?: Nabi;
  readonly iosBranch?: boolean;
}

export interface Sticky {
  aim(): void;
  unmount(): void;
}

export function mountSticky(options: StickyOptions): Sticky {
  const root = options.root;
  const surface = options.surface;
  const chrome = options.chrome;
  const nabi = options.nabi;
  const iosBranch = options.iosBranch;
  const suppliedSettle = options.settle;
  const owner = root.ownerDocument;
  const view = owner.defaultView;
  const settle = suppliedSettle ?? watchSettle(owner, { surface });
  const ownSettle = suppliedSettle === undefined;
  let unmounted = false;
  const styles = new HostElementLease(root);
  let ios: boolean;
  try {
    ios =
      iosBranch !== false &&
      view !== null &&
      isIos(view.navigator.userAgent, view.navigator.platform ?? '', view.navigator.maxTouchPoints ?? 0);
  } catch (error) {
    try {
      styles.dispose();
    } catch {}
    if (ownSettle) {
      try {
        settle.unmount();
      } catch {}
    }
    throw error;
  }

  const writeVar = (name: string, px: number): void => {
    const value = Math.round(px);
    styles.style(name, value <= 0 ? null : `${value}px`);
  };

  const probeTop = (offsetTop: number): number => {
    if (!view || offsetTop <= 0) return 0;
    const probe = owner.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;inset-block-start:0;inset-inline-start:0;inline-size:1px;block-size:1px;' +
      'opacity:0;pointer-events:none';
    owner.body.append(probe);
    const top = probe.getBoundingClientRect().top;
    probe.remove();
    return top;
  };

  let barHeight = 0;
  let seenTop = 0;
  let seenHeight = 0;
  let sighted = false;
  let ruler = 0;
  let rulerOffset = -1;

  let userAt = 0;
  let mine = -1;
  let viewAt = 0;
  let viewHeight = -1;
  const viewMoving = (): boolean => Date.now() - viewAt < VIEW_QUIET;
  const takeOver = (): void => {
    userAt = Date.now();
    armed = false;
  };
  const onScroll = (): void => {
    if (view && mine >= 0 && Math.abs(view.scrollY - mine) <= 1) return;
    if (viewMoving()) return;
    takeOver();
  };
  const scrolling = (): boolean => Date.now() - userAt < USER_QUIET;

  let armed = false;
  let closing = false;

  let stuck = Number.NaN;

  let following = false;
  const stopViewport = (): void => {
    if (!following) return;
    following = false;
    view?.visualViewport?.removeEventListener('resize', follow);
    view?.visualViewport?.removeEventListener('scroll', follow);
  };

  const follow = (): void => {
    if (!view) return;
    const visual = view.visualViewport;
    const top = visual ? visual.offsetTop : 0;
    const bottom = visual ? Math.max(0, view.innerHeight - (visual.offsetTop + visual.height)) : 0;

    writeVar(KEYBOARD_TOP_VAR, top);
    writeVar(KEYBOARD_BOTTOM_VAR, bottom);
    if (top !== rulerOffset) {
      rulerOffset = top;
      ruler = probeTop(top);
    }
    if (!watching) {
      if (top <= 0 && bottom <= 0) stopViewport();
      return;
    }

    const seeing = Math.round(visual ? visual.height : view.innerHeight);
    if (seeing !== viewHeight) {
      viewHeight = seeing;
      viewAt = Date.now();
    }
    const height = chrome ? Math.round(chrome.getBoundingClientRect().height) : 0;
    if (height !== barHeight) {
      barHeight = height;
      writeVar(BAR_HEIGHT_VAR, height);
    }

    const jump = Math.max(KEYBOARD_JUMP, owner.documentElement.clientHeight * KEYBOARD_RATIO);
    const big = sighted
      ? Math.abs(seeing - seenHeight) >= jump || (armed && Math.abs(Math.round(top) - seenTop) >= jump)
      : owner.documentElement.clientHeight - seeing >= jump;
    if (!sighted || big) {
      seenTop = Math.round(top);
      seenHeight = seeing;
    }
    sighted = true;
    if (!big) return;

    armed = true;
    stuck = Number.NaN;

    if (!scrolling()) afterEdit('view');
    afterQuiet();
  };

  const caretRect = (): Rect | null => {
    const selection = owner.getSelection?.() ?? view?.getSelection() ?? null;
    if (!selection || selection.rangeCount === 0) return null;
    const range = selection.getRangeAt(0);
    const box = range.getBoundingClientRect();
    if (box.height > 0) return box;
    if (!range.collapsed) return null;

    const node = range.startContainer;
    const offset = range.startOffset;
    const length = node.nodeType === 3 ? (node as Text).length : node.childNodes.length;
    if (length === 0) return null;
    const probe = range.cloneRange();
    if (offset === length) probe.setStart(node, offset - 1);
    else probe.setEnd(node, offset + 1);
    const rects = Array.from(probe.getClientRects()).filter((rect) => rect.height > 0);
    return (offset === length ? rects.at(-1) : rects[0]) ?? null;
  };

  const reAim = (): void => {
    const selection = owner.getSelection?.() ?? view?.getSelection() ?? null;
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0).cloneRange();
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const bandNow = (): {
    readonly band: Band;
    readonly aim: Band;
    readonly limit: number;
    readonly gap: number;
  } | null => {
    if (!view) return null;
    const visual = view.visualViewport;
    const top = visual ? ruler + visual.offsetTop : 0;
    const height = visual ? visual.height : view.innerHeight;
    const viewport: Rect = { top, bottom: top + height };
    const chromeBox = chrome ? chrome.getBoundingClientRect() : null;
    const chromeBottom = chromeBox ? chromeBox.bottom : null;
    const usable = chromeBottom !== null && chromeBottom < viewport.bottom ? chromeBottom : null;
    const aimTop = viewport.top + (chromeBox ? chromeBox.height : 0);
    const inset = chrome ? parseFloat(view.getComputedStyle?.(chrome).top ?? '') || 0 : 0;
    const pinnedTop = Math.max(viewport.top, ruler + inset);
    return {
      band: bandOf(usable, viewport),
      aim: { top: aimTop, bottom: viewport.bottom },
      limit: viewport.bottom - viewport.top,
      gap: chromeBox ? Math.max(0, chromeBox.top - pinnedTop) : 0,
    };
  };

  const measure = (): void => {
    if (!view) return;
    if (ios) {
      reAim();
      return;
    }
    const caret = caretRect();
    const now = bandNow();
    if (!caret || !now) return;
    const delta = bandFix(caret, now.band, now.limit);
    if (delta === 0) return;
    view.scrollBy({ top: delta, behavior: 'auto' });
  };

  const aim = (): void => {
    if (unmounted) return;
    follow();
    settle.afterViewport(() => {
      if (unmounted) return;
      follow();
      measure();
    });
  };

  let watching = false;
  let frame = 0;
  let aimBy: 'edit' | 'view' = 'edit';
  const reveal = (): void => {
    frame = 0;
    const by = aimBy;
    aimBy = 'edit';
    if (!view || !watching) return;
    const window_ = view;
    const look = (): { readonly caret: Rect; readonly band: Band; readonly limit: number } | null => {
      const caret = caretRect();
      const now = bandNow();
      if (!caret || !now) return null;
      return { caret, band: now.band, limit: now.limit };
    };
    const lookAim = (): { readonly caret: Rect; readonly band: Band; readonly limit: number } | null => {
      const caret = caretRect();
      const now = bandNow();
      if (!caret || !now) return null;
      return { caret, band: now.aim, limit: Math.min(now.limit, now.gap) };
    };
    const push = (delta: number): number => {
      const before = window_.scrollY;
      window_.scrollBy({ top: delta, behavior: 'auto' });
      mine = window_.scrollY;
      return window_.scrollY - before;
    };
    if (by !== 'view') {
      const seen = look();
      if (!seen) return;
      const gap = seen.caret.top - seen.band.top;
      const delta = revealFix(seen.caret, seen.band, seen.limit);
      if (delta === 0) return;
      if (Math.abs(delta) < TINY_FIX) return;
      if (same(gap, stuck)) return;
      revealWalk(REVEAL_STEPS, look, push);
      const after = look();
      stuck = after && same(after.caret.top - after.band.top, gap) ? gap : Number.NaN;
      return;
    }
    const last = closing;
    closing = false;
    if (!armed) return;
    const visual = view.visualViewport;
    const standing = visual !== null && visual.height < owner.documentElement.clientHeight - 1;
    if (!standing) {
      revealWalk(REVEAL_STEPS, look, push);
      if (last) armed = false;
      return;
    }
    underWalk(KEYBOARD_STEPS, look, push);
    placeWalk(KEYBOARD_STEPS, lookAim, push);
    if (last) armed = false;
  };
  const afterEdit = (by: 'edit' | 'view' = 'edit'): void => {
    if (!view || !watching) return;
    if (by === 'view') aimBy = 'view';
    if (frame !== 0) return;
    frame = view.requestAnimationFrame(reveal);
  };

  let settling = false;
  const afterQuiet = (): void => {
    if (settling) return;
    settling = true;
    settle.afterViewport(() => {
      if (unmounted) return;
      settling = false;
      if (!armed) return;
      closing = true;
      afterEdit('view');
    });
  };

  let stopChange: (() => void) | undefined;
  try {
    stopChange = nabi?.onChange((change) => {
      if (!change.doc) return;
      armed = true;
      afterEdit('edit');
    });
  } catch (error) {
    styles.dispose();
    if (ownSettle) settle.unmount();
    throw error;
  }

  let watcher: { observe(el: Element): void; disconnect(): void } | null = null;
  let seenBar = -1;
  const onChromeSize = (): void => {
    const bar = chrome;
    if (!bar || !view) return;
    const height = Math.round(bar.getBoundingClientRect().height);
    if (height === seenBar) return;
    seenBar = height;
    if (height !== barHeight) {
      barHeight = height;
      writeVar(BAR_HEIGHT_VAR, height);
    }
    if (!watching || !armed) return;
    stuck = Number.NaN;
    afterEdit('edit');
  };

  const start = (): void => {
    if (unmounted) return;
    if (watching) return;
    watching = true;
    armed = true;
    stuck = Number.NaN;
    follow();
    if (!following) {
      following = true;
      view?.visualViewport?.addEventListener('resize', follow);
      view?.visualViewport?.addEventListener('scroll', follow);
    }
    view?.addEventListener('pointerdown', takeOver, { passive: true });
    view?.addEventListener('scroll', onScroll, { passive: true });
    const Observer = (
      view as unknown as { ResizeObserver?: new (fn: () => void) => { observe(el: Element): void; disconnect(): void } }
    )?.ResizeObserver;
    if (Observer && chrome) {
      seenBar = Math.round(chrome.getBoundingClientRect().height);
      watcher = new Observer(onChromeSize);
      watcher.observe(chrome);
    }
  };
  const stop = (): void => {
    if (!watching) return;
    watching = false;
    if (frame !== 0) view?.cancelAnimationFrame(frame);
    frame = 0;
    view?.removeEventListener('pointerdown', takeOver);
    view?.removeEventListener('scroll', onScroll);
    watcher?.disconnect();
    watcher = null;
    seenBar = -1;
    writeVar(BAR_HEIGHT_VAR, 0);
    barHeight = 0;
    seenTop = 0;
    seenHeight = 0;
    sighted = false;
    mine = -1;
    viewHeight = -1;
    armed = false;
    closing = false;
    stuck = Number.NaN;
    if (!unmounted) follow();
  };

  try {
    surface.addEventListener('focus', start);
    surface.addEventListener('blur', stop);
    if (owner.activeElement === surface) start();
  } catch (error) {
    unmounted = true;
    try {
      stop();
    } catch {}
    try {
      stopViewport();
    } catch {}
    try {
      stopChange?.();
    } catch {}
    try {
      surface.removeEventListener('focus', start);
    } catch {}
    try {
      surface.removeEventListener('blur', stop);
    } catch {}
    try {
      styles.dispose();
    } catch {}
    if (ownSettle) {
      try {
        settle.unmount();
      } catch {}
    }
    throw error;
  }

  return {
    aim,
    unmount() {
      if (unmounted) return;
      unmounted = true;
      stop();
      stopViewport();
      stopChange?.();
      surface.removeEventListener('focus', start);
      surface.removeEventListener('blur', stop);
      styles.dispose();
      if (ownSettle) settle.unmount();
    },
  };
}
