import { focusQuiet, make } from './dom.js';
import { closeOnOutside } from './outside.js';
import { watchNarrow } from '../../surface/narrow.js';
import { hostedPanel } from './panel-host.js';
import { visibleViewportRect } from '../dock.js';

export const PANEL_GAP = 6;
export const PANEL_EDGE = 8;

export function edgeShift(start: number, size: number, room: number, edge: number = PANEL_EDGE): number {
  const first = edge;
  const last = room - edge - size;
  if (last < first) return first - start;
  return Math.min(Math.max(start, first), last) - start;
}

export interface PanelBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly anchorTop: number;
  readonly viewLeft?: number;
  readonly viewWidth: number;
  readonly viewHeight: number;
}

export function panelShift(box: PanelBox): { readonly dx: number; readonly dy: number } {
  const left = box.viewLeft ?? 0;
  const dx = edgeShift(box.left - left, box.width, box.viewWidth);

  const flipped = box.anchorTop - PANEL_GAP - box.height;
  const spills = box.top + box.height > box.viewHeight - PANEL_EDGE;
  const top = spills && flipped >= PANEL_EDGE ? flipped : box.top;
  const dy = top + edgeShift(top, box.height, box.viewHeight) - box.top;
  return { dx, dy };
}

const MID_VAR = '--nabi-panel-mid';
const ROOM_VAR = '--nabi-panel-room';

export interface Panel {
  readonly root: HTMLElement;
  close(): void;
  reposition(): void;
}

export interface PanelOptions {
  readonly anchor: HTMLElement;
  readonly className?: string;
  readonly restore?: HTMLElement | null;
  readonly onClose?: () => void;
  readonly onOutside?: () => void;
  readonly modal?: boolean;
}

export function openPanel(owner: Document, options: PanelOptions): Panel {
  const hosted = hostedPanel(options);
  if (hosted) return hosted;
  const { anchor } = options;
  const root = make(owner, 'div', options.className ? `nabi-panel ${options.className}` : 'nabi-panel', {
    tabindex: '-1',
  });
  const expandedBefore = anchor.getAttribute('aria-expanded');

  const visual = owner.defaultView?.visualViewport ?? null;

  let closed = false;
  let stopOutside = (): void => {};
  let stopNarrow = (): void => {};
  const close = (): void => {
    if (closed) return;
    closed = true;
    stopNarrow();
    stopOutside();
    owner.removeEventListener('keydown', onKey, true);
    visual?.removeEventListener('resize', follow);
    visual?.removeEventListener('scroll', follow);
    owner.defaultView?.removeEventListener('resize', follow);
    root.remove();
    if (anchor.getAttribute('aria-expanded') === 'true') {
      if (expandedBefore === null) anchor.removeAttribute('aria-expanded');
      else anchor.setAttribute('aria-expanded', expandedBefore);
    }
    focusQuiet(options.restore ?? null);
    options.onClose?.();
  };

  const onKey = (event: Event): void => {
    const target = event.target;
    if (
      target === null ||
      typeof (target as Node).nodeType !== 'number' ||
      (!root.contains(target as Node) && !anchor.contains(target as Node))
    )
      return;
    if ((event as KeyboardEvent).key !== 'Escape') return;
    event.preventDefault();
    close();
  };

  const follow = (): void => {
    if (visual) {
      root.style.setProperty(MID_VAR, `${Math.round(visual.offsetTop + visual.height / 2)}px`);
      root.style.setProperty(ROOM_VAR, `${Math.round(visual.height * 0.9)}px`);
    }
    if (!closed && root.classList.contains('nabi-prompt-wide')) place(owner, root, anchor);
  };

  try {
    const toolbar = root.classList.contains('nabi-prompt-wide') ? promptToolbar(anchor) : null;
    (toolbar ?? anchor.parentElement ?? owner.body).append(root);
    stopNarrow = watchNarrow(
      root,
      anchor.closest<HTMLElement>('.nabi-toolbar-row, .nabi-context, .nabi') ?? anchor.parentElement ?? owner.body,
    );
    anchor.setAttribute('aria-expanded', 'true');
    follow();
    place(owner, root, anchor);
    queueMicrotask(() => {
      if (!closed && !options.modal) place(owner, root, anchor);
    });

    if (!options.modal) owner.addEventListener('keydown', onKey, true);
    visual?.addEventListener('resize', follow);
    visual?.addEventListener('scroll', follow);
    owner.defaultView?.addEventListener('resize', follow);
    if (!options.modal)
      stopOutside = closeOnOutside(
        owner,
        () => [root, anchor],
        () => {
          close();
          options.onOutside?.();
        },
      );
    return { root, close, reposition: () => place(owner, root, anchor) };
  } catch (error) {
    stopNarrow();
    try {
      stopOutside();
    } catch {}
    try {
      owner.removeEventListener('keydown', onKey, true);
    } catch {}
    try {
      visual?.removeEventListener('resize', follow);
    } catch {}
    try {
      visual?.removeEventListener('scroll', follow);
      owner.defaultView?.removeEventListener('resize', follow);
    } catch {}
    try {
      root.remove();
    } catch {}
    if (anchor.getAttribute('aria-expanded') === 'true') {
      if (expandedBefore === null) anchor.removeAttribute('aria-expanded');
      else anchor.setAttribute('aria-expanded', expandedBefore);
    }
    throw error;
  }
}

