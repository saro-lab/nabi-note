import { BASE_LABEL, HIGHLIGHT_LABELS } from '../value-labels.js';
import { isWrapper, runsOf, type Attrs, type NabiDoc } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import {
  comparePositions,
  holderLength,
  holders,
  nodeAt,
  setMark,
  sliceRuns,
  terminalOf,
  type EditEnv,
  type Position,
} from '../../doc/index.js';
import { isCollapsed, ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import { markSpanAt, valueMark, type Wing, type WingChoice } from '../../wing/index.js';
import type { MdBuilder } from '../../io/index.js';
import type { LocaleText } from '../../locale/index.js';

const HIGHLIGHT_NAME: LocaleText = {
  ko: '형광펜',
  en: 'Highlight',
  ja: '蛍光ペン',
  zh: '荧光笔',
  de: 'Textmarker',
  fr: 'Surligneur',
  es: 'Resaltador',
  pt: 'Realce',
  ru: 'Маркер',
  ar: 'تمييز',
  hi: 'हाइलाइट',
  bn: 'হাইলাইট',
  ur: 'نمایاں',
  id: 'Stabilo',
};
const TEXT_COLOR_NAME: LocaleText = {
  ko: '글자색',
  en: 'Text color',
  ja: '文字色',
  zh: '文字颜色',
  de: 'Textfarbe',
  fr: 'Couleur du texte',
  es: 'Color del texto',
  pt: 'Cor do texto',
  ru: 'Цвет текста',
  ar: 'لون النص',
  hi: 'टेक्स्ट का रंग',
  bn: 'লেখার রং',
  ur: 'متن کا رنگ',
  id: 'Warna teks',
};
const FONT_SIZE_NAME: LocaleText = {
  ko: '글자 크기',
  en: 'Text size',
  ja: '文字サイズ',
  zh: '文字大小',
  de: 'Schriftgröße',
  fr: 'Taille du texte',
  es: 'Tamaño del texto',
  pt: 'Tamanho da letra',
  ru: 'Размер текста',
  ar: 'حجم الخط',
  hi: 'टेक्स्ट का आकार',
  bn: 'অক্ষরের আকার',
  ur: 'حروف کا سائز',
  id: 'Ukuran huruf',
};
const TYPEFACE_NAME: LocaleText = {
  ko: '서체',
  en: 'Typeface',
  ja: '書体',
  zh: '字体',
  de: 'Schriftart',
  fr: 'Police',
  es: 'Tipografía',
  pt: 'Tipo de letra',
  ru: 'Гарнитура',
  ar: 'نوع الخط',
  hi: 'फ़ॉन्ट',
  bn: 'ফন্ট',
  ur: 'فونٹ',
  id: 'Jenis huruf',
};

export const HIGHLIGHT_COLORS: readonly string[] = ['yellow', 'green', 'cyan', 'pink', 'purple', 'orange'];
export const TEXT_COLORS: readonly string[] = ['green', 'coral', 'violet', 'amber', 'blue'];
export const FONT_SIZES: readonly string[] = ['xs', 'sm', 'lg', 'xl'];
export const TYPEFACES: readonly string[] = ['sans', 'serif', 'mono', 'cursive'];

function valueOver(
  doc: NabiDoc,
  start: Position,
  end: Position,
  w: string,
  key: string,
  env: EditEnv,
): string | undefined {
  const terminal = terminalOf(env);
  let found: string | undefined;
  let seen = false;
  for (const { path, node } of holders(doc, env)) {
    if (isWrapper(node, env)) continue;
    const length = holderLength(node, env);
    if (comparePositions({ path, offset: length }, start) <= 0) continue;
    if (comparePositions({ path, offset: 0 }, end) >= 0) continue;
    const samePathAs = (p: Position): boolean => p.path.length === path.length && p.path.every((v, i) => v === path[i]);
    const from = samePathAs(start) ? start.offset : 0;
    const to = samePathAs(end) ? end.offset : length;
    if (from >= to) continue;
    for (const run of sliceRuns(runsOf(node, terminal), from, to)) {
      if (run.kind !== 'text') continue;
      const mark = run.marks.find((m) => m.w === w);
      const value = mark?.a?.[key];
      if (typeof value !== 'string') return undefined;
      if (!seen) {
        found = value;
        seen = true;
      } else if (found !== value) return undefined;
    }
  }
  return seen ? found : undefined;
}

type CollapsedScope = 'mark' | 'paragraph';

function setValueCommand(w: string, key: string, values: readonly string[], scope: CollapsedScope = 'mark'): Command {
  const allowed = new Set(values);
  return (doc, sel, args, env) => {
    const value = args[key];
    if (typeof value !== 'string' || !allowed.has(value)) return null;

    let aimed = sel;
    if (isCollapsed(sel)) {
      if (scope === 'paragraph') {
        const holder = nodeAt(doc, sel.focus.path);
        const length = holder ? holderLength(holder, env) : 0;
        if (length === 0) return { doc, selection: sel, arm: { w, a: { [key]: value }, ch: [] } };
        aimed = {
          anchor: { path: sel.focus.path, offset: 0 },
          focus: { path: sel.focus.path, offset: length },
        };
      } else {
        const span = markSpanAt(doc, sel.focus, w, env);
        if (!span) return { doc, selection: sel, arm: { w, a: { [key]: value }, ch: [] } };
        aimed = span.selection;
      }
    }

    const [start, end] = ordered(aimed);
    const current = valueOver(doc, start, end, w, key, env);
    const strip = args['toggleCurrent'] === true && isCollapsed(sel) ? current !== undefined : current === value;
    const a: Attrs | null = strip ? null : { [key]: value };
    const r = setMark(doc, { anchor: start, focus: end }, w, a, env);
    if (aimed !== sel) {
      const after = strip ? null : markSpanAt(r.doc, sel.focus, w, env);
      const fused =
        after !== null &&
        (comparePositions(after.selection.anchor, start) < 0 || comparePositions(after.selection.focus, end) > 0);
      return { doc: r.doc, selection: fused ? { anchor: start, focus: end } : sel };
    }
    return { doc: r.doc, selection: { anchor: r.anchor ?? r.caret, focus: r.caret } };
  };
}

function rejectUnknown(tag: string, attr: string, values: readonly string[]): NonNullable<Wing['claim']> {
  const allowed = new Set(values);
  return (el, inner) => {
    if (el.tag !== tag) return null;
    const raw = el.attrs[attr];
    if (raw === undefined || raw === '' || allowed.has(raw)) return null;
    return inner(false);
  };
}

const TEXT_COLOR_ICON = 'values-text-color';

const HIGHLIGHT_ICON = 'values-highlight';

const FONT_SIZE_ICON = 'values-font-size';

const TYPEFACE_ICON = 'values-typeface';

const HIGHLIGHT_SWATCH: Readonly<Record<string, string>> = Object.fromEntries(
  ['yellow', 'green', 'cyan', 'pink', 'purple', 'orange'].map((name) => [name, `var(--nabi-hl-${name})`]),
);
const TEXT_SWATCH: Readonly<Record<string, string>> = Object.fromEntries(
  ['green', 'coral', 'violet', 'amber', 'blue'].map((name) => [name, `var(--nabi-tc-${name})`]),
);

const TEXT_LABELS: Readonly<Record<string, LocaleText>> = {
  green: {
    ko: '초록',
    en: 'Green',
    ja: '緑',
    zh: '绿色',
    de: 'Grün',
    fr: 'Vert',
    es: 'Verde',
    pt: 'Verde',
    ru: 'Зелёный',
    ar: 'أخضر',
    hi: 'हरा',
    bn: 'সবুজ',
    ur: 'سبز',
    id: 'Hijau',
  },
  coral: {
    ko: '코랄',
    en: 'Coral',
    ja: 'サンゴ色',
    zh: '珊瑚色',
    de: 'Koralle',
    fr: 'Corail',
    es: 'Coral',
    pt: 'Coral',
    ru: 'Коралловый',
    ar: 'مرجاني',
    hi: 'मूंगा',
    bn: 'প্রবাল',
    ur: 'مونگا',
    id: 'Koral',
  },
  violet: {
    ko: '보라',
    en: 'Violet',
    ja: '紫',
    zh: '紫色',
    de: 'Violett',
    fr: 'Violet',
    es: 'Violeta',
    pt: 'Violeta',
    ru: 'Фиолетовый',
    ar: 'بنفسجي',
    hi: 'बैंगनी',
    bn: 'বেগুনি',
    ur: 'بنفشی',
    id: 'Ungu',
  },
  amber: {
    ko: '호박',
    en: 'Amber',
    ja: '琥珀色',
    zh: '琥珀色',
    de: 'Bernstein',
    fr: 'Ambre',
    es: 'Ámbar',
    pt: 'Âmbar',
    ru: 'Янтарный',
    ar: 'كهرماني',
    hi: 'अंबर',
    bn: 'অ্যাম্বার',
    ur: 'کہربائی',
    id: 'Ambar',
  },
  blue: {
    ko: '파랑',
    en: 'Blue',
    ja: '青',
    zh: '蓝色',
    de: 'Blau',
    fr: 'Bleu',
    es: 'Azul',
    pt: 'Azul',
    ru: 'Синий',
    ar: 'أزرق',
    hi: 'नीला',
    bn: 'নীল',
    ur: 'نیلا',
    id: 'Biru',
  },
};
const SIZE_LABELS: Readonly<Record<string, LocaleText>> = {
  xs: {
    ko: '아주 작게',
    en: 'Extra small',
    ja: '最小',
    zh: '特小',
    de: 'Sehr klein',
    fr: 'Très petit',
    es: 'Muy pequeño',
    pt: 'Muito pequeno',
    ru: 'Очень мелкий',
    ar: 'صغير جدًا',
    hi: 'बहुत छोटा',
    bn: 'খুব ছোট',
    ur: 'بہت چھوٹا',
    id: 'Sangat kecil',
  },
  sm: {
    ko: '작게',
    en: 'Small',
    ja: '小',
    zh: '小',
    de: 'Klein',
    fr: 'Petit',
    es: 'Pequeño',
    pt: 'Pequeno',
    ru: 'Мелкий',
    ar: 'صغير',
    hi: 'छोटा',
    bn: 'ছোট',
    ur: 'چھوٹا',
    id: 'Kecil',
  },
  lg: {
    ko: '크게',
    en: 'Large',
    ja: '大',
    zh: '大',
    de: 'Groß',
    fr: 'Grand',
    es: 'Grande',
    pt: 'Grande',
    ru: 'Крупный',
    ar: 'كبير',
    hi: 'बड़ा',
    bn: 'বড়',
    ur: 'بڑا',
    id: 'Besar',
  },
  xl: {
    ko: '아주 크게',
    en: 'Extra large',
    ja: '最大',
    zh: '特大',
    de: 'Sehr groß',
    fr: 'Très grand',
    es: 'Muy grande',
    pt: 'Muito grande',
    ru: 'Очень крупный',
    ar: 'كبير جدًا',
    hi: 'बहुत बड़ा',
    bn: 'খুব বড়',
    ur: 'بہت بڑا',
    id: 'Sangat besar',
  },
};
const FACE_LABELS: Readonly<Record<string, LocaleText>> = {
  sans: {
    ko: '산세리프',
    en: 'Sans serif',
    ja: 'ゴシック体',
    zh: '无衬线',
    de: 'Serifenlos',
    fr: 'Sans empattement',
    es: 'Sin serifa',
    pt: 'Sem serifa',
    ru: 'Без засечек',
    ar: 'غير مذيل',
    hi: 'सैन्स सेरिफ़',
    bn: 'সান্স সেরিফ',
    ur: 'سینس سیرف',
    id: 'Tanpa serif',
  },
  serif: {
    ko: '세리프',
    en: 'Serif',
    ja: '明朝体',
    zh: '衬线',
    de: 'Serif',
    fr: 'Avec empattement',
    es: 'Con serifa',
    pt: 'Com serifa',
    ru: 'С засечками',
    ar: 'مذيل',
    hi: 'सेरिफ़',
    bn: 'সেরিফ',
    ur: 'سیرف',
    id: 'Berserif',
  },
  mono: {
    ko: '고정폭',
    en: 'Monospace',
    ja: '等幅',
    zh: '等宽',
    de: 'Dicktengleich',
    fr: 'Chasse fixe',
    es: 'Monoespaciada',
    pt: 'Monoespaçada',
    ru: 'Моноширинный',
    ar: 'ثابت العرض',
    hi: 'मोनोस्पेस',
    bn: 'মনোস্পেস',
    ur: 'یکساں چوڑائی',
    id: 'Lebar tetap',
  },
  cursive: {
    ko: '필기체',
    en: 'Cursive',
    ja: '筆記体',
    zh: '手写体',
    de: 'Schreibschrift',
    fr: 'Cursive',
    es: 'Manuscrita',
    pt: 'Cursiva',
    ru: 'Рукописный',
    ar: 'خط اليد',
    hi: 'हस्तलेख',
    bn: 'হস্তলিপি',
    ur: 'رواں خط',
    id: 'Tulisan tangan',
  },
};

const swatchChoices = (
  values: readonly string[],
  swatches: Readonly<Record<string, string>>,
  names: Readonly<Record<string, LocaleText>>,
): readonly WingChoice[] =>
  values.map((value) => ({ value, swatch: swatches[value] ?? value, label: names[value] ?? { en: value } }));

const namedChoices = (values: readonly string[], names: Readonly<Record<string, LocaleText>>): readonly WingChoice[] =>
  values.map((value) => ({ value, label: names[value] ?? { en: value } }));

const scale = (values: readonly string[], names: Readonly<Record<string, LocaleText>>): readonly WingChoice[] => [
  { value: '', label: BASE_LABEL },
  ...namedChoices(values, names),
];

const COLOR_CSS = `
.nabi-content mark[data-color="yellow"] { background: var(--nabi-hl-yellow); }
.nabi-content mark[data-color="green"] { background: var(--nabi-hl-green); }
.nabi-content mark[data-color="cyan"] { background: var(--nabi-hl-cyan); }
.nabi-content mark[data-color="pink"] { background: var(--nabi-hl-pink); }
.nabi-content mark[data-color="purple"] { background: var(--nabi-hl-purple); }
.nabi-content mark[data-color="orange"] { background: var(--nabi-hl-orange); }
.nabi-content mark { color: inherit; border-radius: var(--nabi-radius-xs); padding: 0 .1em; }
.nabi-content span[data-color="green"] { color: var(--nabi-tc-green); }
.nabi-content span[data-color="coral"] { color: var(--nabi-tc-coral); }
.nabi-content span[data-color="violet"] { color: var(--nabi-tc-violet); }
.nabi-content span[data-color="amber"] { color: var(--nabi-tc-amber); }
.nabi-content span[data-color="blue"] { color: var(--nabi-tc-blue); }
`;

const SIZE_CSS = `
.nabi-content [data-nabi-size="xs"] { font-size: .75em; }
.nabi-content [data-nabi-size="sm"] { font-size: .875em; }
.nabi-content [data-nabi-size="lg"] { font-size: 1.25em; }
.nabi-content [data-nabi-size="xl"] { font-size: 1.5em; }
`;

const FACE_CSS = `
.nabi-content [data-nabi-typeface="sans"] { font-family: var(--nabi-font, var(--nabi-font-fallback)); }
.nabi-content [data-nabi-typeface="serif"] { font-family: var(--nabi-font-serif, var(--nabi-font-serif-fallback)); }
.nabi-content [data-nabi-typeface="mono"] { font-family: var(--nabi-font-mono, var(--nabi-font-mono-fallback)); }
.nabi-content [data-nabi-typeface="cursive"] {
  font-family: var(--nabi-font-cursive, var(--nabi-font-cursive-fallback));
  font-size-adjust: var(--nabi-cursive-adjust, 0.4);
}

.nabi-ctx-group[data-wing="tf"] .nabi-btn[data-value="sans"] { font-family: var(--nabi-font, var(--nabi-font-fallback)); }
.nabi-ctx-group[data-wing="tf"] .nabi-btn[data-value="serif"] { font-family: var(--nabi-font-serif, var(--nabi-font-serif-fallback)); }
.nabi-ctx-group[data-wing="tf"] .nabi-btn[data-value="mono"] { font-family: var(--nabi-font-mono, var(--nabi-font-mono-fallback)); }
.nabi-ctx-group[data-wing="tf"] .nabi-btn[data-value="cursive"] {
  font-family: var(--nabi-font-cursive, var(--nabi-font-cursive-fallback));
  font-size-adjust: var(--nabi-cursive-adjust, 0.4);
}
`;

export interface ValueWingOptions {
  readonly values?: readonly string[];
}

function narrowed(w: string, full: readonly string[], options: ValueWingOptions): readonly string[] {
  const given = options.values;
  if (given === undefined) return full;
  if (!Array.isArray(given)) {
    throw new Error(`'${w}' 의 values 는 배열이어야 합니다: { values: ['${full[0]}'] }`);
  }
  const unknown = given.filter((value) => !full.includes(value));
  if (unknown.length > 0) {
    throw new Error(
      `'${w}' 가 모르는 값: ${unknown.map((value) => `'${String(value)}'`).join(', ')}. 받는 것: ${full.join('·')}`,
    );
  }
  if (given.length === 0) {
    throw new Error(`'${w}' 의 values가 비어 있습니다. wing을 제거하려면 빌더의 .drop('${w}') 을 사용해 주세요`);
  }
  return full.filter((value) => given.includes(value));
}

export function makeHighlightWing(options: ValueWingOptions = {}): Wing {
  const values = narrowed('hl', HIGHLIGHT_COLORS, options);
  const first = values.includes('yellow') ? 'yellow' : (values[0] as string);
  const wing: Wing = {
    ...valueMark({
      w: 'hl',
      clearable: true,
      key: 'c',
      values,
      button: {
        group: 'color',
        shortcut: 'H',
        icon: HIGHLIGHT_ICON,
        label: HIGHLIGHT_NAME,
        action: { kind: 'command', command: 'setHighlight', args: { c: first, toggleCurrent: true } },
      },
      styles: COLOR_CSS,
    }),
    basic: true,
    commands: { setHighlight: setValueCommand('hl', 'c', values) },
    claim: rejectUnknown('mark', 'data-color', values),
    context: {
      title: HIGHLIGHT_NAME,
      controls: [
        {
          kind: 'select',
          name: 'color',
          command: 'setHighlight',
          argKey: 'c',
          attr: 'c',
          label: HIGHLIGHT_NAME,
          values: swatchChoices(values, HIGHLIGHT_SWATCH, HIGHLIGHT_LABELS),
        },
      ],
    },
  };
  $markBuiltinAttrOwner(wing, ['hl']);
  return wing;
}
export const highlightWing: Wing = makeHighlightWing();

export function makeTextColorWing(options: ValueWingOptions = {}): Wing {
  const values = narrowed('tc', TEXT_COLORS, options);
  const first = values.includes('green') ? 'green' : (values[0] as string);
  const wing: Wing = {
    ...valueMark({
      w: 'tc',
      clearable: true,
      key: 'c',
      values,
      button: {
        group: 'color',
        shortcut: 'C',
        icon: TEXT_COLOR_ICON,
        label: TEXT_COLOR_NAME,
        action: { kind: 'command', command: 'setTextColor', args: { c: first, toggleCurrent: true } },
      },
      styles: COLOR_CSS,
    }),
    basic: true,
    commands: { setTextColor: setValueCommand('tc', 'c', values) },
    claim: rejectUnknown('span', 'data-color', values),
    context: {
      title: TEXT_COLOR_NAME,
      controls: [
        {
          kind: 'select',
          name: 'color',
          command: 'setTextColor',
          argKey: 'c',
          attr: 'c',
          label: TEXT_COLOR_NAME,
          values: swatchChoices(values, TEXT_SWATCH, TEXT_LABELS),
        },
      ],
    },
  };
  $markBuiltinAttrOwner(wing, ['tc']);
  return wing;
}
export const textColorWing: Wing = makeTextColorWing();

export function makeFontSizeWing(options: ValueWingOptions = {}): Wing {
  const values = narrowed('fs', FONT_SIZES, options);
  const first = values.includes('lg') ? 'lg' : (values[values.length - 1] as string);
  const wing: Wing = {
    ...valueMark({
      w: 'fs',
      clearable: true,
      key: 'v',
      values,
      button: {
        group: 'font',
        icon: FONT_SIZE_ICON,
        label: FONT_SIZE_NAME,
        action: { kind: 'command', command: 'setFontSize', args: { v: first } },
      },
      styles: SIZE_CSS,
    }),
    basic: true,
    commands: { setFontSize: setValueCommand('fs', 'v', values, 'paragraph') },
    claim: rejectUnknown('span', 'data-nabi-size', values),
    context: {
      title: FONT_SIZE_NAME,
      controls: [
        {
          kind: 'range',
          name: 'size',
          command: 'setFontSize',
          argKey: 'v',
          attr: 'v',
          label: FONT_SIZE_NAME,
          values: scale(values, SIZE_LABELS),
          rest: '',
          readout: true,
        },
      ],
    },
  };
  $markBuiltinAttrOwner(wing, ['fs']);
  return wing;
}
export const fontSizeWing: Wing = makeFontSizeWing();

const monoMd: MdBuilder = (node, ctx) => {
  if (node.a?.['v'] !== 'mono') return ctx.html();
  let raw = '';
  for (const child of node.ch) {
    if (typeof child !== 'string') return ctx.html();
    raw += child;
  }
  if (raw.startsWith('`') || raw.endsWith('`')) return ctx.html();
  const longest = Math.max(0, ...[...raw.matchAll(/`+/g)].map((m) => m[0].length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}${raw}${fence}`;
};

export function makeTypefaceWing(options: ValueWingOptions = {}): Wing {
  const values = narrowed('tf', TYPEFACES, options);
  const first = values.includes('serif')
    ? 'serif'
    : (values.find((value) => value !== 'sans') ?? (values[0] as string));
  const wing: Wing = {
    ...valueMark({
      w: 'tf',
      clearable: true,
      key: 'v',
      values,
      button: {
        group: 'font',
        icon: TYPEFACE_ICON,
        label: TYPEFACE_NAME,
        action: { kind: 'command', command: 'setTypeface', args: { v: first } },
      },
      styles: FACE_CSS,
    }),
    basic: true,
    toMd: monoMd,
    commands: { setTypeface: setValueCommand('tf', 'v', values, 'paragraph') },
    claim: rejectUnknown('span', 'data-nabi-typeface', values),
    context: {
      title: TYPEFACE_NAME,
      controls: [
        {
          kind: 'select',
          name: 'face',
          command: 'setTypeface',
          argKey: 'v',
          attr: 'v',
          label: TYPEFACE_NAME,
          values: namedChoices(values, FACE_LABELS),
        },
      ],
    },
  };
  $markBuiltinAttrOwner(wing, ['tf']);
  return wing;
}
export const typefaceWing: Wing = makeTypefaceWing();

export const valueMarkWings: readonly Wing[] = [typefaceWing, fontSizeWing, textColorWing, highlightWing];
