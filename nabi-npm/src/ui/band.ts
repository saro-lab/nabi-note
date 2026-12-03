export interface Rect {
  readonly top: number;
  readonly bottom: number;
}

export interface Band {
  readonly top: number;
  readonly bottom: number;
}

export const BAND_MARGIN = 28;

export function bandOf(chromeBottom: number | null, viewport: Rect): Band {
  const top = chromeBottom === null ? viewport.top : Math.max(viewport.top, chromeBottom);
  return { top, bottom: viewport.bottom };
}

export function bandFix(caret: Rect, band: Band, limit: number): number {
  const height = Math.max(0, band.bottom - band.top);
  if (height <= 0) return 0;
  const caretHeight = Math.max(0, caret.bottom - caret.top);
  const margin = Math.min(BAND_MARGIN, caretHeight === 0 ? BAND_MARGIN : caretHeight);

  if (caretHeight >= height) return clamp(caret.top - band.top, limit);

  if (caret.top < band.top + margin) return clamp(caret.top - (band.top + margin), limit);
  if (caret.bottom > band.bottom - margin) return clamp(caret.bottom - (band.bottom - margin), limit);
  return 0;
}

export function revealFix(caret: Rect, band: Band, limit: number): number {
  const delta = bandFix(caret, band, limit);
  return delta < 0 ? delta : 0;
}

export const REVEAL_STEPS = 3;

export function revealWalk(
  steps: number,
  look: () => { readonly caret: Rect; readonly band: Band; readonly limit: number } | null,
  push: (delta: number) => number,
): number {
  let total = 0;
  let last = Number.POSITIVE_INFINITY;
  for (let step = 0; step < steps; step += 1) {
    const seen = look();
    if (seen === null) break;
    const delta = revealFix(seen.caret, seen.band, seen.limit);
    if (delta === 0) break;
    if (Math.abs(delta) >= last) break;
    last = Math.abs(delta);
    const moved = push(delta);
    total += moved;
    if (moved === 0) break;
  }
  return total;
}

function underFix(caret: Rect, band: Band, limit: number): number {
  if (caret.top < band.top) return revealFix(caret, band, limit);
  const height = Math.max(0, band.bottom - band.top);
  if (height <= 0) return 0;
  const caretHeight = Math.max(0, caret.bottom - caret.top);
  const margin = Math.min(BAND_MARGIN, caretHeight === 0 ? BAND_MARGIN : caretHeight);
  const over = caret.bottom - (band.bottom - margin);
  if (over <= 0) return revealFix(caret, band, limit);
  const room = caret.top - band.top;
  const safe = Math.min(over, Math.max(0, room));
  return safe > 0 ? clamp(safe, limit) : 0;
}

function placeFix(caret: Rect, band: Band, limit: number): number {
  const height = Math.max(0, band.bottom - band.top);
  if (height <= 0) return 0;
  const caretHeight = Math.max(0, caret.bottom - caret.top);
  const margin = Math.min(BAND_MARGIN, caretHeight === 0 ? BAND_MARGIN : caretHeight);
  const delta = caret.top - (band.top + margin);
  return delta > 0 ? clamp(delta, limit) : 0;
}

function walkWith(
  steps: number,
  look: () => { readonly caret: Rect; readonly band: Band; readonly limit: number } | null,
  push: (delta: number) => number,
  fix: (caret: Rect, band: Band, limit: number) => number,
): number {
  let total = 0;
  let last = Number.POSITIVE_INFINITY;
  for (let step = 0; step < steps; step += 1) {
    const seen = look();
    if (seen === null) break;
    const delta = fix(seen.caret, seen.band, seen.limit);
    if (delta === 0) break;
    if (Math.abs(delta) >= last) break;
    last = Math.abs(delta);
    const moved = push(delta);
    total += moved;
    if (moved === 0) break;
  }
  return total;
}

export function underWalk(
  steps: number,
  look: () => { readonly caret: Rect; readonly band: Band; readonly limit: number } | null,
  push: (delta: number) => number,
): number {
  return walkWith(steps, look, push, underFix);
}

export function placeWalk(
  steps: number,
  look: () => { readonly caret: Rect; readonly band: Band; readonly limit: number } | null,
  push: (delta: number) => number,
): number {
  return walkWith(steps, look, push, placeFix);
}

export const KEYBOARD_STEPS = 5;

function clamp(delta: number, limit: number): number {
  const cap = Math.max(0, limit);
  if (delta > cap) return cap;
  if (delta < -cap) return -cap;
  return delta;
}

export function isIos(agent: string, platform: string, maxTouchPoints: number): boolean {
  if (/iPad|iPhone|iPod/.test(agent)) return true;
  return /Mac/.test(platform) && maxTouchPoints > 1;
}
