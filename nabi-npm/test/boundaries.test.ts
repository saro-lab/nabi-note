import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { done, ok } from './net.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

const ORDER = [
  'style',
  'locale',
  'code',
  'schema',
  'doc',
  'caret',
  'html',
  'io',
  'editor',
  'wing',
  'wings',
  'surface',
  'ui',
  'viewer',
];

const CEILING: Record<string, string> = {};

const NO_TOP_LEVEL_STATE = ['schema', 'doc', 'caret', 'editor', 'wing', 'wings'];

const DOM_LAYERS = ['surface', 'ui', 'viewer'];
const DOM_EXEMPT = 'html/parse.ts';

const rank = (layer: string): number => ORDER.indexOf(layer);
const layerOf = (rel: string): string => {
  const parts = rel.split('/');
  return parts.length > 1 ? parts[0]! : '';
};
const wingOf = (rel: string): string => {
  const parts = rel.split('/');
  return parts[0] === 'wings' && parts.length > 2 ? parts[1]! : '';
};
const lineAt = (source: string, index: number): number => source.slice(0, index).split('\n').length;

function scan(source: string): { code: string; bare: string } {
  const code: string[] = [];
  const bare: string[] = [];
  const keep = (ch: string): void => {
    code.push(ch);
    bare.push(ch);
  };
  const blank = (ch: string): void => {
    const filler = ch === '\n' ? '\n' : ' ';
    code.push(filler);
    bare.push(filler);
  };
  const text = (ch: string): void => {
    code.push(ch);
    bare.push(ch === '\n' ? '\n' : ' ');
  };
  const startsRegex = (prev: string): boolean => prev === '' || !/[\w$)\]]/.test(prev);

  const modes: string[] = ['code'];
  const braces: number[] = [0];
  let prev = '';
  let i = 0;
  while (i < source.length) {
    const mode = modes[modes.length - 1]!;
    const ch = source[i]!;
    const next = source[i + 1] ?? '';

    if (mode === 'code') {
      if (ch === '/' && next === '/') {
        while (i < source.length && source[i] !== '\n') blank(source[i++]!);
        continue;
      }
      if (ch === '/' && next === '*') {
        blank(source[i++]!);
        blank(source[i++]!);
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) blank(source[i++]!);
        if (i < source.length) {
          blank(source[i++]!);
          blank(source[i++]!);
        }
        continue;
      }
      if (ch === '/' && startsRegex(prev)) {
        text(source[i++]!);
        let inClass = false;
        while (i < source.length) {
          const c = source[i]!;
          if (c === '\\') {
            text(source[i++]!);
            if (i < source.length) text(source[i++]!);
            continue;
          }
          if (c === '[') inClass = true;
          else if (c === ']') inClass = false;
          else if (c === '/' && !inClass) {
            text(source[i++]!);
            break;
          }
          text(source[i++]!);
        }
        prev = '/';
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        keep(ch);
        modes.push(ch === "'" ? 'sq' : ch === '"' ? 'dq' : 'tpl');
        i += 1;
        continue;
      }
      if (ch === '}' && modes.length > 1 && braces[braces.length - 1] === 0) {
        keep(ch);
        modes.pop();
        braces.pop();
        prev = '}';
        i += 1;
        continue;
      }
      if (ch === '{') braces[braces.length - 1] += 1;
      if (ch === '}') braces[braces.length - 1] -= 1;
      keep(ch);
      if (ch.trim() !== '') prev = ch;
      i += 1;
      continue;
    }

    if (ch === '\\') {
      text(source[i++]!);
      if (i < source.length) text(source[i++]!);
      continue;
    }
    if ((mode === 'sq' && ch === "'") || (mode === 'dq' && ch === '"') || (mode === 'tpl' && ch === '`')) {
      keep(ch);
      modes.pop();
      prev = ch;
      i += 1;
      continue;
    }
    if (mode === 'tpl' && ch === '$' && next === '{') {
      keep(ch);
      keep(next);
      modes.push('code');
      braces.push(0);
      prev = '{';
      i += 2;
      continue;
    }
    text(ch);
    i += 1;
  }
  return { code: code.join(''), bare: bare.join('') };
}

function specifiers(code: string): { spec: string; index: number }[] {
  const found: { spec: string; index: number }[] = [];
  const patterns = [
    /\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s+['"]([^'"]+)['"]/g,
  ];
  for (const pattern of patterns) {
    for (const match of code.matchAll(pattern)) found.push({ spec: match[1]!, index: match.index ?? 0 });
  }
  return found;
}

function walk(dir: string, base: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, base));
      continue;
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) continue;
    out.push(
      full
        .slice(base.length + 1)
        .split(sep)
        .join('/'),
    );
  }
  return out;
}

const files = existsSync(SRC) ? walk(SRC, SRC).sort() : [];
const sources = files.map((rel) => {
  const raw = readFileSync(join(SRC, rel.split('/').join(sep)), 'utf8');
  return { rel, layer: layerOf(rel), wing: wingOf(rel), ...scan(raw) };
});

const wingsToUi: string[] = [];
const siblingWing: string[] = [];
const wrongWay: string[] = [];
const domInHtml: string[] = [];
const topLevelState: string[] = [];

for (const file of sources) {
  for (const { spec, index } of specifiers(file.code)) {
    if (!spec.startsWith('.')) continue;
    const joined = join(dirname(file.rel), spec).split(sep).join('/');
    if (joined.startsWith('..')) continue;
    const target = layerOf(joined);
    const targetWing = wingOf(joined);
    const at = `${file.rel}:${lineAt(file.code, index)} → ${spec}`;

    if (file.layer === 'wings' && target === 'ui') {
      wingsToUi.push(at);
      continue;
    }
    if (
      file.layer === 'wings' &&
      target === 'wings' &&
      file.wing !== '' &&
      targetWing !== '' &&
      file.wing !== targetWing
    ) {
      siblingWing.push(`${at} (${file.wing} → ${targetWing})`);
      continue;
    }
    if (file.layer === '' || target === '' || file.layer === target) continue;
    if (rank(file.layer) < 0 || rank(target) < 0) continue;
    const ceiling = rank(CEILING[file.layer] ?? file.layer);
    if (rank(target) > ceiling) wrongWay.push(`${at} (${file.layer} 이 ${target} 을 부른다)`);
  }

  if (rank(file.layer) >= 0 && !DOM_LAYERS.includes(file.layer) && file.rel !== DOM_EXEMPT) {
    for (const match of file.bare.matchAll(/\b(document|window)\b/g)) {
      domInHtml.push(`${file.rel}:${lineAt(file.bare, match.index ?? 0)} — ${match[1]}`);
    }
  }

  if (NO_TOP_LEVEL_STATE.includes(file.layer)) {
    for (const match of file.bare.matchAll(/^(?:export\s+)?(let|var)\b/gm)) {
      topLevelState.push(`${file.rel}:${lineAt(file.bare, match.index ?? 0)} — ${match[1]}`);
    }
  }
}

ok('wings 가 ui 를 안 부른다', wingsToUi.length === 0, wingsToUi);
ok('wing 이 형제 wing 을 안 부른다 (공용은 wing/ 층)', siblingWing.length === 0, siblingWing);
ok('의존은 아래로만 흐른다', wrongWay.length === 0, wrongWay);
ok(`surface 아래 층에 DOM 어휘가 없다 (${DOM_EXEMPT} 예외)`, domInHtml.length === 0, domInHtml);
ok('schema~wings 층에 모듈 최상위 가변 상태가 없다', topLevelState.length === 0, topLevelState);

done(`boundaries(소스 ${files.length}개)`);
