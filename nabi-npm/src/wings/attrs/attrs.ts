import { type AttrValue, type ElementNode } from '../../schema/index.js';
import { nodeAt, replaceAt } from '../../doc/index.js';
import { paragraphTargets } from '../../wing/paragraph-target.js';
import type { Command } from '../../editor/index.js';
import type { InputRule, Wing } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';

const HEADING_NAME: LocaleText = {
  ko: '제목',
  en: 'Heading',
  ja: '見出し',
  zh: '标题',
  de: 'Überschrift',
  fr: 'Titre',
  es: 'Encabezado',
  pt: 'Título',
  ru: 'Заголовок',
  ar: 'عنوان',
  hi: 'शीर्षक',
  bn: 'শিরোনাম',
  ur: 'سرخی',
  id: 'Judul',
};
const DROPCAP_NAME: LocaleText = {
  ko: '드롭 캡',
  en: 'Drop cap',
  ja: 'ドロップキャップ',
  zh: '首字下沉',
  de: 'Initiale',
  fr: 'Lettrine',
  es: 'Letra capital',
  pt: 'Capitular',
  ru: 'Буквица',
  ar: 'حرف استهلالي',
  hi: 'ड्रॉप कैप',
  bn: 'ড্রপ ক্যাপ',
  ur: 'ڈراپ کیپ',
  id: 'Drop cap',
};
const ALIGN_LABELS: readonly LocaleText[] = [
  {
    ko: '왼쪽 정렬',
    en: 'Align left',
    ja: '左揃え',
    zh: '左对齐',
    de: 'Linksbündig',
    fr: 'Aligner à gauche',
    es: 'Alinear a la izquierda',
    pt: 'Alinhar à esquerda',
    ru: 'По левому краю',
    ar: 'محاذاة لليسار',
    hi: 'बाएँ संरेखित',
    bn: 'বাঁয়ে সারিবদ্ধ',
    ur: 'بائیں سیدھ',
    id: 'Rata kiri',
  },
  {
    ko: '가운데 정렬',
    en: 'Align center',
    ja: '中央揃え',
    zh: '居中对齐',
    de: 'Zentriert',
    fr: 'Centrer',
    es: 'Centrar',
    pt: 'Centralizar',
    ru: 'По центру',
    ar: 'توسيط',
    hi: 'बीच में संरेखित',
    bn: 'মাঝে সারিবদ্ধ',
    ur: 'درمیانی سیدھ',
    id: 'Rata tengah',
  },
  {
    ko: '오른쪽 정렬',
    en: 'Align right',
    ja: '右揃え',
    zh: '右对齐',
    de: 'Rechtsbündig',
    fr: 'Aligner à droite',
    es: 'Alinear a la derecha',
    pt: 'Alinhar à direita',
    ru: 'По правому краю',
    ar: 'محاذاة لليمين',
    hi: 'दाएँ संरेखित',
    bn: 'ডানে সারিবদ্ধ',
    ur: 'دائیں سیدھ',
    id: 'Rata kanan',
  },
];
const headingLevel = (n: number): LocaleText => ({
  ko: `제목 ${n}`,
  en: `Heading ${n}`,
  ja: `見出し ${n}`,
  zh: `标题 ${n}`,
  de: `Überschrift ${n}`,
  fr: `Titre ${n}`,
  es: `Encabezado ${n}`,
  pt: `Título ${n}`,
  ru: `Заголовок ${n}`,
  ar: `عنوان ${n}`,
  hi: `शीर्षक ${n}`,
  bn: `শিরোনাম ${n}`,
  ur: `سرخی ${n}`,
  id: `Judul ${n}`,
});

const LEVELS: readonly AttrValue[] = [1, 2, 3, 4, 5, 6];
const ALIGNS: readonly AttrValue[] = ['l', 'c', 'r'];

function toggledValue(now: readonly (AttrValue | undefined)[], value: AttrValue): AttrValue | null {
  return now.length > 0 && now.every((each) => each === value) ? null : value;
}

