import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defaultWings, makeTranslator } from 'nabi-note';
import { $createNabiWith } from '../../nabi-npm/src/wing/index.ts';
import { defaultWings as sourceWings } from '../../nabi-npm/src/wings/index.ts';
import { makeRegistry, renderStoredEditorHtml, renderToolbarHtml, renderViewToolsHtml } from 'nabi-note/ssr';
import { tinyHtml } from '../../nabi-npm/test/tiny-html.ts';
import { messages } from '../docs/.vitepress/locales/index.ts';
import { SAMPLE_KEYS, messageKeyFor, type SampleKey, type SampleTree, type SampleTrees } from '../docs/.vitepress/src/sample.ts';
import { trees as koTrees } from '../docs/.vitepress/trees/ko.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../docs/.vitepress/trees');

const checking = process.argv.includes('--check');
const stale: string[] = [];

function freeze(name: string, text: string): void {
  const at = resolve(out, name);
  if (!checking) {
    writeFileSync(at, text);
    return;
  }
  let had = '';
  try {
    had = readFileSync(at, 'utf8');
  } catch {
    stale.push(`${name} — 파일이 없다`);
    return;
  }
  if (had !== text) stale.push(`${name} — 굳힌 것이 지금 코드가 내는 것과 다르다`);
}

const open = { allowLocalUrls: true } as const;

const registry = makeRegistry(defaultWings);

const directTrees: Readonly<Partial<Record<string, SampleTrees>>> = { ko: koTrees };

function treeOf(html: string): unknown[] {
  const { nabi } = $createNabiWith(sourceWings, { ...open, parseHtml: tinyHtml });
  if (!nabi.setHtml(html)) throw new Error('setHtml 이 거절했다');
  const tree = nabi.getJson();

  const seen = $createNabiWith(sourceWings, { ...open, doc: tree });
  if (seen.nabi.getHtml() !== nabi.getHtml()) throw new Error('트리 왕복이 원고와 어긋난다');
  return tree;
}

function checkedTree(tree: SampleTree, code: string, key: string): unknown[] {
  const { nabi } = $createNabiWith(sourceWings, { ...open, doc: tree });
  const normalized = nabi.getJson();
  if (JSON.stringify(normalized) !== JSON.stringify(tree)) {
    throw new Error(`${code} ${key} NABI TREE가 정규형이 아니다`);
  }
  return normalized;
}

mkdirSync(out, { recursive: true });

let count = 0;
const chipRows: string[] = [];

for (const [code, sheet] of Object.entries(messages)) {
  const direct = directTrees[code];
  const lines: string[] | null = direct
    ? null
    : [
        "import type { SampleTrees } from '../src/sample.ts'",
        '',
        'export const trees: SampleTrees = {',
      ];
  let mainTree: unknown[] | null = null;
  const keys = direct ? Object.keys(direct) as SampleKey[] : SAMPLE_KEYS;
  for (const key of keys) {
    let tree: unknown[];
    if (direct) {
      const sample = direct[key];
      if (!sample) throw new Error(`${code} ${key} 예문이 없다`);
      tree = checkedTree(sample, code, key);
    } else {
      const html = (sheet as Record<string, string>)[messageKeyFor(key)];
      if (typeof html !== 'string') throw new Error(`${code} 사전에 ${messageKeyFor(key)} 가 없다`);
      tree = treeOf(html);
    }
    if (key === 'main') mainTree = tree;
    lines?.push(`  ${key}: ${JSON.stringify(tree)},`);
    count += 1;
  }
  if (lines) {
    lines.push('}', '');
    freeze(`${code}.ts`, lines.join('\n'));
  }

  if (mainTree === null) throw new Error(`${code} 에 홈 예문(main)이 없다`);
  const mainHtml = renderStoredEditorHtml(mainTree, registry, open);
  if (mainHtml === null) throw new Error(`${code} 의 홈 예문을 미리 그리지 못했다`);
  freeze(
    `${code}.ssr.ts`,
    [
      `export const mainHtml = ${JSON.stringify(mainHtml)}`,
      '',
      `export const toolbarHtml = ${JSON.stringify(renderToolbarHtml({ registry, locale: code }))}`,
      '',
      `export const viewToolsHtml = ${JSON.stringify(renderViewToolsHtml({ locale: code }))}`,
      '',
    ].join('\n'),
  );

  const t = makeTranslator(code);
  const chips = defaultWings
    .filter((wing) => wing.button !== undefined || wing.buttons !== undefined)
    .map((wing) => ({ id: wing.w, label: t.pick(wing.button?.label, `wing.${wing.w}`) }));
  chipRows.push(`  ${JSON.stringify(code)}: ${JSON.stringify(chips)},`);

  console.log(
    `[build-trees] ${code} — 예문 ${keys.length}${direct ? ' 직접 트리' : ''}, 홈 미리그리기 ${mainHtml.length}자, 칩 ${chips.length}`,
  );
}

freeze(
  'chips.ts',
  [
    'export interface Chip {',
    '  readonly id: string',
    '  readonly label: string',
    '}',
    '',
    'export const chips: Readonly<Record<string, readonly Chip[]>> = {',
    ...chipRows,
    '}',
    '',
  ].join('\n'),
);

if (checking) {
  if (stale.length > 0) {
    console.error('[build-trees] 굳힌 것이 낡았다 — `npm run build:trees` 를 돌려라:');
    for (const line of stale) console.error(`  - ${line}`);
    process.exit(1);
  }
  console.log('[build-trees] 굳힌 것이 지금 코드와 같다 (트리·홈 미리그리기·툴바·칩).');
} else {
  console.log(`[build-trees] 예문 ${count}벌을 검증하고 생성물을 굳혔다.`);
}
