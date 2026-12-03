import type { AttrValue } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import { caretAt, ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import { videoId, youtubeId } from '../../html/url.js';
import { replaceAt } from '../../doc/index.js';
import { blockOwnerAt } from '../../wing/ops.js';
import { LUMP_DEFAULT_ALIGN, boxObject, insertLump, type Wing, type WingChoice } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';

const YOUTUBE_NAME: LocaleText = {
  ko: '유튜브',
  en: 'YouTube',
  ja: 'YouTube',
  zh: 'YouTube',
  de: 'YouTube',
  fr: 'YouTube',
  es: 'YouTube',
  pt: 'YouTube',
  ru: 'YouTube',
  ar: 'YouTube',
  hi: 'YouTube',
  bn: 'YouTube',
  ur: 'YouTube',
  id: 'YouTube',
};
const WIDTH_NAME: LocaleText = {
  ko: '유튜브 너비',
  en: 'YouTube width',
  ja: 'YouTube の幅',
  zh: 'YouTube 宽度',
  de: 'YouTube-Breite',
  fr: 'Largeur YouTube',
  es: 'Ancho de YouTube',
  pt: 'Largura do YouTube',
  ru: 'Ширина YouTube',
  ar: 'عرض YouTube',
  hi: 'YouTube की चौड़ाई',
  bn: 'YouTube-এর প্রস্থ',
  ur: 'YouTube کی چوڑائی',
  id: 'Lebar YouTube',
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

const YOUTUBE_ICON = 'youtube-youtube';

const YOUTUBE_CSS = `
.nabi-content iframe { aspect-ratio: 16 / 9; border: 0; border-radius: var(--nabi-radius, 6px); }
.nabi-content.nabi-editing [data-nabi-p]:has(> iframe) { position: relative; padding-block-start: 16px; }
.nabi-content.nabi-editing [data-nabi-p]:has(> iframe)::before {
  content: ""; position: absolute; inset: 0 0 auto; block-size: 16px; cursor: grab;
  background: radial-gradient(circle, currentColor 1px, transparent 1.5px) center / 6px 6px;
  background-repeat: repeat-x; background-origin: content-box; background-clip: content-box;
  padding-inline: calc(50% - 12px); padding-block: 5px; box-sizing: border-box; opacity: .45;
}
.nabi-content.nabi-editing [data-nabi-p]:has(> iframe):active::before { cursor: grabbing; }
.nabi-content.nabi-editing [data-nabi-p]:has(> iframe)::after {
  content: ""; position: absolute; inset: 16px 0 0; cursor: grab;
}
.nabi-content.nabi-editing [data-nabi-p]:has(> iframe[data-nabi-picked])::after { content: none; }
`;

const widthChoices = (widths: readonly string[]): readonly WingChoice[] =>
  widths.map((value) => ({ value, label: { en: `${value}%` } }));

export const YOUTUBE_WIDTHS: readonly string[] = ['50', '60', '70', '80', '90', '100'];

const DEFAULT_WIDTH = '70';

function widthAttr(value: AttrValue): AttrValue | null {
  const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  return YOUTUBE_WIDTHS.includes(raw) ? raw : null;
}

function videoAttr(value: AttrValue): AttrValue | null {
  return typeof value === 'string' ? videoId(value) : null;
}

const youtubeVideo = (raw: string): string | null => youtubeId(raw) ?? videoId(raw);

const insertYoutube: Command = (doc, sel, args, env) => {
  const raw = args['v'];
  if (typeof raw !== 'string') return null;
  const id = youtubeVideo(raw);
  if (id === null) return null;
  const a: Record<string, AttrValue> = { v: id };
  const w = args['w'];
  if (w !== undefined) {
    const width = widthAttr(w as AttrValue);
    if (width === null) return null;
    a['w'] = width;
  } else {
    a['w'] = DEFAULT_WIDTH;
  }
  const [start] = ordered(sel);
  const r = insertLump(doc, start, { w: 'youtube', a, ch: [] }, env, { a: LUMP_DEFAULT_ALIGN });
  return { doc: r.doc, selection: caretAt(r.caret) };
};

const setYoutubeWidth: Command = (doc, sel, args) => {
  const width = widthAttr((args['w'] ?? '') as AttrValue);
  if (width === null) return null;
  const [start] = ordered(sel);
  const owner = blockOwnerAt(doc, start.path, 'youtube');
  const lump = owner?.node;
  if (!owner || !lump) return null;
  if (lump.a?.['w'] === width) return null;
  return {
    doc: replaceAt(doc, owner.path, [
      {
        w: 'youtube',
        a: { ...(lump.a ?? {}), w: width },
        ch: [],
        ...(lump._id !== undefined ? { _id: lump._id } : {}),
      },
    ]),
    selection: sel,
  };
};

export const youtubeWing: Wing = {
  ...boxObject({
    w: 'youtube',
    attrs: { v: videoAttr, w: widthAttr },
    requires: ['v'],
    button: {
      group: 'media',
      icon: YOUTUBE_ICON,
      label: YOUTUBE_NAME,
      action: {
        kind: 'prompt',
        command: 'insertYoutube',
        fields: [{ name: 'v', kind: 'url', label: ADDRESS_NAME, validate: (value) => youtubeVideo(value) !== null }],
      },
    },
    styles: YOUTUBE_CSS,
  }),
  basic: true,
  context: {
    title: YOUTUBE_NAME,
    controls: [
      {
        kind: 'range',
        name: 'width',
        command: 'setYoutubeWidth',
        argKey: 'w',
        attr: 'w',
        label: WIDTH_NAME,
        values: widthChoices(YOUTUBE_WIDTHS),
        readout: true,
      },
    ],
  },
  commands: { insertYoutube, setYoutubeWidth },
};

$markBuiltinAttrOwner(youtubeWing, ['youtube']);