function promptToolbar(anchor: HTMLElement): HTMLElement | null {
  return (
    anchor.closest<HTMLElement>('.nabi-toolbar') ??
    anchor.closest<HTMLElement>('.nabi-toolbar-row, .nabi-context, .nabi')
  );
}

function place(owner: Document, panel: HTMLElement, anchor: HTMLElement): void {
  const view = owner.documentElement;
  const toolbar = panel.classList.contains('nabi-prompt-wide') ? promptToolbar(anchor)?.getBoundingClientRect() : null;
  let start = anchor.offsetLeft;
  const visible = toolbar ? visibleViewportRect(owner) : { top: 0, bottom: view.clientHeight };
  let head = anchor.offsetTop + anchor.offsetHeight + PANEL_GAP;
  if (toolbar) {
    const left = Math.max(PANEL_EDGE, toolbar.left);
    const right = Math.min(view.clientWidth - PANEL_EDGE, toolbar.right);
    panel.style.inlineSize = `${Math.max(0, right - left)}px`;
    const style = owner.defaultView?.getComputedStyle(panel);
    const padding = style
      ? [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth].reduce(
          (sum, value) => sum + (parseFloat(value) || 0),
          0,
        )
      : 0;
    const room = Math.min(
      visible.bottom - visible.top - 2 * PANEL_EDGE,
      Math.max(
        80,
        visible.bottom - PANEL_EDGE - toolbar.bottom - PANEL_GAP,
        toolbar.top - PANEL_GAP - visible.top - PANEL_EDGE,
      ),
    );
    panel.style.setProperty('--nabi-prompt-room', `${Math.max(0, room - padding)}px`);
    panel.style.left = '0px';
    panel.style.top = '0px';
    const origin = panel.getBoundingClientRect();
    start = left - origin.left;
    head = toolbar.bottom + PANEL_GAP - origin.top;
  }
  panel.style.left = `${start}px`;
  panel.style.top = `${head}px`;

  const box = panel.getBoundingClientRect();
  const seat = anchor.getBoundingClientRect();

  const frame = toolbar ? null : (anchor.closest('.nabi')?.getBoundingClientRect() ?? null);
  const bandStart = frame ? Math.max(frame.left, 0) : 0;
  const bandEnd = frame ? Math.min(frame.right, view.clientWidth) : view.clientWidth;

  const { dx, dy } = panelShift({
    left: box.left,
    top: box.top - visible.top,
    width: box.width,
    height: box.height,
    anchorTop: (toolbar?.top ?? seat.top) - visible.top,
    viewLeft: bandStart,
    viewWidth: Math.max(0, bandEnd - bandStart),
    viewHeight: visible.bottom - visible.top,
  });
  if (dx !== 0) panel.style.left = `${start + dx}px`;
  if (dy !== 0) panel.style.top = `${head + dy}px`;
}
