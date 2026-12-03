import { AsyncMountScope } from '../../lifecycle.js';

const QUIET_MS = 300;
const MAX_TRIES = 4;
const EXTENDING = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

export interface Settle {
  busy(): boolean;
  onSettle(fn: () => void): () => void;
  afterViewport(fn: () => void): void;
  unmount(): void;
}

export interface SettleOptions {
  readonly surface?: HTMLElement;
  readonly quietMs?: number;
}

export function watchSettle(owner: Document, options: SettleOptions = {}): Settle {
  const view = owner.defaultView;
  const visual = view?.visualViewport ?? null;
  const quiet = options.quietMs ?? QUIET_MS;
  const listeners = new Set<() => void>();
  const source = options.surface ?? owner;
  const lifetime = new AsyncMountScope();

  let choosing = false;
  let movedAt = 0;
  let timer: number | null = null;
  let frame: number | null = null;

  const settled = (): void => {
    if (!choosing) return;
    choosing = false;
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {}
    }
  };
  const start = (): void => {
    choosing = true;
  };

  const onPointerDown = (): void => start();
  const onPointerMove = (event: Event): void => {
    if ((event as PointerEvent).buttons === 0) settled();
  };
  const onKeyDown = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (key.shiftKey && EXTENDING.has(key.key)) start();
    else settled();
  };
  const onKeyUp = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (key.key === 'Shift' || EXTENDING.has(key.key)) settled();
  };
  const onViewport = (): void => {
    movedAt = Date.now();
  };

  source.addEventListener('pointerdown', onPointerDown);
  source.addEventListener('keydown', onKeyDown);
  source.addEventListener('keyup', onKeyUp);
  owner.addEventListener('pointerup', settled);
  owner.addEventListener('pointercancel', settled);
  owner.addEventListener('pointermove', onPointerMove);
  visual?.addEventListener('resize', onViewport);
  visual?.addEventListener('scroll', onViewport);

  const clear = (): void => {
    if (timer !== null && view) view.clearTimeout(timer);
    if (frame !== null && view) view.cancelAnimationFrame?.(frame);
    timer = null;
    frame = null;
  };

  return {
    busy: () => choosing,
    onSettle(fn) {
      if (lifetime.disposed) return () => undefined;
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    afterViewport(fn) {
      if (lifetime.disposed) return;
      clear();
      const generation = lifetime.next();
      if (!view) {
        if (lifetime.active(generation)) {
          try {
            fn();
          } catch {}
        }
        return;
      }
      let tries = 0;
      const look = (): void => {
        timer = null;
        if (!lifetime.active(generation)) return;
        const since = Date.now() - movedAt;
        if (since < quiet && tries < MAX_TRIES) {
          tries += 1;
          timer = view.setTimeout(look, quiet - since);
          return;
        }
        try {
          fn();
        } catch {}
      };
      const kick = (): void => {
        frame = null;
        if (!lifetime.active(generation)) return;
        timer = view.setTimeout(look, movedAt === 0 ? 0 : quiet);
      };
      if (view.requestAnimationFrame) frame = view.requestAnimationFrame(kick);
      else kick();
    },
    unmount() {
      lifetime.dispose();
      clear();
      listeners.clear();
      source.removeEventListener('pointerdown', onPointerDown);
      source.removeEventListener('keydown', onKeyDown);
      source.removeEventListener('keyup', onKeyUp);
      owner.removeEventListener('pointerup', settled);
      owner.removeEventListener('pointercancel', settled);
      owner.removeEventListener('pointermove', onPointerMove);
      visual?.removeEventListener('resize', onViewport);
      visual?.removeEventListener('scroll', onViewport);
    },
  };
}
