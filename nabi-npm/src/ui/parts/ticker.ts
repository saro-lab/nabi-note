export const DEFAULT_BANDWIDTH = 12_500_000;

const CEILING = 99;

const THRESHOLDS = [70, 80, 90] as const;
const SLOWDOWN = 4;

const MIN_TICK_MS = 140;

const FINISH_MS = 250;
const TAIL_TICK_MS = 25;

export interface TickerOptions {
  readonly size: number;
  readonly bandwidth?: number;
  onChange(percent: number): void;
  now?(): number;
  schedule?(fn: () => void, ms: number): () => void;
}

export interface Ticker {
  report(percent: number): void;
  finish(): Promise<void>;
  stop(): void;
}

export function createTicker(options: TickerOptions): Ticker {
  const now = options.now ?? (() => Date.now());
  const schedule =
    options.schedule ??
    ((fn: () => void, ms: number) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    });

  const bandwidth = options.bandwidth ?? DEFAULT_BANDWIDTH;
  const enabled = bandwidth > 0 && options.size > 0;

  let shown = 0;
  let sent = -1;
  let stage = 0;
  let reportedSinceStage = false;
  let stopped = false;
  let cancel: (() => void) | null = null;
  let releaseFinish: (() => void) | null = null;
  let finishing: Promise<void> | null = null;

  const startedAt = now();

  const show = (next: number): void => {
    const value = Math.max(shown, Math.min(100, Math.round(next)));
    if (value === shown) return;
    shown = value;
    options.onChange(shown);
  };

  const stepMs = (): number => {
    const seconds = options.size / bandwidth;
    const base = Math.max(MIN_TICK_MS, (seconds * 1000) / CEILING);
    return base * SLOWDOWN ** stage;
  };

  const tick = (): void => {
    if (stopped || releaseFinish) return;
    const at = THRESHOLDS[stage];
    if (at !== undefined && shown >= at) {
      if (!reportedSinceStage) stage += 1;
      reportedSinceStage = false;
    }
    if (shown < CEILING) show(shown + 1);
    if (stopped || releaseFinish) return;
    cancel = schedule(tick, stepMs());
  };

  if (enabled) cancel = schedule(tick, stepMs());

  return {
    report(percent) {
      if (stopped) return;
      const value = Math.max(0, Math.min(100, percent));
      if (value <= sent) return;
      sent = value;
      reportedSinceStage = true;
      if (value > shown) show(Math.min(value, CEILING));
      const elapsed = now() - startedAt;
      if (elapsed > 0 && value > 0) stage = 0;
    },
    finish() {
      if (stopped) return Promise.resolve();
      if (finishing) return finishing;
      cancel?.();
      cancel = null;
      finishing = new Promise<void>((resolve) => {
        releaseFinish = resolve;
        const left = 100 - shown;
        if (left <= 0) {
          releaseFinish = null;
          finishing = null;
          resolve();
          return;
        }
        const steps = Math.max(1, Math.round(FINISH_MS / TAIL_TICK_MS));
        const per = left / steps;
        let done = 0;
        const run = (): void => {
          if (stopped) {
            releaseFinish = null;
            resolve();
            return;
          }
          done += 1;
          show(shown + per);
          if (stopped || finishing === null) return;
          if (done >= steps || shown >= 100) {
            show(100);
            releaseFinish = null;
            finishing = null;
            resolve();
            return;
          }
          cancel = schedule(run, TAIL_TICK_MS);
        };
        cancel = schedule(run, TAIL_TICK_MS);
      });
      return finishing;
    },
    stop() {
      stopped = true;
      cancel?.();
      cancel = null;
      releaseFinish?.();
      releaseFinish = null;
      finishing = null;
    },
  };
}
