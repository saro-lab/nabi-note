import type { LocaleInput } from '../locale/index.js';
import { iconHtml } from '../style/icon.js';
import { localeOf, makeTranslator, type LocaleText } from '../locale/index.js';

export const SORTABLE_ATTR = 'data-nabi-sortable';

export function hasMergedCells(table: Element): boolean {
  return [...table.querySelectorAll('[colspan], [rowspan]')].some(
    (cell) =>
      Number.parseInt(cell.getAttribute('colspan') ?? '1', 10) > 1 ||
      Number.parseInt(cell.getAttribute('rowspan') ?? '1', 10) > 1,
  );
}

const TEXT = {
  sort: {
    ko: '정렬',
    en: 'Sort',
    ja: '並べ替え',
    zh: '排序',
    de: 'Sortieren',
    fr: 'Trier',
    es: 'Ordenar',
    pt: 'Ordenar',
    ru: 'Сортировка',
    ar: 'فرز',
    hi: 'क्रमबद्ध करें',
    bn: 'সাজান',
    ur: 'ترتیب دیں',
    id: 'Urutkan',
    fa: 'مرتب‌سازی',
    mr: 'क्रमवारी लावा',
    vi: 'Sắp xếp',
    te: 'క్రమబద్ధీకరించండి',
    ha: 'Jera',
    tr: 'Sırala',
    sw: 'Panga',
    ta: 'வரிசைப்படுத்து',
    th: 'เรียงลำดับ',
    it: 'Ordina',
  },
  original: {
    ko: '원본',
    en: 'Original',
    ja: '元の順序',
    zh: '原始顺序',
    de: 'Ursprüngliche Reihenfolge',
    fr: 'Ordre d’origine',
    es: 'Orden original',
    pt: 'Ordem original',
    ru: 'Исходный порядок',
    ar: 'الترتيب الأصلي',
    hi: 'मूल क्रम',
    bn: 'মূল ক্রম',
    ur: 'اصل ترتیب',
    id: 'Urutan asli',
    fa: 'ترتیب اولیه',
    mr: 'मूळ क्रम',
    vi: 'Thứ tự ban đầu',
    te: 'అసలు క్రమం',
    ha: 'Jerin asali',
    tr: 'Özgün sıra',
    sw: 'Mpangilio wa awali',
    ta: 'அசல் வரிசை',
    th: 'ลำดับเดิม',
    it: 'Ordine originale',
  },
  descending: {
    ko: '내림차순',
    en: 'Descending',
    ja: '降順',
    zh: '降序',
    de: 'Absteigend',
    fr: 'Décroissant',
    es: 'Descendente',
    pt: 'Decrescente',
    ru: 'По убыванию',
    ar: 'تنازلي',
    hi: 'अवरोही',
    bn: 'অবরোহী',
    ur: 'نزولی',
    id: 'Menurun',
    fa: 'نزولی',
    mr: 'उतरता क्रम',
    vi: 'Giảm dần',
    te: 'అవరోహణ క్రమం',
    ha: 'Daga babba zuwa ƙarami',
    tr: 'Azalan',
    sw: 'Kushuka',
    ta: 'இறங்கு வரிசை',
    th: 'จากมากไปน้อย',
    it: 'Decrescente',
  },
  ascending: {
    ko: '오름차순',
    en: 'Ascending',
    ja: '昇順',
    zh: '升序',
    de: 'Aufsteigend',
    fr: 'Croissant',
    es: 'Ascendente',
    pt: 'Crescente',
    ru: 'По возрастанию',
    ar: 'تصاعدي',
    hi: 'आरोही',
    bn: 'আরোহী',
    ur: 'صعودی',
    id: 'Menaik',
    fa: 'صعودی',
    mr: 'चढता क्रम',
    vi: 'Tăng dần',
    te: 'ఆరోహణ క్రమం',
    ha: 'Daga ƙarami zuwa babba',
    tr: 'Artan',
    sw: 'Kupanda',
    ta: 'ஏறு வரிசை',
    th: 'จากน้อยไปมาก',
    it: 'Crescente',
  },
} as const satisfies Record<string, LocaleText>;

export type SortDirection = 'descending' | 'ascending';

export interface SortState {
  readonly column: number;
  readonly direction: SortDirection;
}

export function nextSortState(active: SortState | null, column: number): SortState | null {
  if (active?.column !== column) return { column, direction: 'descending' };
  return active.direction === 'descending' ? { column, direction: 'ascending' } : null;
}

const NUMBER = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;

function toNumber(value: string): number {
  return Number.parseFloat(value.replaceAll(',', ''));
}

