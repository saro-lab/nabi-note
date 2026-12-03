import { simpleMark, type Wing } from '../../wing/index.js';
import type { MdBuilder } from '../../io/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';

const wrapMd =
  (mark: string): MdBuilder =>
  (_node, ctx) =>
    `${mark}${ctx.children()}${mark}`;

const ICONS = {
  b: 'marks-b',
  i: 'marks-i',
  u: 'marks-u',
  s: 'marks-s',
  sub: 'marks-sub',
  sup: 'marks-sup',
} as const;

const SCRIPT_CSS = `
.nabi-content sub, .nabi-content sup { font-size: .72em; line-height: 0; position: relative; }
.nabi-content sup { vertical-align: super; }
.nabi-content sub { vertical-align: sub; }
`;

export const boldWing: Wing = {
  ...simpleMark({
    w: 'b',
    clearable: true,
    button: {
      group: 'emphasis',
      accelerator: 'mod+b',
      shortcut: 'B',
      icon: ICONS.b,
      label: {
        ko: '굵게',
        en: 'Bold',
        ja: '太字',
        zh: '加粗',
        de: 'Fett',
        fr: 'Gras',
        es: 'Negrita',
        pt: 'Negrito',
        ru: 'Полужирный',
        ar: 'عريض',
        hi: 'बोल्ड',
        bn: 'গাঢ়',
        ur: 'جلی',
        id: 'Tebal',
      },
      action: { kind: 'mark' },
    },
  }),
  basic: true,
  toMd: wrapMd('**'),
};

export const italicWing: Wing = {
  ...simpleMark({
    w: 'i',
    clearable: true,
    button: {
      group: 'emphasis',
      accelerator: 'mod+i',
      shortcut: 'I',
      icon: ICONS.i,
      label: {
        ko: '기울임',
        en: 'Italic',
        ja: '斜体',
        zh: '斜体',
        de: 'Kursiv',
        fr: 'Italique',
        es: 'Cursiva',
        pt: 'Itálico',
        ru: 'Курсив',
        ar: 'مائل',
        hi: 'इटैलिक',
        bn: 'তির্যক',
        ur: 'ترچھا',
        id: 'Miring',
      },
      action: { kind: 'mark' },
    },
  }),
  basic: true,
  toMd: wrapMd('*'),
};

export const underlineWing: Wing = {
  ...simpleMark({
    w: 'u',
    clearable: true,
    button: {
      group: 'emphasis',
      accelerator: 'mod+u',
      shortcut: 'U',
      icon: ICONS.u,
      label: {
        ko: '밑줄',
        en: 'Underline',
        ja: '下線',
        zh: '下划线',
        de: 'Unterstrichen',
        fr: 'Souligné',
        es: 'Subrayado',
        pt: 'Sublinhado',
        ru: 'Подчёркнутый',
        ar: 'تسطير',
        hi: 'रेखांकित',
        bn: 'আন্ডারলাইন',
        ur: 'خط کشیدہ',
        id: 'Garis bawah',
      },
      action: { kind: 'mark' },
    },
  }),
  basic: true,
};

export const strikeWing: Wing = {
  ...simpleMark({
    w: 's',
    clearable: true,
    button: {
      group: 'emphasis',
      shortcut: 'S',
      icon: ICONS.s,
      label: {
        ko: '취소선',
        en: 'Strikethrough',
        ja: '取り消し線',
        zh: '删除线',
        de: 'Durchgestrichen',
        fr: 'Barré',
        es: 'Tachado',
        pt: 'Tachado',
        ru: 'Зачёркнутый',
        ar: 'يتوسطه خط',
        hi: 'स्ट्राइकथ्रू',
        bn: 'স্ট্রাইকথ্রু',
        ur: 'خط زدہ',
        id: 'Coret',
      },
      action: { kind: 'mark' },
    },
  }),
  basic: true,
  toMd: wrapMd('~~'),
};

export const subscriptWing: Wing = {
  ...simpleMark({
    w: 'sub',
    clearable: true,
    button: {
      group: 'script',
      shortcut: '↓',
      icon: ICONS.sub,
      label: {
        ko: '아랫첨자',
        en: 'Subscript',
        ja: '下付き文字',
        zh: '下标',
        de: 'Tiefgestellt',
        fr: 'Indice',
        es: 'Subíndice',
        pt: 'Subscrito',
        ru: 'Подстрочный',
        ar: 'منخفض',
        hi: 'सबस्क्रिप्ट',
        bn: 'সাবস্ক্রিপ্ট',
        ur: 'زیریں',
        id: 'Subskrip',
      },
      action: { kind: 'mark' },
    },
    styles: SCRIPT_CSS,
  }),
  basic: true,
};

export const superscriptWing: Wing = {
  ...simpleMark({
    w: 'sup',
    clearable: true,
    button: {
      group: 'script',
      shortcut: '↑',
      icon: ICONS.sup,
      label: {
        ko: '윗첨자',
        en: 'Superscript',
        ja: '上付き文字',
        zh: '上标',
        de: 'Hochgestellt',
        fr: 'Exposant',
        es: 'Superíndice',
        pt: 'Sobrescrito',
        ru: 'Надстрочный',
        ar: 'مرتفع',
        hi: 'सुपरस्क्रिप्ट',
        bn: 'সুপারস্ক্রিপ্ট',
        ur: 'بالائی',
        id: 'Superskrip',
      },
      action: { kind: 'mark' },
    },
    styles: SCRIPT_CSS,
  }),
  basic: true,
};

export const simpleMarkWings: readonly Wing[] = [
  boldWing,
  italicWing,
  underlineWing,
  strikeWing,
  superscriptWing,
  subscriptWing,
];

for (const wing of simpleMarkWings) $markBuiltinAttrOwner(wing, [wing.w]);
