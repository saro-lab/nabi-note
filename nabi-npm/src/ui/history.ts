import { Translations } from './parts/translation.js';
import type { LocaleInput } from '../locale/index.js';
import { iconHtml } from '../style/icon.js';
import type { HistoryMount } from '../surface/index.js';
import { exactTime, historyView, showsCreated, type HistoryRecord } from '../wings/local-history/local-history.js';
import { localeDirection, localeValue, makeTranslator, type Translator } from '../locale/index.js';
import { make } from './parts/dom.js';
import { openScrim, type Scrim } from './parts/scrim.js';
import type { Overlay } from './overlay.js';

export interface HistoryPanelOptions {
  readonly history: HistoryMount;
  readonly surface: HTMLElement;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
  readonly render: (record: HistoryRecord) => string;
  readonly sessionId?: string;
}

const BLOCKED_MS = 6000;

function ago(t: Translator, from: number, now: number): string {
  const sec = Math.max(0, Math.round((now - from) / 1000));
  if (sec < 60) return t.t('history.now');
  const min = Math.round(sec / 60);
  if (min < 60) return t.t('history.minutes', { n: min });
  const hour = Math.round(min / 60);
  if (hour < 24) return t.t('history.hours', { n: hour });
  return t.t('history.days', { n: Math.round(hour / 24) });
}