export function rankRows(values: readonly string[], direction: SortDirection, locale: string): number[] {
  const filled = values.filter((value) => value !== '');
  const numeric = filled.length > 0 && filled.every((value) => NUMBER.test(value));
  let collator: Intl.Collator;
  try {
    collator = new Intl.Collator(localeOf(locale), { numeric: true });
  } catch {
    collator = new Intl.Collator(undefined, { numeric: true });
  }

  return values
    .map((_, index) => index)
    .sort((a, b) => {
      const left = values[a] as string;
      const right = values[b] as string;
      if (left === '' || right === '') return left === right ? 0 : left === '' ? 1 : -1;
      const order = numeric ? toNumber(left) - toNumber(right) : collator.compare(left, right);
      return direction === 'ascending' ? order : -order;
    });
}

export interface TableSortOptions {
  readonly locale?: LocaleInput;
  readonly tables?: 'marked' | 'all';
}

function attachOne(table: HTMLTableElement, locale: LocaleInput): (() => void) | null {
  if (hasMergedCells(table)) return null;

  const rows = [...table.rows];
  const header = rows[0];
  const body = rows.slice(1);
  if (!header || body.length === 0) return null;

  const parent = body[0]?.parentElement;
  if (!parent || body.some((row) => row.parentElement !== parent)) return null;

  const original = [...body];
  let renderedSequence = [...parent.children];
  const owner = table.ownerDocument;
  const t = makeTranslator(locale);
  const label = (key: keyof typeof TEXT): string => t.pick(TEXT[key], key);

  let active: SortState | null = null;
  const buttons: HTMLButtonElement[] = [];
  const buttonCells = new Map<HTMLButtonElement, HTMLTableCellElement>();
  const buttonClicks = new Map<HTMLButtonElement, () => void>();
  const aria = new Map<HTMLTableCellElement, string | null>();

  const render = (): void => {
    for (const [column, button] of buttons.entries()) {
      const state = active?.column === column ? active.direction : null;
      const name = label(state ?? 'original');
      button.innerHTML = iconHtml(`viewer-sort-${state ?? 'original'}`, `sort-${state ?? 'original'}`);
      button.setAttribute('aria-label', `${label('sort')}: ${name}`);
      button.dataset['nabiTip'] = name;
      button.toggleAttribute('data-nabi-sort-active', state !== null);
      const cell = buttonCells.get(button);
      if (!cell) continue;
      if (!aria.has(cell)) aria.set(cell, cell.getAttribute('aria-sort'));
      cell.setAttribute('aria-sort', state ?? 'none');
    }
  };

  const apply = (): void => {
    const order = active
      ? rankRows(
          original.map((row) => row.cells[(active as SortState).column]?.textContent?.trim() ?? ''),
          active.direction,
          t.locale,
        ).map((index) => original[index] as HTMLTableRowElement)
      : original;
    for (const row of order) parent.append(row);
    renderedSequence = [...parent.children];
  };

  let stopLocale = (): void => {};
  const detach = (): void => {
    stopLocale();
    const current = [...parent.children];
    if (current.length === renderedSequence.length && current.every((node, at) => node === renderedSequence[at])) {
      for (const row of original) parent.append(row);
    }
    for (const button of buttons) {
      const cell = buttonCells.get(button);
      const before = cell ? aria.get(cell) : undefined;
      if (
        cell &&
        cell.getAttribute('aria-sort') === (active?.column === buttons.indexOf(button) ? active.direction : 'none')
      ) {
        if (before === null) cell.removeAttribute('aria-sort');
        else if (before !== undefined) cell.setAttribute('aria-sort', before);
      }
      const click = buttonClicks.get(button);
      if (click) button.removeEventListener('click', click);
      button.remove();
    }
  };

  try {
    for (const [column, cell] of [...header.cells].entries()) {
      const button = owner.createElement('button');
      button.type = 'button';
      button.className = 'nabi-sort';
      const click = (): void => {
        active = nextSortState(active, column);
        apply();
        render();
      };
      button.addEventListener('click', click);
      buttons.push(button);
      buttonCells.set(button, cell);
      buttonClicks.set(button, click);
      cell.append(button);
    }
    render();
    stopLocale = t.onChange?.(render) ?? (() => {});
  } catch (error) {
    detach();
    throw error;
  }
  return detach;
}

export function attachTableSort(root: HTMLElement, options: TableSortOptions = {}): () => void {
  const owner = root.ownerDocument;
  const locale = options.locale ?? owner.documentElement.lang ?? '';
  const selector = options.tables === 'all' ? 'table' : `table[${SORTABLE_ATTR}]`;
  const tables = [...(root.matches(selector) ? [root] : []), ...root.querySelectorAll(selector)] as HTMLTableElement[];

  const detachers: (() => void)[] = [];
  try {
    for (const table of tables) {
      const detach = attachOne(table, locale);
      if (detach) detachers.push(detach);
    }
  } catch (error) {
    for (const detach of detachers.reverse()) {
      try {
        detach();
      } catch {}
    }
    throw error;
  }

  return () => {
    for (const detach of detachers) detach();
  };
}
