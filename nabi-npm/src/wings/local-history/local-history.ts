import { $fromJson } from '../../schema/index.js';
import { caretAt, docStart } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import type { Wing } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';

export interface HistoryRecord {
  readonly sessionId: string;
  readonly summary: string;
  readonly body: string;
  readonly savedAt: number;
  readonly createdAt: number;
}

export interface HistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const HISTORY_KEY = 'nabi-note.history';
export const HISTORY_LIMIT = 20;
const SUMMARY_LENGTH = 80;

export function summarize(json: unknown, limit = SUMMARY_LENGTH): string {
  let out = '';
  const walk = (value: unknown): void => {
    if (out.length >= limit) return;
    if (typeof value === 'string') {
      out += out === '' || out.endsWith(' ') ? value : ` ${value}`;
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (typeof value === 'object' && value !== null) walk((value as { ch?: unknown }).ch);
  };
  walk(json);
  const text = out.replace(/\s+/g, ' ').trim();
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export function historyStorageAlive(storage: HistoryStorage | null | undefined): boolean {
  if (!storage) return false;
  try {
    storage.getItem(HISTORY_KEY);
    return true;
  } catch {
    return false;
  }
}

export type HistoryView = 'blocked' | 'empty' | 'rows';

export function historyView(alive: boolean, rows: readonly HistoryRecord[]): HistoryView {
  if (!alive) return 'blocked';
  return rows.length === 0 ? 'empty' : 'rows';
}

export const HISTORY_CREATED_GAP = 60_000;

export function showsCreated(record: HistoryRecord, gap = HISTORY_CREATED_GAP): boolean {
  return record.savedAt - record.createdAt >= gap;
}

export function exactTime(at: number, locale?: string): string {
  const date = new Date(at);
  try {
    return new Intl.DateTimeFormat(locale === '' ? undefined : locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 19).replace('T', ' ');
  }
}

export function readHistory(storage: HistoryStorage): HistoryRecord[] {
  let raw: string | null = null;
  try {
    raw = storage.getItem(HISTORY_KEY);
  } catch {
    return [];
  }
  if (raw === null || raw === '') return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const out: HistoryRecord[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Partial<HistoryRecord>;
    if (typeof record.sessionId !== 'string' || typeof record.body !== 'string') continue;
    const savedAt = typeof record.savedAt === 'number' ? record.savedAt : 0;
    out.push({
      sessionId: record.sessionId,
      summary: typeof record.summary === 'string' ? record.summary : '',
      body: record.body,
      savedAt,
      createdAt: typeof record.createdAt === 'number' ? record.createdAt : savedAt,
    });
  }
  return out.sort((a, b) => b.savedAt - a.savedAt).slice(0, HISTORY_LIMIT);
}

export function writeHistory(storage: HistoryStorage, record: HistoryRecord, limit = HISTORY_LIMIT): boolean {
  const rest = readHistory(storage).filter((row) => row.sessionId !== record.sessionId);
  const next = [record, ...rest].sort((a, b) => b.savedAt - a.savedAt).slice(0, limit);
  try {
    storage.setItem(HISTORY_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function removeHistory(storage: HistoryStorage, sessionId: string): boolean {
  const next = readHistory(storage).filter((row) => row.sessionId !== sessionId);
  try {
    storage.setItem(HISTORY_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function clearHistory(storage: HistoryStorage): boolean {
  try {
    storage.removeItem(HISTORY_KEY);
    return true;
  } catch {
    return false;
  }
}

const restoreHistory: Command = (_doc, _sel, args, env) => {
  const raw = args['body'];
  const json = typeof raw === 'string' ? safeParse(raw) : raw;
  if (json === undefined) return null;
  const parsed = $fromJson(json, env);
  if (!parsed) return null;
  const start = docStart(parsed, env) ?? { path: [0], offset: 0 };
  return { doc: parsed, selection: caretAt(start) };
};

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const HISTORY_NAME: LocaleText = {
  ko: '로컬 히스토리',
  en: 'Local history',
  ja: 'ローカル履歴',
  zh: '本地历史',
  de: 'Lokaler Verlauf',
  fr: 'Historique local',
  es: 'Historial local',
  pt: 'Histórico local',
  ru: 'Локальная история',
  ar: 'السجل المحلي',
  hi: 'स्थानीय इतिहास',
  bn: 'স্থানীয় ইতিহাস',
  ur: 'مقامی تاریخ',
  id: 'Riwayat lokal',
};

const HISTORY_ICON = 'local-history-history';

export const localHistoryWing: Wing = {
  w: 'localHistory',
  place: 'tool',
  basic: true,
  commands: { restoreHistory },
  button: {
    group: 'file',
    icon: HISTORY_ICON,
    label: HISTORY_NAME,
    action: { kind: 'host' },
  },
};
