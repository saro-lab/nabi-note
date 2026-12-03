import { Translations } from './parts/translation.js';
import type { LocaleInput } from '../locale/index.js';
import type { ChooseOption } from '../editor/index.js';
import { localeDirection, makeTranslator } from '../locale/index.js';
import type { Translator } from '../locale/index.js';
import { make } from './parts/dom.js';
import { GRID_COLS, gridStep, initialChoice, makeGrid } from './parts/grid.js';
import { openScrim } from './parts/scrim.js';

export interface ChoosePanelOptions {
  readonly question: string;
  readonly options: readonly ChooseOption[];
  readonly surface: HTMLElement;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
}

export { gridStep, initialChoice };
export const CHOOSE_COLS = GRID_COLS;

export function openChoosePanel(options: ChoosePanelOptions): Promise<number> {
  const owner = options.surface.ownerDocument;
  const t = options.translator ?? makeTranslator(options.locale);
  const direction = localeDirection(t.locale);
  const copy = new Translations(t);

  return new Promise<number>((resolve) => {
    let answered = false;
    const answer = (at: number): void => {
      if (answered) return;
      answered = true;
      resolve(at);
    };

    const card = make(owner, 'div', 'nabi-card nabi-choose', {
      tabindex: '-1',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': options.question,
      dir: direction,
    });
    const title = make(owner, 'div', 'nabi-choose-title');
    title.textContent = options.question;

    let scrim: ReturnType<typeof openScrim> | null = null;

    try {
      copy.attribute(card, 'dir', () => localeDirection(t.locale));
      copy.attribute(card, 'aria-label', () => options.question);
      copy.text(title, () => options.question);
      const grid = makeGrid(owner, {
        prefix: 'nabi-choose',
        get rtl() {
          return localeDirection(t.locale) === 'rtl';
        },
        translations: copy,
        cells: options.options.map((choice) => ({
          get label() {
            return choice.label;
          },
          ...(choice.icon !== undefined && choice.icon !== '' ? { icon: choice.icon } : {}),
        })),
        onPick: (at) => {
          answer(at);
          scrim?.close();
        },
      });
      card.append(title, grid.list);

      card.addEventListener('keydown', (event) => {
        grid.key(event);
      });

      scrim = openScrim(owner, {
        card,
        restore: options.surface,
        onClose: () => {
          copy.dispose();
          answer(-1);
        },
      });
      card.focus({ preventScroll: true });
    } catch (error) {
      copy.dispose();
      scrim?.close();
      throw error;
    }
  });
}