function attrCommand(key: string, parse: (raw: unknown) => AttrValue | null): Command {
  return (doc, sel, args, env) => {
    const raw = args['value'];
    const value = raw === null ? null : parse(raw);
    if (raw !== null && value === null) return null;
    const targets = paragraphTargets(doc, sel, key, env);
    if (targets.length === 0) return null;
    const next =
      value === null
        ? null
        : toggledValue(
            targets.map(({ node }) => node.a?.[key]),
            value,
          );
    let out = doc;
    for (const target of targets) {
      const current = nodeAt(out, target.path);
      if (!current || (current.a?.[key] ?? null) === next) continue;
      const a: Record<string, AttrValue> = { ...(current.a ?? {}) };
      if (next === null) delete a[key];
      else a[key] = next;
      const node: ElementNode = {
        w: current.w,
        ch: current.ch,
        ...(Object.keys(a).length > 0 ? { a } : {}),
        ...(current._id !== undefined ? { _id: current._id } : {}),
      };
      out = replaceAt(out, target.path, [node]);
    }
    return out === doc ? null : { doc: out, selection: sel };
  };
}

const PARAGRAPH_CSS = `
.nabi-content { counter-reset: nabi-h1; }
.nabi-content h1:where(:not(:empty):not(:has(> br:only-child)):not([data-nabi-heading-empty]):not(details *, [hidden], [hidden] *)) { counter-increment: nabi-h1; }
.nabi-content h1:where(:not(:empty):not(:has(> br:only-child)):not([data-nabi-heading-empty]):not(details *, [hidden], [hidden] *))::before { content: counter(nabi-h1) ". "; font-variant-numeric: tabular-nums; color: var(--nabi-muted); }
.nabi-content h1[data-nabi-outline-number]::before { content: attr(data-nabi-outline-number) ". "; }
.nabi-content h1[data-nabi-outline-number=""] { counter-increment: none; }
.nabi-content h1[data-nabi-outline-number=""]::before { content: none; }
.nabi-content h1 { font-size: 1.9em; }
.nabi-content h2 { font-size: 1.6em; }
.nabi-content h3 { font-size: 1.35em; }
.nabi-content h4 { font-size: 1.18em; }
.nabi-content h5 { font-size: 1.05em; }
.nabi-content h6 { font-size:.95em; color: var(--nabi-muted); }
.nabi-content h1,.nabi-content h2,.nabi-content h3,
.nabi-content h4,.nabi-content h5,.nabi-content h6 { font-weight: 650; line-height: 1.3; text-align: start; margin-block: 0; padding-block: 0 .4em; }
.nabi-content > :has(+ h1) { padding-block-end: 1.52em; }
.nabi-content > :has(+ h2) { padding-block-end: 1.28em; }
.nabi-content > :has(+ h3) { padding-block-end: 1.08em; }
.nabi-content > :has(+ h4) { padding-block-end: .944em; }
.nabi-content > :has(+ h5) { padding-block-end: .84em; }
.nabi-content > :has(+ h6) { padding-block-end: .76em; }
.nabi-content > :is(h1,h2,h3,h4,h5,h6):has(+ :is(h1,h2,h3,h4,h5,h6)) { padding-block-end: .8em; }
`;

const HEADING_ICON = 'attrs-heading';
const ALIGN_ICONS: Readonly<Record<string, string>> = {
  l: 'attrs-l',
  c: 'attrs-c',
  r: 'attrs-r',
} as const;
const DROPCAP_ICON = 'attrs-dropcap';

const headingRules: readonly InputRule[] = LEVELS.map((level): InputRule => ({
  trigger: 'space',
  pattern: new RegExp(`^#{${level as number}}$`),
  run: () => ({ name: 'setHeading', args: { value: level } }),
}));

export const headingWing: Wing = {
  w: 'h',
  place: 'attr',
  clearable: true,
  basic: true,
  attrKey: 'h',
  attrValues: LEVELS,
  currentValue: (node) => {
    const h = node.a?.['h'];
    return typeof h === 'number' && Number.isInteger(h) && h >= 1 && h <= 6 ? String(h) : undefined;
  },
  commands: {
    setHeading: attrCommand('h', (raw) =>
      typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 6 ? raw : null,
    ),
  },
  inputRules: headingRules,
  button: {
    group: 'heading',
    icon: HEADING_ICON,
    label: HEADING_NAME,
    action: { kind: 'command', command: 'setHeading', args: { value: 1 } },
  },
  context: {
    title: HEADING_NAME,
    controls: [
      {
        kind: 'select',
        name: 'level',
        command: 'setHeading',
        argKey: 'value',
        label: HEADING_NAME,
        values: LEVELS.map((level) => ({
          value: level as number,
          label: { ko: `H${level as number}`, en: `H${level as number}` },
          tip: headingLevel(level as number),
        })),
      },
    ],
  },
  styles: PARAGRAPH_CSS,
};

