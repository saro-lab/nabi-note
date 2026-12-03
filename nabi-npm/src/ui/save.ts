import { Translations } from './parts/translation.js';
import type { LocaleInput } from '../locale/index.js';
import { localeDirection, makeTranslator, type Translator } from '../locale/index.js';
import { saveMark, today, NABI_FILE_EXTENSION } from '../io/index.js';
import type { FileMount, SaveFormat } from '../surface/index.js';
import { make } from './parts/dom.js';
import { makeGrid } from './parts/grid.js';
import { openScrim, type Scrim } from './parts/scrim.js';
import type { Overlay } from './overlay.js';

export interface SavePanelOptions {
  readonly file: FileMount;
  readonly surface: HTMLElement;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
}

export function extensionFor(formats: readonly SaveFormat[], at: number): string {
  const aimed = formats[at];
  if (aimed) return aimed.extension;
  return (
    formats.find((format) => format.extension === NABI_FILE_EXTENSION)?.extension ??
    formats[0]?.extension ??
    NABI_FILE_EXTENSION
  );
}

export function extWidth(formats: readonly SaveFormat[]): number {
  const lengths = formats.map((format) => format.extension.length);
  return lengths.length === 0 ? NABI_FILE_EXTENSION.length : Math.max(...lengths);
}

export function formatName(format: SaveFormat): string {
  const bare = format.extension.replace(/^\.+/, '');
  return (bare === '' ? format.id : bare).toLowerCase();
}

export function openSavePanel(options: SavePanelOptions): Overlay {
  const owner = options.surface.ownerDocument;
  const t = options.translator ?? makeTranslator(options.locale);
  const formats = options.file.formats();
  const copy = new Translations(t);
  const direction = localeDirection(t.locale);

  const card = make(owner, 'div', 'nabi-card nabi-save', {
    tabindex: '-1',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': t.t('save.title'),
    dir: direction,
  });
  const title = make(owner, 'div', 'nabi-save-title');
  title.textContent = t.t('save.title');

  const row = make(owner, 'div', 'nabi-save-name');
  const input = make(owner, 'input', 'nabi-input', {
    type: 'text',
    'aria-label': t.t('save.name'),
    placeholder: t.t('save.name'),
  }) as HTMLInputElement;
  input.value = `${today()} `;
  const ext = make(owner, 'span', 'nabi-save-ext');
  ext.style.setProperty('--nabi-save-ext-len', String(extWidth(formats)));
  row.append(input, ext);

  let active = true;
  let scrim: Scrim | null = null;

  let done = false;
  const put = (at: number): void => {
    const format = formats[at];
    if (!active || done || !format) return;
    done = true;
    options.file.saveAs(format.id, input.value);
    scrim?.close();
  };

  const paintExt = (at: number): void => {
    ext.textContent = extensionFor(formats, at);
  };

  try {
    copy.attribute(card, 'dir', () => localeDirection(t.locale));
    copy.attribute(card, 'aria-label', () => t.t('save.title'));
    copy.text(title, () => t.t('save.title'));
    copy.attribute(input, 'aria-label', () => t.t('save.name'));
    copy.attribute(input, 'placeholder', () => t.t('save.name'));
    const grid = makeGrid(owner, {
      prefix: 'nabi-save',
      get rtl() {
        return localeDirection(t.locale) === 'rtl';
      },
      translations: copy,
      aimBy: 'tab',
      cells: formats.map((format) => ({
        label: formatName(format),
        ...(saveMark(format.extension) !== '' ? { icon: saveMark(format.extension) } : {}),
        ...(format.lossy
          ? {
              get note() {
                return t.t('save.lossy');
              },
            }
          : {}),
        get ariaLabel() {
          return t.t('save.as', { ext: formatName(format) });
        },
      })),
      onAim: paintExt,
      onPick: put,
    });
    card.append(title, row, grid.list);

    input.addEventListener('keydown', (event) => {
      if (!active) return;
      event.stopPropagation();
      if (event.key === 'Tab') {
        grid.key(event);
        return;
      }
      if (event.key !== 'Enter') return;
      event.preventDefault();
      put(grid.aimed());
    });

    card.addEventListener('keydown', (event) => {
      grid.key(event);
    });

    paintExt(grid.aimed());
    scrim = openScrim(owner, {
      card,
      restore: options.surface,
      onClose: () => {
        active = false;
        copy.dispose();
      },
    });
    card.focus({ preventScroll: true });
    return { card, close: () => scrim?.close() };
  } catch (error) {
    copy.dispose();
    active = false;
    if (scrim) {
      try {
        scrim.close();
      } catch {}
    }
    throw error;
  }
}
