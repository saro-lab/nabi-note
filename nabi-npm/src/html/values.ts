import type { AttrValue } from '../schema/types.js';

export function text(value: AttrValue | undefined): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

const NAME_VALUE = /^[a-z][a-z0-9-]{0,15}$/;

export function name(value: AttrValue | undefined): string | undefined {
  const raw = text(value);
  return raw !== undefined && NAME_VALUE.test(raw) ? raw : undefined;
}

export function width(value: AttrValue | undefined): string | undefined {
  const raw = typeof value === 'number' ? value : Number(text(value));
  if (!Number.isFinite(raw)) return undefined;
  return String(Math.min(100, Math.max(1, Math.round(raw))));
}

export function span(value: AttrValue | undefined): string | undefined {
  const raw = typeof value === 'number' ? value : Number(text(value));
  if (!Number.isFinite(raw) || raw < 2) return undefined;
  return String(Math.min(1000, Math.floor(raw)));
}

const LANGUAGE = /^[a-z0-9+#.-]{1,20}$/;

export function language(value: AttrValue | undefined): string | undefined {
  const raw = text(value)?.toLowerCase();
  return raw !== undefined && LANGUAGE.test(raw) ? raw : undefined;
}
