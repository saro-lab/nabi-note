import { $toJson, type ElementNode, type SchemaEnv } from '../schema/index.js';
import { fragmentOf, importDoc, type ImportOptions, type ParseNode } from '../html/index.js';
import { textCandidate } from './candidates.js';
import type { IoFilter, PasteCandidate } from './contract.js';
import { NABI_FILE_EXTENSION, readNabiFile, writeNabiFile } from './file.js';
import { HTML_ICON, HTML_LABEL, MARKDOWN_ICON, MARKDOWN_LABEL, NABI_LABEL, NHTML_FILE_EXTENSION } from './marks.js';
import { parseMarkdown, type MdEnv } from './md/parse.js';
import { smellsMarkdown } from './md/sniff.js';

export interface BuiltinOptions {
  readonly env: SchemaEnv;
  readonly claim?: ImportOptions['claim'];
  readonly parse?: (html: string) => readonly ParseNode[];
  readonly md: MdEnv;
  readonly allowLocalUrls?: boolean;
}

const MD_WINGS: readonly string[] = [
  'h',
  'code',
  'quote',
  'ul',
  'ol',
  'tl',
  'hr',
  'table',
  'a',
  'img',
  'b',
  'i',
  's',
  'tf',
];

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const BUILTIN_HTML_FILTERS = new WeakSet<IoFilter>();

export function $isBuiltinHtmlFilter(filter: IoFilter): boolean {
  return BUILTIN_HTML_FILTERS.has(filter);
}

export function makeBuiltinFilters(options: BuiltinOptions): readonly IoFilter[] {
  const importOptions = (): ImportOptions => ({
    env: options.env,
    ...(options.claim ? { claim: options.claim } : {}),
    ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
  });

  const nabi: IoFilter = {
    id: 'nabi',
    label: NABI_LABEL,
    save: {
      extension: NABI_FILE_EXTENSION,
      canonical: true,
      mime: 'application/json',
      write: (doc) => writeNabiFile(doc.json()),
    },
    read: { extensions: [NABI_FILE_EXTENSION], run: (_name, text) => readNabiFile(text) },
  };

  const html: IoFilter = {
    id: 'html',
    label: HTML_LABEL,
    paste: (data) => {
      const parse = options.parse;
      if (parse === undefined || data.html === '') return null;
      const candidate: PasteCandidate = {
        id: 'html',
        label: HTML_LABEL,
        icon: HTML_ICON,
        build: () => fragmentOf(importDoc(parse(data.html), importOptions())),
      };
      return candidate;
    },
    save: { extension: NHTML_FILE_EXTENSION, canonical: false, mime: 'text/html', write: (doc) => doc.html() },
    read: {
      extensions: [NHTML_FILE_EXTENSION, '.html', '.htm', '.xhtml', '.shtml'],
      run: (_name, text) => {
        const parse = options.parse;
        if (parse === undefined) return null;
        return $toJson(importDoc(parse(text), importOptions()));
      },
    },
  };
  BUILTIN_HTML_FILTERS.add(html);

  const md: IoFilter = {
    id: 'markdown',
    label: MARKDOWN_LABEL,
    paste: (data) => {
      if (data.plain === '' || !smellsMarkdown(data.plain)) return null;
      if (!MD_WINGS.some((w) => options.md.has(w))) return null;
      const built = parseMarkdown(data.plain, options.md);
      if (same(built, textCandidate(data.plain, '').build())) return null;
      const candidate: PasteCandidate = {
        id: 'markdown',
        label: MARKDOWN_LABEL,
        icon: MARKDOWN_ICON,
        build: (): readonly ElementNode[] => built,
      };
      return candidate;
    },
    save: {
      extension: '.md',
      canonical: false,
      mime: 'text/markdown',
      lossy: true,
      write: (doc) => doc.md(),
    },
    read: { extensions: ['.md', '.markdown'], run: (_name, text) => parseMarkdown(text, options.md) },
  };

  return [nabi, html, md];
}
