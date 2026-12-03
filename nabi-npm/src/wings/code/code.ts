import { BR, P, isElement, isWrapper, type ElementNode, type NabiNode } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import { DEFAULT_BUILDERS } from '../../html/index.js';
import { language } from '../../html/values.js';
import { caretAt, isCollapsed, ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import { replaceAt } from '../../doc/index.js';
import { blockOwnerAt, exitWrapper } from '../../wing/ops.js';
import { type OnKey, type Wing } from '../../wing/index.js';
import type { MdBuilder } from '../../io/index.js';
import type { LocaleText } from '../../locale/index.js';
import { codeAttach } from './paint.js';

const CODE_NAME: LocaleText = {
  ko: '코드',
  en: 'Code',
  ja: 'コード',
  zh: '代码',
  de: 'Code',
  fr: 'Code',
  es: 'Código',
  pt: 'Código',
  ru: 'Код',
  ar: 'شيفرة',
  hi: 'कोड',
  bn: 'কোড',
  ur: 'کوڈ',
  id: 'Kode',
};
const LANGUAGE_NAME: LocaleText = {
  ko: '언어',
  en: 'Language',
  ja: '言語',
  zh: '语言',
  de: 'Sprache',
  fr: 'Langage',
  es: 'Lenguaje',
  pt: 'Linguagem',
  ru: 'Язык',
  ar: 'اللغة',
  hi: 'भाषा',
  bn: 'ভাষা',
  ur: 'زبان',
  id: 'Bahasa',
};
const LANGUAGE_CLEAR: LocaleText = {
  ko: '언어 없음',
  en: 'No language',
  ja: '言語なし',
  zh: '无语言',
  de: 'Keine Sprache',
  fr: 'Aucun langage',
  es: 'Sin lenguaje',
  pt: 'Sem linguagem',
  ru: 'Без языка',
  ar: 'بدون لغة',
  hi: 'कोई भाषा नहीं',
  bn: 'ভাষা নেই',
  ur: 'کوئی زبان نہیں',
  id: 'Tanpa bahasa',
};

const CODE_ICON = 'code-code';

const COMMON_LANGUAGES: readonly string[] = [
  'javascript',
  'typescript',
  'jsx',
  'tsx',
  'python',
  'java',
  'kotlin',
  'swift',
  'c',
  'cpp',
  'csharp',
  'go',
  'rust',
  'php',
  'ruby',
  'sql',
  'html',
  'xml',
  'css',
  'scss',
  'json',
  'yaml',
  'toml',
  'markdown',
  'bash',
  'powershell',
  'dockerfile',
  'diff',
];

const CODE_CSS = `
.nabi-content pre {
  position: relative; background: var(--nabi-soft); border-radius: .5rem; padding: .9rem 1rem;
  overflow-x: auto; font-size:.75rem; font-family: var(--nabi-font-mono, var(--nabi-font-mono-fallback)); min-block-size: 1.6em; box-sizing: content-box;
}
.nabi-content pre > code { font-family: inherit; font-size: inherit; white-space: pre-wrap; }
.nabi-content pre::before {
  content: attr(data-nabi-lang); position: absolute; top: .4rem; right: .7rem; z-index: 2;
  max-width: calc(100% - 1rem); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--nabi-fg); font: .7rem/1.7 var(--nabi-font, var(--nabi-font-fallback));
  opacity: .7; transition: opacity 200ms ease; pointer-events: none; user-select: none;
}
.nabi-content pre:has(> .nabi-code-copy):hover::before,
.nabi-content pre:has(> .nabi-code-copy:focus-visible)::before,
.nabi-content pre:has(> .nabi-code-copy[data-copy-state="copied"])::before { opacity: 0; }
.nabi-content .nabi-code-copy {
  position: absolute; top: .3rem; right: .35rem; z-index: 3;
  width: 1.8rem; height: 1.8rem; padding: 0; border: 0; border-radius: 6px;
  background: transparent; color: var(--nabi-muted); cursor: pointer;
  font-family: var(--nabi-font, var(--nabi-font-fallback)); user-select: none;
  opacity: 0; pointer-events: none; transition: opacity 200ms ease, background-color 120ms ease;
}
.nabi-content pre:hover > .nabi-code-copy,
.nabi-content .nabi-code-copy:focus-visible { opacity: 1; pointer-events: auto; }
.nabi-content .nabi-code-copy:hover { background: color-mix(in srgb, var(--nabi-fg) 10%, transparent); }
.nabi-content .nabi-code-copy:focus-visible { outline: 2px solid var(--nabi-accent); outline-offset: 1px; }
.nabi-content .nabi-code-copy::before {
  content: ''; display: block; width: 100%; height: 100%; background: currentColor;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='9' y='9' width='11' height='11' rx='2'/%3E%3Cpath d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'/%3E%3C/svg%3E") center / .95rem no-repeat;
}
.nabi-content .nabi-code-copy[data-copy-state="copied"] { opacity: 1; color: var(--nabi-accent); }
.nabi-content .nabi-code-copy[data-copy-state="copied"]::before {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E");
}
.nabi-content .nabi-code-copy[data-copy-state="failed"] { color: var(--nabi-danger, #c33); }
@media (hover: none) {
  .nabi-content pre > .nabi-code-copy { opacity: 1; pointer-events: auto; }
  .nabi-content pre:has(> .nabi-code-copy)::before { opacity: 0; }
}
.nabi-content [data-nabi-token="comment"] { color: #7a8a7a; font-style: italic; }
.nabi-content [data-nabi-token="string"] { color: #a2543a; }
.nabi-content [data-nabi-token="keyword"] { color: #7b4fd0; }
.nabi-content [data-nabi-token="number"] { color: #2f6fd0; }
.nabi-content [data-nabi-token="literal"] { color: #2f8f4e; }
`;

const setCodeLanguage: Command = (doc, sel, args) => {
  const [start] = ordered(sel);
  const owner = blockOwnerAt(doc, start.path, 'code');
  const box = owner?.node;
  if (!owner || !box) return null;
  const lang = typeof args['lang'] === 'string' ? language(args['lang']) : undefined;
  if ((box.a?.['lang'] ?? undefined) === lang) return null;
  const next: ElementNode = {
    w: 'code',
    ...(lang !== undefined ? { a: { lang } } : {}),
    ch: box.ch,
    ...(box._id !== undefined ? { _id: box._id } : {}),
  };
  return { doc: replaceAt(doc, owner.path, [next]), selection: sel };
};

function plainChildren(nodes: readonly NabiNode[]): NabiNode[] {
  const out: NabiNode[] = [];
  const push = (node: NabiNode): void => {
    if (typeof node === 'string') {
      if (node === '') return;
      const last = out[out.length - 1];
      if (typeof last === 'string') {
        out[out.length - 1] = last + node;
        return;
      }
    }
    out.push(node);
  };
  for (const node of nodes) {
    if (typeof node === 'string') {
      push(node);
      continue;
    }
    if (node.w === BR) {
      push(node.ch.length === 0 ? node : { w: BR, ch: [] });
      continue;
    }
    for (const inner of plainChildren(node.ch)) push(inner);
  }
  return out;
}

function repairCode(node: ElementNode): ElementNode {
  const ch = plainChildren(node.ch);
  const lang = language(node.a?.['lang']);
  const keys = Object.keys(node.a ?? {});
  const sameCh = ch.length === node.ch.length && ch.every((child, i) => child === node.ch[i]);
  const sameAttrs = lang === undefined ? keys.length === 0 : lang === node.a?.['lang'] && keys.length === 1;
  if (sameCh && sameAttrs) return node;
  return {
    w: node.w,
    ...(lang !== undefined ? { a: { lang } } : {}),
    ch,
    ...(node._id !== undefined ? { _id: node._id } : {}),
  };
}

const toggleCode: Command = (doc, sel, args, env) => {
  const [start, end] = ordered(sel);
  const a = (start.path[0] ?? 0) as number;
  const b = (end.path[0] ?? a) as number;
  const covered = doc.slice(a, b + 1);
  if (covered.length === 0) return null;

  const boxIn = (block: ElementNode): ElementNode | null => {
    if (!isWrapper(block, env)) return null;
    const inner = block.ch[0];
    return isElement(inner) && inner.w === 'code' ? inner : null;
  };

  if (covered.every((block) => boxIn(block) !== null)) {
    const blocks: ElementNode[] = [];
    for (const block of covered) {
      const box = boxIn(block) as ElementNode;
      let line: NabiNode[] = [];
      for (const child of box.ch) {
        if (isElement(child) && child.w === BR) {
          blocks.push({ w: P, ch: line });
          line = [];
          continue;
        }
        line.push(child);
      }
      blocks.push({ w: P, ch: line });
    }
    const next = [...doc.slice(0, a), ...blocks, ...doc.slice(b + 1)];
    return { doc: next, selection: caretAt({ path: [a], offset: 0 }) };
  }

  const lines: NabiNode[] = [];
  covered.forEach((block, i) => {
    if (i > 0) lines.push({ w: BR, ch: [] });
    for (const piece of plainChildren(block.ch)) lines.push(piece);
  });
  const lang = typeof args['lang'] === 'string' ? language(args['lang']) : undefined;
  const box: ElementNode = { w: 'code', ...(lang !== undefined ? { a: { lang } } : {}), ch: lines };
  const next = [...doc.slice(0, a), { w: P, ch: [box] } as ElementNode, ...doc.slice(b + 1)];
  return { doc: next, selection: caretAt({ path: [a, 0], offset: 0 }) };
};

const INDENT = '    ';

function codeCells(node: ElementNode): string[] {
  const out: string[] = [];
  for (const child of node.ch) {
    if (typeof child === 'string') out.push(...child.split(''));
    else if (isElement(child) && child.w === BR) out.push('\n');
  }
  return out;
}

function codeChildren(cells: readonly string[]): NabiNode[] {
  const out: NabiNode[] = [];
  let buffer = '';
  for (const cell of cells) {
    if (cell === '\n') {
      if (buffer !== '') out.push(buffer);
      buffer = '';
      out.push({ w: BR, ch: [] });
      continue;
    }
    buffer += cell;
  }
  if (buffer !== '') out.push(buffer);
  return out;
}

function lineStarts(cells: readonly string[]): number[] {
  const out = [0];
  for (let i = 0; i < cells.length; i += 1) if (cells[i] === '\n') out.push(i + 1);
  return out;
}

function touchedLines(cells: readonly string[], from: number, to: number): number[] {
  const starts = lineStarts(cells);
  return starts.filter((at, i) => {
    const next = starts[i + 1];
    const end = next === undefined ? cells.length : next - 1;
    return at <= to && end >= from;
  });
}

function trimWidth(cells: readonly string[], at: number): number {
  let n = 0;
  while (n < INDENT.length && cells[at + n] === ' ') n += 1;
  return n;
}

const sameArray = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

const onKey: OnKey = (intent, doc, sel, env, owner) => {
  if (owner.node.w !== 'code') return null;

  if (intent.key === 'arrow') {
    if (!isCollapsed(sel) || (intent.dir !== 'up' && intent.dir !== 'down')) return null;
    const cells = codeCells(owner.node);
    const starts = lineStarts(cells);
    const [line] = touchedLines(cells, sel.focus.offset, sel.focus.offset);
    const boundary = intent.dir === 'up' ? starts[0] : starts[starts.length - 1];
    if (line === undefined || line !== boundary) return null;
    return intent.atVisualEdge === false ? null : exitWrapper(doc, owner.path, intent.dir, env);
  }

  if (intent.key !== 'tab' && intent.key !== 'shiftTab') return null;

  const cells = codeCells(owner.node);
  const [start, end] = ordered(sel);
  const inBox = (pos: { readonly path: readonly number[] }): boolean => sameArray(pos.path, owner.path);
  if (!inBox(start) || !inBox(end)) return null;
  const collapsed = start.offset === end.offset;

  if (intent.key === 'tab' && collapsed) {
    const next = [...cells.slice(0, start.offset), ...INDENT.split(''), ...cells.slice(start.offset)];
    const at = { path: owner.path, offset: start.offset + INDENT.length };
    return { doc: replaceAt(doc, owner.path, [{ ...owner.node, ch: codeChildren(next) }]), selection: caretAt(at) };
  }

  const lines = touchedLines(cells, start.offset, end.offset);
  if (lines.length === 0) return null;

  const width = new Map<number, number>();
  for (const at of lines) width.set(at, intent.key === 'tab' ? INDENT.length : -trimWidth(cells, at));
  const moved = [...width.values()].some((n) => n !== 0);
  if (!moved) return { doc, selection: sel };

  const next = [...cells];
  for (const at of [...lines].reverse()) {
    const n = width.get(at) ?? 0;
    if (n > 0) next.splice(at, 0, ...INDENT.split(''));
    else if (n < 0) next.splice(at, -n);
  }

  const move = (offset: number): number => {
    let shift = 0;
    let own = 0;
    for (const at of lines) {
      const n = width.get(at) ?? 0;
      if (at < offset) shift += n;
      if (at <= offset) own = at + Math.max(0, n);
    }
    return Math.max(own, offset + shift);
  };
  const from = { path: owner.path, offset: move(start.offset) };
  const to = { path: owner.path, offset: move(end.offset) };
  return {
    doc: replaceAt(doc, owner.path, [{ ...owner.node, ch: codeChildren(next) }]),
    selection: collapsed ? caretAt(from) : { anchor: from, focus: to },
  };
};

const FENCE = /^```([\w+#.-]{1,24})?$/;
const fenceArgs = (m: RegExpMatchArray): { name: string; args?: Record<string, unknown> } => ({
  name: 'toggleCode',
  ...(m[1] ? { args: { lang: m[1] } } : {}),
});

const codeMd: MdBuilder = (node) => {
  let body = '';
  for (const child of node.ch) body += typeof child === 'string' ? child : '\n';
  const longest = Math.max(2, ...[...body.matchAll(/^`+/gm)].map((m) => (m[0] as string).length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}${language(node.a?.['lang']) ?? ''}\n${body}\n${fence}`;
};

export const codeWing: Wing = {
  w: 'code',
  place: 'container',
  basic: true,
  holds: 'inline',
  noAlign: true,
  toHtml: DEFAULT_BUILDERS['code'],
  toMd: codeMd,
  repair: repairCode,
  onKey,
  currentValue: (node) => language(node.a?.['lang']),
  commands: { toggleCode, setCodeLanguage },
  context: {
    title: LANGUAGE_NAME,
    controls: [
      {
        kind: 'prompt',
        name: 'lang',
        command: 'setCodeLanguage',
        icon: CODE_ICON,
        label: LANGUAGE_NAME,
        fields: [{ name: 'lang', label: LANGUAGE_NAME, attr: 'lang', optional: true }],
      },
      {
        kind: 'button',
        name: 'clear',
        command: 'setCodeLanguage',
        args: { lang: '' },
        label: LANGUAGE_CLEAR,
        visible: (node) => typeof node.a?.['lang'] === 'string' && node.a['lang'] !== '',
      },
      ...COMMON_LANGUAGES.map((lang) => ({
        kind: 'button' as const,
        name: lang,
        command: 'setCodeLanguage',
        args: { lang },
        label: { ko: lang, en: lang },
      })),
    ],
  },
  attach: codeAttach,
  inputRules: [
    { trigger: 'space', pattern: FENCE, run: fenceArgs },
    { trigger: 'enter', pattern: FENCE, run: fenceArgs },
  ],
  button: {
    group: 'container',
    icon: CODE_ICON,
    label: CODE_NAME,
    action: { kind: 'command', command: 'toggleCode' },
  },
  styles: CODE_CSS,
};

$markBuiltinAttrOwner(codeWing, ['code']);
