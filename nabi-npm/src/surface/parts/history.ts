import { hostOf, type Ask, type Nabi, type Toast } from '../../editor/index.js';
import {
  HISTORY_LIMIT,
  historyStorageAlive,
  readHistory,
  clearHistory,
  removeHistory,
  summarize,
  writeHistory,
  type HistoryRecord,
  type HistoryStorage,
} from '../../wings/local-history/local-history.js';

export function browserHistoryStorage(view: { localStorage?: Storage } | null | undefined): HistoryStorage | null {
  let storage: HistoryStorage | null = null;
  try {
    storage = view?.localStorage ?? null;
  } catch {
    return null;
  }
  return historyStorageAlive(storage) ? storage : null;
}

export interface HistoryMountOptions {
  readonly nabi: Nabi;
  readonly storage: HistoryStorage | null;
  readonly limit?: number;
  readonly minIntervalMs?: number;
  readonly now?: () => number;
}

export interface HistoryMount {
  snapshot(): boolean;
  alive(): boolean;
  list(): HistoryRecord[];
  restore(record: HistoryRecord): boolean;
  forget(): boolean;
  remove(sessionId: string): boolean;
  clear(): boolean;
  readonly sessionId: string;
  readonly ask: Ask;
  readonly toast: Toast;
  unmount(): void;
}

export function mountLocalHistory(options: HistoryMountOptions): HistoryMount {
  const { nabi, storage } = options;
  const limit = options.limit ?? HISTORY_LIMIT;
  const interval = options.minIntervalMs ?? 3000;
  const clock = options.now ?? ((): number => Date.now());
  let lastAt = 0;
  let trailing = false;
  let unmounted = false;
  let createdAt = 0;

  const write = (): boolean => {
    if (!storage) return false;
    const json = nabi.getJson();
    const at = clock();
    if (createdAt === 0) {
      createdAt = readHistory(storage).find((row) => row.sessionId === nabi.sessionId)?.createdAt ?? at;
    }
    const saved = writeHistory(
      storage,
      { sessionId: nabi.sessionId, summary: summarize(json), body: JSON.stringify(json), savedAt: at, createdAt },
      limit,
    );
    if (saved) {
      lastAt = at;
      trailing = false;
    }
    return saved;
  };

  const stop = nabi.onChange((change) => {
    if (!change.doc) return;
    trailing = true;
    if (interval > 0 && clock() - lastAt < interval) return;
    write();
  });

  return {
    snapshot: write,
    alive: () => historyStorageAlive(storage),
    list: () => (storage ? readHistory(storage) : []),
    restore(record) {
      const done = nabi.applyCommand('restoreHistory', { body: record.body });
      if (done && record.sessionId !== nabi.sessionId && storage) {
        createdAt = record.createdAt;
        lastAt = 0;
        trailing = true;
        if (write()) removeHistory(storage, record.sessionId);
      }
      return done;
    },
    forget: () => (storage ? removeHistory(storage, nabi.sessionId) : false),
    remove: (sessionId) => (storage ? removeHistory(storage, sessionId) : false),
    clear: () => (storage ? clearHistory(storage) : false),
    sessionId: nabi.sessionId,
    ask: hostOf(nabi).ask,
    toast: hostOf(nabi).toast,
    unmount() {
      if (unmounted) return;
      unmounted = true;
      stop();
      if (trailing) write();
    },
  };
}
