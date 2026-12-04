import type { Wing } from '../wing/index.js';
import { $isBuiltinWing, $markBuiltinAttrOwner } from '../schema/env.js';
import { boldWing, italicWing, strikeWing, subscriptWing, superscriptWing, underlineWing } from './marks/marks.js';
import {
  fontSizeWing,
  highlightWing,
  makeFontSizeWing,
  makeHighlightWing,
  makeTextColorWing,
  makeTypefaceWing,
  textColorWing,
  typefaceWing,
} from './values/values.js';
import { linkWing } from './link/link.js';
import { footnoteWing } from './footnote/footnote.js';
import { alignWing, dropCapWing, headingWing, smallParagraphWing } from './attrs/attrs.js';
import { bulletListWing, orderedListWing, taskListWing } from './list/list.js';
import { quoteWing } from './quote/quote.js';
import { floatWing, makeFloatWing } from './float/float.js';
import { detailsWing } from './details/details.js';
import { codeWing } from './code/code.js';
import { dividerWing } from './hr/hr.js';
import { tableWing } from './table/index.js';
import { imageWing, makeImageWing } from './img/img.js';
import { youtubeWing } from './youtube/youtube.js';
import { makeUploadWing, uploadWing } from './upload/upload.js';
import { openFileWing, saveFileWing } from './file/file.js';
import { localHistoryWing } from './local-history/local-history.js';
import { diffWing } from './diff/diff.js';
import { clearFormatWing } from './clear-format/clear-format.js';

type OptionShape = 'list' | 'boolean';

const CATALOG = [
  { w: 'b', wing: boldWing },
  { w: 'i', wing: italicWing },
  { w: 'u', wing: underlineWing },
  { w: 's', wing: strikeWing },
  { w: 'sup', wing: superscriptWing },
  { w: 'sub', wing: subscriptWing },
  { w: 'tf', wing: typefaceWing, make: makeTypefaceWing, takes: { values: 'list' } },
  { w: 'fs', wing: fontSizeWing, make: makeFontSizeWing, takes: { values: 'list' } },
  { w: 'tc', wing: textColorWing, make: makeTextColorWing, takes: { values: 'list' } },
  { w: 'hl', wing: highlightWing, make: makeHighlightWing, takes: { values: 'list' } },
  { w: 'a', wing: linkWing },
  { w: 'fn', wing: footnoteWing },
  { w: 'h', wing: headingWing },
  { w: 'align', wing: alignWing },
  { w: 'dc', wing: dropCapWing },
  { w: 'small', wing: smallParagraphWing },
  { w: 'ul', wing: bulletListWing },
  { w: 'ol', wing: orderedListWing },
  { w: 'tl', wing: taskListWing },
  { w: 'quote', wing: quoteWing },
  { w: 'float', wing: floatWing, make: makeFloatWing, takes: { widths: 'list' } },
  { w: 'details', wing: detailsWing },
  { w: 'code', wing: codeWing },
  { w: 'hr', wing: dividerWing },
  { w: 'table', wing: tableWing },
  { w: 'img', wing: imageWing, make: makeImageWing, takes: { allowLocalUrls: 'boolean' } },
  { w: 'youtube', wing: youtubeWing },
  { w: 'upload', wing: uploadWing, make: makeUploadWing, takes: { allowLocalUrls: 'boolean' } },
  { w: 'save', wing: saveFileWing },
  { w: 'open', wing: openFileWing },
  { w: 'localHistory', wing: localHistoryWing },
  { w: 'diff', wing: diffWing },
  { w: 'clearFormat', wing: clearFormatWing },
] as const;

type Catalog = typeof CATALOG;
export type WingName = Catalog[number]['w'];
type EntryOf<N extends WingName> = Extract<Catalog[number], { readonly w: N }>;
export type WingUseOptions<N extends WingName> =
  EntryOf<N> extends { readonly make: (options?: infer O) => Wing } ? NonNullable<O> : never;