export function openHistoryPanel(options: HistoryPanelOptions): Overlay | null {
  const owner = options.surface.ownerDocument;
  const t = options.translator ?? makeTranslator(options.locale);
  const stamp = (): string => (options.locale === undefined ? t.locale : localeValue(options.locale));
  const copy = new Translations(t);
  const rowsCopy = new Translations(t);
  const now = Date.now();

  if (historyView(options.history.alive(), options.history.list()) === 'blocked') {
    options.history.toast('warn', t.t('history.blocked'), BLOCKED_MS);
    return null;
  }

  const card = make(owner, 'div', 'nabi-card nabi-history', {
    tabindex: '-1',
    'aria-label': t.t('history.title'),
    dir: localeDirection(t.locale),
  });
  const head = make(owner, 'div', 'nabi-history-head');
  const title = make(owner, 'div', 'nabi-history-title');
  title.textContent = t.t('history.title');
  head.append(title);

  const list = make(owner, 'div', 'nabi-history-list');
  card.append(head, list);

  let disposed = false;
  let scrim: Scrim | null = null;
  let preview: Scrim | null = null;
  let previewBody: HTMLElement | null = null;
  let previewGeneration = 0;
  const close = (): void => scrim?.close();
  const closePreview = (): void => {
    const active = preview;
    if (active) active.close();
  };

  const corner = make(owner, 'div', 'nabi-history-corner');
  const wipe = make(owner, 'button', 'nabi-btn', {
    type: 'button',
    'aria-label': t.t('history.clear'),
    'data-nabi-tip': t.t('history.clear'),
  }) as HTMLButtonElement;
  wipe.innerHTML = iconHtml('panel-history-clear', 'delete');
  const shut = make(owner, 'button', 'nabi-btn', {
    type: 'button',
    'aria-label': t.t('close'),
    'data-nabi-tip': t.t('close'),
  }) as HTMLButtonElement;
  shut.innerHTML = iconHtml('panel-history-close', 'close');
  corner.append(wipe, shut);
  card.append(corner);
  shut.addEventListener('click', close);

  let asking = false;
  const wipeIf = async (key: string, run: () => boolean): Promise<void> => {
    if (disposed || asking) return;
    asking = true;
    try {
      if (!(await options.history.ask.confirm(t.t(key)))) return;
      if (disposed) return;
      run();
      if (!disposed) draw();
    } finally {
      asking = false;
    }
  };

  const draw = (): void => {
    if (disposed) return;
    rowsCopy.clear();
    list.replaceChildren();
    const drawn = options.history.list();
    if (historyView(true, drawn) === 'empty') {
      const empty = make(owner, 'div', 'nabi-history-empty');
      rowsCopy.text(empty, () => t.t('history.empty'));
      list.append(empty);
      return;
    }

    for (const record of drawn) {
      const row = make(owner, 'div', 'nabi-history-row');
      const mine = options.sessionId !== undefined && record.sessionId === options.sessionId;

      const open = make(owner, 'button', 'nabi-history-open', { type: 'button' }) as HTMLButtonElement;
      const summary = make(owner, 'div', 'nabi-history-summary');
      summary.textContent = record.summary;
      const when = make(owner, 'div', 'nabi-history-when');
      const time = make(owner, 'div', 'nabi-history-time', {
        'data-nabi-tip': exactTime(record.savedAt, stamp()),
      });
      rowsCopy.text(time, () => ago(t, record.savedAt, now));
      rowsCopy.attribute(time, 'data-nabi-tip', () => exactTime(record.savedAt, stamp()));
      when.append(time);
      if (showsCreated(record)) {
        const born = make(owner, 'div', 'nabi-history-made', {
          'data-nabi-tip': exactTime(record.createdAt, stamp()),
        });
        rowsCopy.text(born, () => t.t('history.created', { when: ago(t, record.createdAt, now) }));
        rowsCopy.attribute(born, 'data-nabi-tip', () => exactTime(record.createdAt, stamp()));
        when.append(born);
      }
      if (mine) {
        const here = make(owner, 'div', 'nabi-history-here');
        rowsCopy.text(here, () => t.t('history.current'));
        when.append(here);
      }
      open.append(summary, when);
      open.disabled = mine;
      open.addEventListener('click', () => {
        if (disposed) return;
        options.history.restore(record);
        close();
      });

      const view = make(owner, 'button', 'nabi-btn nabi-history-tool', {
        type: 'button',
        'aria-label': t.t('preview'),
        'data-nabi-tip': t.t('preview'),
      }) as HTMLButtonElement;
      view.innerHTML = iconHtml('panel-history-preview', 'history-preview');
      rowsCopy.button(view, () => t.t('preview'));
      view.addEventListener('click', () => {
        if (disposed) return;
        const generation = ++previewGeneration;
        closePreview();
        const body = make(owner, 'div', 'nabi-card nabi-content nabi-history-preview', {
          'aria-label': t.t('preview'),
          dir: localeDirection(t.locale),
        });
        body.innerHTML = options.render(record);
        for (const link of body.querySelectorAll<HTMLAnchorElement>('a[href]')) {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        previewBody = body;
        if (disposed || generation !== previewGeneration || !scrim?.root.isConnected) return;
        let opened: Scrim | null = null;
        opened = openScrim(owner, {
          card: body,
          restore: card,
          onClose: () => {
            if (preview === opened) {
              preview = null;
              previewBody = null;
            }
          },
        });
        if (disposed || generation !== previewGeneration || !scrim?.root.isConnected) {
          opened.close();
          return;
        }
        preview = opened;
      });

      const drop = make(owner, 'button', 'nabi-btn nabi-history-tool', {
        type: 'button',
        'aria-label': t.t('history.remove'),
        'data-nabi-tip': t.t('history.remove'),
      }) as HTMLButtonElement;
      drop.innerHTML = iconHtml('panel-history-delete', 'delete');
      rowsCopy.button(drop, () => t.t('history.remove'));
      drop.addEventListener('click', () => {
        if (disposed) return;
        void wipeIf('history.removeAsk', () => options.history.remove(record.sessionId));
      });

      row.append(open, view, drop);
      list.append(row);
    }
  };

  wipe.addEventListener('click', () => {
    if (disposed) return;
    void wipeIf('history.clearAsk', () => options.history.clear());
  });

  try {
    copy.attribute(card, 'dir', () => localeDirection(t.locale));
    copy.attribute(card, 'aria-label', () => t.t('history.title'));
    copy.text(title, () => t.t('history.title'));
    copy.button(wipe, () => t.t('history.clear'));
    copy.button(shut, () => t.t('close'));
    copy.add(() => {
      previewBody?.setAttribute('aria-label', t.t('preview'));
      previewBody?.setAttribute('dir', localeDirection(t.locale));
    });
    draw();
    scrim = openScrim(owner, {
      card,
      restore: options.surface,
      onClose: () => {
        disposed = true;
        copy.dispose();
        rowsCopy.dispose();
        previewGeneration += 1;
        try {
          closePreview();
        } catch {}
        preview = null;
      },
    });
    card.focus();
    return { card, close };
  } catch (error) {
    copy.dispose();
    rowsCopy.dispose();
    disposed = true;
    try {
      scrim?.close();
    } catch {}
    try {
      closePreview();
    } catch {}
    throw error;
  }
}
