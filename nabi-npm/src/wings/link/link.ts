import { isElement, type Attrs, type ElementNode, type NabiNode } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import { deleteRange, insertText, setMark, type EditEnv } from '../../doc/index.js';
import { isCollapsed, ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import { safeUrl } from '../../html/index.js';
import { attachFileLink } from './attach.js';

const text = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : undefined;
import { markSpanAt, simpleMark, type Wing } from '../../wing/index.js';
import type { MdBuilder } from '../../io/index.js';
import type { LocaleText } from '../../locale/index.js';

const mdUrl = (raw: string): string => raw.replace(/[\\()]/g, '\\$&').replace(/ /g, '%20');

const linkMd: MdBuilder = (node, ctx) => {
  const href = text(node.a?.['href']);
  const file = text(node.a?.['file']);
  if (href === undefined || href === '' || (file !== undefined && file !== '')) return ctx.html();
  return `[${ctx.children()}](${mdUrl(href)})`;
};

const BARE_URL = /^https?:\/\/\S+$/;

function markText(node: NabiNode): string {
  if (!isElement(node)) return node;
  let out = '';
  for (const kid of node.ch) out += markText(kid);
  return out;
}

const setLink: Command = (doc, sel, args, env: EditEnv) => {
  const raw = args['href'];
  if (raw !== undefined && raw !== null && typeof raw !== 'string') return null;
  let aimed = sel;
  let now: Attrs | undefined;
  if (isCollapsed(sel)) {
    const span = markSpanAt(doc, sel.focus, 'a', env);
    if (span) {
      aimed = span.selection;
      now = span.mark.a;
    } else {
      if (typeof raw !== 'string' || raw === '') return null;
      const href = safeUrl(raw);
      if (href === null) return null;
      const mark: ElementNode = { w: 'a', a: { href }, ch: [] };
      const put = insertText(doc, sel.focus, raw, env, [mark]);
      return { doc: put.doc, selection: { anchor: put.caret, focus: put.caret } };
    }
  }
  const [start, end] = ordered(aimed);
  const range = { anchor: start, focus: end };

  if (raw === null) {
    const off = setMark(doc, range, 'a', null, env);
    return { doc: off.doc, selection: { anchor: off.anchor ?? off.caret, focus: off.caret } };
  }

  const wanted = raw ?? (typeof now?.['href'] === 'string' ? (now['href'] as string) : undefined);
  if (wanted === undefined) return null;
  const href = safeUrl(wanted);
  if (href === null) return null;

  const given = args['file'];
  const file = given === undefined ? now?.['file'] : given;
  const a: Attrs = typeof file === 'string' && file !== '' ? { href, file } : { href };
  const on = setMark(doc, range, 'a', a, env);
  if (aimed !== sel) return { doc: on.doc, selection: sel };
  return { doc: on.doc, selection: { anchor: on.anchor ?? on.caret, focus: on.caret } };
};

const renameLink: Command = (doc, sel, args, env: EditEnv) => {
  const text = args['text'];
  if (typeof text !== 'string' || text.trim() === '') return null;
  const at = isCollapsed(sel) ? sel.focus : ordered(sel)[0];
  const span = markSpanAt(doc, at, 'a', env) ?? (isCollapsed(sel) ? null : markSpanAt(doc, ordered(sel)[1], 'a', env));
  if (!span) return null;
  if (markText(span.mark) === text) return null;

  const [start, end] = ordered(span.selection);
  const cut = deleteRange(doc, { anchor: start, focus: end }, env);
  const mark: ElementNode = { w: 'a', ch: [], ...(span.mark.a ? { a: span.mark.a } : {}) };
  const put = insertText(cut.doc, cut.caret, text, env, [mark]);
  if (put.caret.offset === cut.caret.offset && put.doc === cut.doc) return null;

  const file = mark.a?.['file'];
  const lump = typeof file === 'string' && file !== '';
  return {
    doc: put.doc,
    selection: lump ? { anchor: cut.caret, focus: put.caret } : { anchor: put.caret, focus: put.caret },
  };
};

const LINK_NAME: LocaleText = {
  ko: '링크',
  en: 'Link',
  ja: 'リンク',
  zh: '链接',
  de: 'Link',
  fr: 'Lien',
  es: 'Enlace',
  pt: 'Link',
  ru: 'Ссылка',
  ar: 'رابط',
  hi: 'लिंक',
  bn: 'লিঙ্ক',
  ur: 'لنک',
  id: 'Tautan',
};
const ADDRESS_NAME: LocaleText = {
  ko: '주소',
  en: 'Address',
  ja: 'リンク先',
  zh: '链接地址',
  de: 'Adresse',
  fr: 'Adresse',
  es: 'Dirección',
  pt: 'Endereço',
  ru: 'Адрес',
  ar: 'عنوان الرابط',
  hi: 'लिंक का पता',
  bn: 'লিঙ্কের ঠিকানা',
  ur: 'لنک کا پتہ',
  id: 'Alamat',
};
const TEXT_NAME: LocaleText = {
  ko: '표시 이름',
  en: 'Display name',
  ja: '表示文字列',
  zh: '显示文字',
  de: 'Anzeigetext',
  fr: 'Texte à afficher',
  es: 'Texto para mostrar',
  pt: 'Texto exibido',
  ru: 'Текст ссылки',
  ar: 'نص الرابط',
  hi: 'लिंक का टेक्स्ट',
  bn: 'প্রদর্শিত লেখা',
  ur: 'لنک کا متن',
  id: 'Teks tautan',
};
const ADDRESS_HINT: LocaleText = { ko: 'https://…', en: 'https://…' };

const LINK_ICON = 'link-link';

const LINK_CSS = `
.nabi-content a { color: var(--nabi-accent); text-underline-offset: 2px; }
.nabi-content a[data-nabi-file] {
  display: inline-flex; align-items: center; gap: .35em; text-decoration: none;
  border: 1px solid var(--nabi-line); border-radius: 4px; padding: .1em .5em;
}
.nabi-content a[data-nabi-file]::before { content: "📎"; font-size: .9em; }
.nabi-content a[data-nabi-file]:not([data-nabi-file=""])::after {
  content: attr(data-nabi-file); font-size: .75em; color: var(--nabi-muted); text-transform: uppercase;
}
.nabi-content.nabi-editing a[data-nabi-file] { cursor: pointer; }
@media (hover: none) {
  .nabi-content.nabi-editing a:not([data-nabi-file]) { pointer-events: none; }
}
.nabi-content.nabi-editing a[data-nabi-file][contenteditable="false"] {
  -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
}
`;

export const linkWing: Wing = {
  ...simpleMark({
    w: 'a',
    clearable: true,
    escapeKeys: ['Escape'],
    button: {
      group: 'link',
      accelerator: 'mod+k',
      icon: LINK_ICON,
      label: LINK_NAME,
      action: {
        kind: 'prompt',
        command: 'setLink',
        fields: [{ name: 'href', kind: 'url', label: ADDRESS_NAME, validate: (value) => safeUrl(value) !== null }],
      },
    },
    styles: LINK_CSS,
  }),
  basic: true,
  toMd: linkMd,
  repair: (node) => {
    const href = safeUrl(text(node.a?.['href']));
    if (href === null) return null;
    const file = text(node.a?.['file']);
    const a: Attrs = file !== undefined && file !== '' ? { href, file } : { href };
    return { w: node.w, a, ch: node.ch, ...(node._id !== undefined ? { _id: node._id } : {}) };
  },
  context: {
    title: LINK_NAME,
    controls: [
      {
        kind: 'text',
        name: 'href',
        command: 'setLink',
        argKey: 'href',
        attr: 'href',
        label: ADDRESS_NAME,
        placeholder: ADDRESS_HINT,
        visible: (node) => node.a?.['file'] === undefined,
        validate: (value) => safeUrl(value) !== null,
      },
      {
        kind: 'text',
        name: 'text',
        command: 'renameLink',
        argKey: 'text',
        label: TEXT_NAME,
        initial: (node) => markText(node),
        validate: (value) => value.trim() !== '',
      },
    ],
  },
  currentValue: (node) => {
    const href = node.a?.['href'];
    return typeof href === 'string' && href !== '' ? href : undefined;
  },
  commands: { setLink, renameLink },
  attach: attachFileLink,
  inputRules: [
    { trigger: 'space', scope: 'word', pattern: BARE_URL, run: (m) => ({ name: 'setLink', args: { href: m[0] } }) },
    { trigger: 'enter', scope: 'word', pattern: BARE_URL, run: (m) => ({ name: 'setLink', args: { href: m[0] } }) },
  ],
};

$markBuiltinAttrOwner(linkWing, ['a']);
