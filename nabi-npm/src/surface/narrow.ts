import { NARROW_REM } from '../style/tokens.js';
import { HostElementLease } from '../lifecycle.js';

export const NARROW_CLASS = 'nabi-narrow';

type Watcher = { observe(el: Element): void; disconnect(): void };

export function watchNarrow(
  el: HTMLElement,
  source: HTMLElement = el,
  scope: 'container' | 'viewport' = 'container',
): () => void {
  const owner = el.ownerDocument;
  const view = owner.defaultView;
  const Observer = (view as unknown as { ResizeObserver?: new (fn: () => void) => Watcher } | null)?.ResizeObserver;
  if (!view || !Observer) return () => {};
  const probe = owner.createElement('span');
  const lease = new HostElementLease(el);
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = `all: initial; position: fixed; left: 0; top: 0; width: var(--nabi-mobile-breakpoint, ${NARROW_REM}rem); height: 0; font-size: inherit; overflow: hidden; visibility: hidden; pointer-events: none;`;
  const containerWidth = (): number => {
    const style = view.getComputedStyle(source);
    const width = parseFloat(style.width);
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const border = (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.borderRightWidth) || 0);
    return Number.isFinite(width) ? width + (style.boxSizing === 'border-box' ? -border : padding) : source.clientWidth;
  };
  const apply = (): void => {
    const threshold = parseFloat(view.getComputedStyle(probe).width);
    const viewport = owner.documentElement.clientWidth || view.innerWidth;
    const width = scope === 'viewport' ? viewport : Math.min(containerWidth(), viewport);
    lease.className(NARROW_CLASS, width < threshold);
  };
  let frame = 0;
  const schedule = (): void => {
    if (frame) return;
    frame = view.requestAnimationFrame(() => {
      frame = 0;
      apply();
    });
  };
  const watcher = new Observer(schedule);
  const stop = (): void => {
    watcher.disconnect();
    view.cancelAnimationFrame(frame);
    view.removeEventListener('resize', schedule);
    probe.remove();
    lease.dispose();
  };
  try {
    source.append(probe);
    if (scope === 'container') watcher.observe(source);
    watcher.observe(probe);
    view.addEventListener('resize', schedule);
    apply();
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
