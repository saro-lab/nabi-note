import type { AttrValue } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import { replaceAt } from '../../doc/index.js';
import { caretAt, ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import { safeUrl } from '../../html/url.js';
import { blockOwnerAt } from '../../wing/ops.js';
import {
  LUMP_DEFAULT_ALIGN,
  LUMP_DEFAULT_WIDTH,
  boxObject,
  insertLump,
  type Wing,
  type WingChoice,
} from '../../wing/index.js';
import type { MdBuilder } from '../../io/index.js';
import type { LocaleText } from '../../locale/index.js';
import { imageAttach } from './watch.js';

const imageMd: MdBuilder = (node) => {
  const src = node.a?.['src'];
  if (typeof src !== 'string' || src === '') return '';
  return `![](${src.replace(/[\\()]/g, '\\$&').replace(/ /g, '%20')})`;
};

const IMAGE_NAME: LocaleText = {
  ko: '이미지',
  en: 'Image',
  ja: '画像',
  zh: '图片',
  de: 'Bild',
  fr: 'Image',
  es: 'Imagen',
  pt: 'Imagem',
  ru: 'Изображение',
  ar: 'صورة',
  hi: 'छवि',
  bn: 'ছবি',
  ur: 'تصویر',
  id: 'Gambar',
};
const WIDTH_NAME: LocaleText = {
  ko: '이미지 너비',
  en: 'Image width',
  ja: '画像の幅',
  zh: '图片宽度',
  de: 'Bildbreite',
  fr: "Largeur de l'image",
  es: 'Ancho de imagen',
  pt: 'Largura da imagem',
  ru: 'Ширина изображения',
  ar: 'عرض الصورة',
  hi: 'छवि की चौड़ाई',
  bn: 'ছবির প্রস্থ',
  ur: 'تصویر کی چوڑائی',
  id: 'Lebar gambar',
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
const VIEW_NAME: LocaleText = {
  ko: '크게 보기',
  en: 'View image',
  ja: '拡大表示',
  zh: '查看大图',
  de: 'Groß anzeigen',
  fr: 'Voir en grand',
  es: 'Ver en grande',
  pt: 'Ver maior',
  ru: 'Открыть крупно',
  ar: 'عرض بحجم أكبر',
  hi: 'बड़ा देखें',
  bn: 'বড় করে দেখুন',
  ur: 'بڑا دیکھیں',
  id: 'Lihat besar',
};
const ZOOM_ICON = 'img-zoom';

const IMAGE_ICON = 'img-image';

const WIDTH_CSS = `
.nabi-content img,.nabi-content iframe { max-inline-size: 100%; block-size: auto; }
.nabi-content.nabi-editing img { cursor: grab; }
.nabi-content.nabi-editing img:active { cursor: grabbing; }
.nabi-content [data-nabi-width="30"] { inline-size: 30%; }
.nabi-content [data-nabi-width="40"] { inline-size: 40%; }
.nabi-content [data-nabi-width="50"] { inline-size: 50%; }
.nabi-content [data-nabi-width="60"] { inline-size: 60%; }
.nabi-content [data-nabi-width="70"] { inline-size: 70%; }
.nabi-content [data-nabi-width="80"] { inline-size: 80%; }
.nabi-content [data-nabi-width="90"] { inline-size: 90%; }
.nabi-content [data-nabi-width="100"] { inline-size: 100%; }

.nabi-content img[data-nabi-broken] {
  inline-size: min(100%, 16rem);
  aspect-ratio: 1;
  content: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20512%20512%22%20width%3D%22512%22%20height%3D%22512%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22sky%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%220%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%2379c8f5%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23d6f0ff%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20id%3D%22xg%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ff7a7a%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23e33d3d%22%2F%3E%3C%2FlinearGradient%3E%3Cfilter%20id%3D%22sh%22%20x%3D%22-30%25%22%20y%3D%22-30%25%22%20width%3D%22160%25%22%20height%3D%22160%25%22%3E%3CfeDropShadow%20dx%3D%220%22%20dy%3D%228%22%20stdDeviation%3D%2210%22%20flood-color%3D%22%2316294a%22%20flood-opacity%3D%220.22%22%2F%3E%3C%2Ffilter%3E%3CclipPath%20id%3D%22pic%22%3E%3Crect%20x%3D%2294%22%20y%3D%22126%22%20width%3D%22324%22%20height%3D%22260%22%20rx%3D%2216%22%2F%3E%3C%2FclipPath%3E%3Cg%20id%3D%22flw%22%3E%3Ccircle%20cx%3D%220%22%20cy%3D%22-11%22%20r%3D%228%22%2F%3E%3Ccircle%20cx%3D%2211%22%20cy%3D%220%22%20r%3D%228%22%2F%3E%3Ccircle%20cx%3D%220%22%20cy%3D%2211%22%20r%3D%228%22%2F%3E%3Ccircle%20cx%3D%22-11%22%20cy%3D%220%22%20r%3D%228%22%2F%3E%3Ccircle%20cx%3D%220%22%20cy%3D%220%22%20r%3D%226%22%20fill%3D%22%23ffd93d%22%2F%3E%3C%2Fg%3E%3C%2Fdefs%3E%3Cg%20filter%3D%22url(%23sh)%22%3E%3Crect%20x%3D%2272%22%20y%3D%22104%22%20width%3D%22368%22%20height%3D%22304%22%20rx%3D%2228%22%20fill%3D%22%23ffffff%22%2F%3E%3Cg%20clip-path%3D%22url(%23pic)%22%3E%3Crect%20x%3D%2294%22%20y%3D%22126%22%20width%3D%22324%22%20height%3D%22260%22%20fill%3D%22url(%23sky)%22%2F%3E%3Ccircle%20cx%3D%22360%22%20cy%3D%22172%22%20r%3D%2226%22%20fill%3D%22%23fff3b0%22%2F%3E%3Cg%20fill%3D%22%23ffffff%22%20opacity%3D%220.85%22%3E%3Cellipse%20cx%3D%22164%22%20cy%3D%22176%22%20rx%3D%2234%22%20ry%3D%2216%22%2F%3E%3Cellipse%20cx%3D%22190%22%20cy%3D%22168%22%20rx%3D%2224%22%20ry%3D%2218%22%2F%3E%3Cellipse%20cx%3D%22264%22%20cy%3D%22200%22%20rx%3D%2226%22%20ry%3D%2212%22%2F%3E%3C%2Fg%3E%3Cpath%20d%3D%22M94%20268%20q80%20-30%20160%20-6%20q86%2026%20164%20-8%20v132%20H94%20Z%22%20fill%3D%22%237fce6e%22%2F%3E%3Cpath%20d%3D%22M94%20306%20q90%20-26%20172%202%20q76%2026%20152%20-6%20v84%20H94%20Z%22%20fill%3D%22%235bb455%22%2F%3E%3Cg%20stroke%3D%22%233f9e4a%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20d%3D%22M132%20380%20v-46%22%2F%3E%3Cpath%20d%3D%22M186%20384%20v-56%22%2F%3E%3Cpath%20d%3D%22M240%20378%20v-42%22%2F%3E%3Cpath%20d%3D%22M292%20384%20v-52%22%2F%3E%3Cpath%20d%3D%22M344%20380%20v-40%22%2F%3E%3Cpath%20d%3D%22M158%20386%20v-30%22%2F%3E%3Cpath%20d%3D%22M214%20386%20v-28%22%2F%3E%3Cpath%20d%3D%22M268%20386%20v-32%22%2F%3E%3Cpath%20d%3D%22M320%20386%20v-26%22%2F%3E%3C%2Fg%3E%3Cg%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(132%20328)%22%20fill%3D%22%23ff8fb1%22%2F%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(186%20322)%22%20fill%3D%22%23ffffff%22%2F%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(240%20330)%22%20fill%3D%22%23c08cff%22%2F%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(292%20326)%22%20fill%3D%22%23ff8fb1%22%2F%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(344%20334)%22%20fill%3D%22%23ffffff%22%2F%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(158%20352)%20scale(0.8)%22%20fill%3D%22%23ffb45c%22%2F%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(214%20354)%20scale(0.8)%22%20fill%3D%22%23ff8fb1%22%2F%3E%3Cuse%20href%3D%22%23flw%22%20transform%3D%22translate(268%20350)%20scale(0.8)%22%20fill%3D%22%23c08cff%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23sh)%22%3E%3Ccircle%20cx%3D%22392%22%20cy%3D%22384%22%20r%3D%2276%22%20fill%3D%22%23ffffff%22%2F%3E%3Ccircle%20cx%3D%22392%22%20cy%3D%22384%22%20r%3D%2264%22%20fill%3D%22url(%23xg)%22%2F%3E%3Cg%20stroke%3D%22%23ffffff%22%20stroke-width%3D%2216%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20d%3D%22M368%20360%20L416%20408%22%2F%3E%3Cpath%20d%3D%22M416%20360%20L368%20408%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fsvg%3E");
  object-fit: contain;
}
`;

const widthChoices = (widths: readonly string[]): readonly WingChoice[] =>
  widths.map((value) => ({ value, label: { en: `${value}%` } }));

export const IMAGE_WIDTHS: readonly string[] = ['30', '40', '50', '60', '70', '80', '90', '100'];

function widthAttr(value: AttrValue): AttrValue | null {
  const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  return IMAGE_WIDTHS.includes(raw) ? raw : null;
}

export interface ImageWingOptions {
  readonly allowLocalUrls?: boolean;
}

export function makeImageWing(options: ImageWingOptions = {}): Wing {
  const allowLocal = options.allowLocalUrls === true;
  const srcAttr = (value: AttrValue): AttrValue | null =>
    typeof value === 'string' ? safeUrl(value, allowLocal) : null;

  const insertImage: Command = (doc, sel, args, env) => {
    const raw = args['src'];
    if (typeof raw !== 'string') return null;
    const src = safeUrl(raw, allowLocal);
    if (src === null) return null;
    const a: Record<string, AttrValue> = { src };
    const w = args['w'];
    if (w !== undefined) {
      const width = widthAttr(w as AttrValue);
      if (width === null) return null;
      a['w'] = width;
    } else {
      a['w'] = LUMP_DEFAULT_WIDTH;
    }
    const [start] = ordered(sel);
    const r = insertLump(doc, start, { w: 'img', a, ch: [] }, env, { a: LUMP_DEFAULT_ALIGN });
    return { doc: r.doc, selection: caretAt(r.caret) };
  };

  const setImageWidth: Command = (doc, sel, args) => {
    const width = widthAttr((args['w'] ?? '') as AttrValue);
    if (width === null) return null;
    const [start] = ordered(sel);
    const owner = blockOwnerAt(doc, start.path, 'img');
    const lump = owner?.node;
    if (!owner || !lump) return null;
    if (lump.a?.['w'] === width) return null;
    const next = replaceAt(doc, owner.path, [
      {
        w: 'img',
        a: { ...(lump.a ?? {}), w: width },
        ch: [],
        ...(lump._id !== undefined ? { _id: lump._id } : {}),
      },
    ]);
    return { doc: next, selection: sel };
  };

  const wing: Wing = {
    ...boxObject({
      w: 'img',
      attrs: { src: srcAttr, w: widthAttr },
      requires: ['src'],
      button: {
        group: 'media',
        icon: IMAGE_ICON,
        label: IMAGE_NAME,
        action: {
          kind: 'prompt',
          command: 'insertImage',
          fields: [
            { name: 'src', kind: 'url', label: ADDRESS_NAME, validate: (value) => safeUrl(value, allowLocal) !== null },
          ],
        },
      },
      styles: WIDTH_CSS,
    }),
    basic: true,
    toMd: imageMd,
    context: {
      title: IMAGE_NAME,
      controls: [
        {
          kind: 'range',
          name: 'width',
          command: 'setImageWidth',
          argKey: 'w',
          attr: 'w',
          label: WIDTH_NAME,
          values: widthChoices(IMAGE_WIDTHS),
          readout: true,
        },
        { kind: 'lightbox', name: 'view', src: 'src', icon: ZOOM_ICON, label: VIEW_NAME },
      ],
    },
    commands: { insertImage, setImageWidth },
    attach: imageAttach,
  };
  $markBuiltinAttrOwner(wing, ['img']);
  return wing;
}

export const imageWing: Wing = makeImageWing();