export interface WingsBuilder {
  all(): WingsBuilder;
  allBasic(): WingsBuilder;
  use<N extends WingName>(name: N, options?: WingUseOptions<N>): WingsBuilder;
  use(wing: Wing): WingsBuilder;
  drop(name: WingName | (string & {}) | Wing): WingsBuilder;
  build(): readonly Wing[];
}

interface Entry {
  readonly w: string;
  readonly wing: Wing;
  readonly make?: unknown;
  readonly takes?: Readonly<Record<string, OptionShape>>;
}

const ENTRIES: readonly Entry[] = CATALOG;
for (const entry of ENTRIES) $markBuiltinAttrOwner(entry.wing, []);
const NAME_LIST = ENTRIES.map((entry) => entry.w).join('·');

export function wingNames(): readonly WingName[] {
  return CATALOG.map((entry) => entry.w);
}

function die(message: string): never {
  throw new Error(`wings() — ${message}`);
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      next.push(Math.min((next[j - 1] as number) + 1, (row[j] as number) + 1, (row[j - 1] as number) + cost));
    }
    row = next;
  }
  return row[b.length] as number;
}

function suggest(name: string, pool: readonly string[]): string | null {
  const low = name.toLowerCase();
  let best: string | null = null;
  let bestScore = 3;
  for (const candidate of pool) {
    const w = candidate.toLowerCase();
    if (w === low) return candidate;
    const score = low.startsWith(w) || w.startsWith(low) ? 1 : distance(low, w);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

function hintOf(w: string): string {
  const label = ENTRIES.find((entry) => entry.w === w)?.wing.button?.label;
  const words = label ? [label['ko'], label['en']].filter((text): text is string => typeof text === 'string') : [];
  return words.length > 0 ? `'${w}'(${words.join('·')})` : `'${w}'`;
}

function unknownName(name: string): never {
  const guess = suggest(
    name,
    ENTRIES.map((entry) => entry.w),
  );
  const maybe = guess === null ? '' : ` 혹시 ${hintOf(guess)}?`;
  const custom = name.startsWith('ex') ? ` 커스텀 wing은 객체로 전달해 주세요: .use(${name}).` : '';
  die(`없는 wing: '${name}'.${maybe}${custom} 받는 이름: ${NAME_LIST}`);
}

function optioned(entry: Entry, options: object): Wing {
  if (Array.isArray(options) || typeof options !== 'object' || options === null) {
    die(`'${entry.w}' 의 옵션은 객체로 전달해 주세요: .use('${entry.w}', { … })`);
  }
  const takes = entry.takes;
  if (takes === undefined || entry.make === undefined) {
    die(`'${entry.w}' 는 추가 옵션을 지원하지 않습니다 — .use('${entry.w}') 로 호출해 주세요`);
  }
  const keys = Object.keys(takes);
  for (const [key, value] of Object.entries(options)) {
    const shape = takes[key];
    if (shape === undefined) {
      const guess = suggest(key, keys);
      die(
        `'${entry.w}' 가 모르는 옵션: '${key}'.${guess === null ? '' : ` 혹시 '${guess}'?`} 받는 것: ${keys.join('·')}`,
      );
    }
    if (shape === 'boolean' && typeof value !== 'boolean') {
      die(`'${entry.w}' 의 ${key} 는 true/false로 지정해 주세요: { ${key}: true }`);
    }
    if (shape === 'list' && !Array.isArray(value)) {
      die(`'${entry.w}' 의 ${key} 는 배열로 지정해 주세요: { ${key}: ['…'] }`);
    }
  }
  const wing = (entry.make as (given: object) => Wing)(options);
  $markBuiltinAttrOwner(wing, []);
  return wing;
}

const EX_SHAPE = /^ex[A-Z0-9][A-Za-z0-9]*$/;

export function $isBasic(wing: Wing): boolean {
  return wing.basic === true;
}

export function wings(): WingsBuilder {
  const official = new Map<string, Wing>();
  const customs = new Map<string, Wing>();

  const has = (w: string): boolean => official.has(w) || customs.has(w);

  const pullDeps = (wing: Wing): void => {
    const needs = wing.requiresAnyOf;
    if (needs === undefined || needs.some((n) => has(n))) return;
    for (const n of needs) {
      const dep = ENTRIES.find((entry) => entry.w === n);
      if (dep !== undefined) {
        add(dep.w, dep.wing);
        return;
      }
    }
  };

  const add = (w: string, wing: Wing): void => {
    official.set(w, wing);
    pullDeps(wing);
  };

  const all = (): WingsBuilder => {
    for (const entry of ENTRIES) {
      if (!official.has(entry.w)) official.set(entry.w, entry.wing);
    }
    return self;
  };

  const allBasic = (): WingsBuilder => {
    for (const entry of ENTRIES) {
      if (!$isBasic(entry.wing)) continue;
      if (!official.has(entry.w)) official.set(entry.w, entry.wing);
    }
    return self;
  };

  const use = (target: WingName | (string & {}) | Wing, options?: object): WingsBuilder => {
    if (typeof target === 'string') {
      const entry = ENTRIES.find((e) => e.w === target);
      if (entry === undefined) unknownName(target);
      if (options !== undefined) {
        add(entry.w, optioned(entry, options));
      } else if (!official.has(entry.w)) {
        add(entry.w, entry.wing);
      }
      return self;
    }
    if (typeof target === 'object' && target !== null && typeof target.w === 'string') {
      if (options !== undefined) {
        die(
          `객체에는 옵션을 추가할 수 없습니다. 공식 wing은 이름으로 호출해 주세요(.use('${target.w}', { … })), 커스텀 wing의 옵션은 해당 팩토리에 전달해 주세요`,
        );
      }
      if (ENTRIES.some((entry) => entry.w === target.w)) {
        if (!$isBuiltinWing(target)) die(`'${target.w}' 는 package 공식 wing 인스턴스만 객체로 전달할 수 있습니다`);
        add(target.w, target);
        return self;
      }
      if (!EX_SHAPE.test(target.w)) {
        const fixed = `ex${(target.w[0] ?? '').toUpperCase()}${target.w.slice(1)}`;
        die(`커스텀 wing 의 w 는 ex로 시작해야 합니다: '${target.w}' → '${fixed}'`);
      }
      customs.set(target.w, target);
      pullDeps(target);
      return self;
    }
    die(`use 는 wing 이름(문자열) 또는 wing 객체를 받습니다. 받는 이름: ${NAME_LIST}`);
  };

  const drop = (target: WingName | (string & {}) | Wing): WingsBuilder => {
    const w =
      typeof target === 'string' ? target : typeof target === 'object' && target !== null ? target.w : undefined;
    if (typeof w !== 'string') die('drop 은 wing 이름(문자열) 또는 wing 객체를 받습니다');
    if (!has(w)) {
      if (!ENTRIES.some((entry) => entry.w === w) && !EX_SHAPE.test(w)) unknownName(w);
      die(`'${w}' 는 현재 목록에 없습니다 — .all()·.allBasic() 이나 .use() 로 추가한 wing만 제거할 수 있습니다`);
    }
    const rest = [...official.values(), ...customs.values()].filter((wing) => wing.w !== w);
    const present = new Set(rest.map((wing) => wing.w));
    for (const wing of rest) {
      const needs = wing.requiresAnyOf;
      if (needs !== undefined && !needs.some((n) => present.has(n))) {
        die(
          `'${w}' 를 빼면 '${wing.w}' 를 사용할 수 없습니다('${wing.w}' 는 ${needs.join('·')} 중 하나가 필요합니다). 함께 제거하려면 .drop('${wing.w}') 을 먼저 호출해 주세요`,
        );
      }
    }
    if (!official.delete(w)) customs.delete(w);
    return self;
  };

  const build = (): readonly Wing[] => [
    ...ENTRIES.filter((entry) => official.has(entry.w)).map((entry) => official.get(entry.w) as Wing),
    ...customs.values(),
  ];

  const self: WingsBuilder = { all, allBasic, use, drop, build };
  return self;
}

export const $catalogWings: readonly Wing[] = ENTRIES.map((entry) => entry.wing);