export const alignWing: Wing = {
  w: 'align',
  place: 'attr',
  clearable: true,
  basic: true,
  attrKey: 'a',
  attrValues: ALIGNS,
  currentValue: (node) => {
    const a = node.a?.['a'];
    return a === 'l' || a === 'c' || a === 'r' ? a : undefined;
  },
  commands: { setAlign: attrCommand('a', (raw) => (raw === 'l' || raw === 'c' || raw === 'r' ? raw : null)) },
  buttons: ALIGNS.map((value, at) => ({
    group: 'align',
    name: String(value),
    value: value as string,
    icon: ALIGN_ICONS[value as string] as string,
    label: ALIGN_LABELS[at] as LocaleText,
    action: { kind: 'command' as const, command: 'setAlign', args: { value } },
  })),
  styles: PARAGRAPH_CSS,
};

export const dropCapWing: Wing = {
  w: 'dc',
  place: 'attr',
  clearable: true,
  basic: true,
  attrKey: 'dc',
  attrValues: [1],
  currentValue: (node) => (node.a?.['dc'] === 1 ? '1' : undefined),
  commands: {
    toggleDropCap: attrCommand('dc', (raw) => (raw === undefined || raw === 1 || raw === '1' ? 1 : null)),
  },
  button: {
    group: 'font',
    icon: DROPCAP_ICON,
    label: DROPCAP_NAME,
    action: { kind: 'command', command: 'toggleDropCap' },
  },
  styles: PARAGRAPH_CSS,
};

export const smallParagraphWing: Wing = {
  w: 'small',
  place: 'attr',
  clearable: true,
  basic: true,
  attrKey: 'small',
  attrValues: [1],
  currentValue: (node) => (node.a?.['small'] === 1 ? '1' : undefined),
  commands: {
    toggleSmallParagraph: attrCommand('small', (raw) => (raw === undefined || raw === 1 || raw === '1' ? 1 : null)),
  },
  button: {
    group: 'heading',
    icon: 'attrs-small',
    label: {
      ko: '작은 문단',
      en: 'Small paragraph',
      ja: '小さい段落',
      zh: '小字号段落',
      de: 'Kleiner Absatz',
      fr: 'Paragraphe en petits caractères',
      es: 'Párrafo en letra pequeña',
      pt: 'Parágrafo em letra pequena',
      ru: 'Абзац мелким шрифтом',
      ar: 'فقرة بخط صغير',
      hi: 'छोटे अक्षरों वाला अनुच्छेद',
      bn: 'ছোট অক্ষরের অনুচ্ছেদ',
      ur: 'چھوٹے حروف والا پیراگراف',
      id: 'Paragraf berhuruf kecil',
      fa: 'پاراگراف با قلم کوچک',
      mr: 'लहान अक्षरांचा परिच्छेद',
      vi: 'Đoạn chữ nhỏ',
      te: 'చిన్న అక్షరాల పేరా',
      ha: 'Sakin layi mai ƙananan haruffa',
      tr: 'Küçük yazılı paragraf',
      sw: 'Aya ya herufi ndogo',
      ta: 'சிறிய எழுத்துப் பத்தி',
      th: 'ย่อหน้าตัวอักษรเล็ก',
      it: 'Paragrafo in caratteri piccoli',
    },
    action: { kind: 'command', command: 'toggleSmallParagraph' },
  },
  styles: `
.nabi-content p[data-nabi-small] { font-family: var(--nabi-font, var(--nabi-font-fallback)); font-size: .875em; line-height: 1.45; }
.nabi-content p[data-nabi-small]:has(+ p[data-nabi-small]) { padding-block-end: .25em; }
`,
};

export const paragraphAttrWings: readonly Wing[] = [headingWing, alignWing, dropCapWing, smallParagraphWing];
