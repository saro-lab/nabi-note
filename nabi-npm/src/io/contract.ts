import type { LocaleText } from '../locale/index.js';
import type { ElementNode, SchemaEnv } from '../schema/index.js';

export interface ClipFile {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}

export interface PasteData {
  readonly custom: string;
  readonly html: string;
  readonly plain: string;
  readonly files: readonly ClipFile[];
  readonly types: readonly string[];
}

export interface PasteCandidate {
  readonly id: string;
  readonly label: LocaleText | string;
  build(): readonly ElementNode[];
  readonly icon?: string;
  readonly inline?: boolean;
}

export interface DocSource {
  json(): unknown;
  html(): string;
  md(): string;
}

export interface IoFilter {
  readonly id: string;
  readonly label: LocaleText | string;
  readonly paste?: (data: PasteData) => PasteCandidate | readonly PasteCandidate[] | null;
  readonly save?: {
    readonly extension: string;
    readonly write: (doc: DocSource) => string;
    readonly canonical: boolean;
    readonly lossy?: boolean;
    readonly mime?: string;
  };
  readonly read?: {
    readonly extensions: readonly string[];
    readonly run: (name: string, text: string) => unknown;
  };
}

export function $assertIoFilter(value: IoFilter): void {
  const fail = (detail: string): never => {
    throw new TypeError(`Invalid IO filter: ${detail}`);
  };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail('filter must be an object');
  const filter = value as unknown as Record<string, unknown>;
  if (typeof filter['id'] !== 'string' || filter['id'].trim() === '') fail('id must be a non-empty string');
  if (filter['paste'] !== undefined && typeof filter['paste'] !== 'function')
    fail(`"${filter['id']}" paste must be a function`);

  const save = filter['save'];
  if (save !== undefined) {
    if (typeof save !== 'object' || save === null || Array.isArray(save))
      fail(`"${filter['id']}" save must be an object`);
    const spec = save as Record<string, unknown>;
    if (typeof spec['extension'] !== 'string' || spec['extension'].length < 2 || !spec['extension'].startsWith('.')) {
      fail(`"${filter['id']}" save extension must be a non-empty dot-prefixed string`);
    }
    if (typeof spec['write'] !== 'function') fail(`"${filter['id']}" save.write must be a function`);
    if (typeof spec['canonical'] !== 'boolean') fail(`"${filter['id']}" save.canonical must be a boolean`);
    if (spec['lossy'] !== undefined && typeof spec['lossy'] !== 'boolean')
      fail(`"${filter['id']}" save.lossy must be a boolean`);
    if (spec['mime'] !== undefined && (typeof spec['mime'] !== 'string' || spec['mime'] === '')) {
      fail(`"${filter['id']}" save.mime must be a non-empty string`);
    }
  }

  const read = filter['read'];
  if (read !== undefined) {
    if (typeof read !== 'object' || read === null || Array.isArray(read))
      fail(`"${filter['id']}" read must be an object`);
    const spec = read as Record<string, unknown>;
    const extensions = spec['extensions'];
    if (!Array.isArray(extensions) || extensions.length === 0)
      fail(`"${filter['id']}" read.extensions must be a non-empty array`);
    const seen = new Set<string>();
    for (const extension of extensions as unknown[]) {
      if (typeof extension !== 'string' || extension.length < 2 || !extension.startsWith('.')) {
        fail(`"${filter['id']}" read extension must be a non-empty dot-prefixed string`);
      }
      const normalized = (extension as string).toLowerCase();
      if (seen.has(normalized)) fail(`"${filter['id']}" read extensions must be unique case-insensitively`);
      seen.add(normalized);
    }
    if (typeof spec['run'] !== 'function') fail(`"${filter['id']}" read.run must be a function`);
  }
}

export interface MdContext {
  children(separator?: string, indent?: string): string;
  escape(raw: string): string;
  html(): string;
  readonly indent: string;
  readonly env: SchemaEnv;
  readonly ordinal?: number;
}

export type MdBuilder = (node: ElementNode, ctx: MdContext) => string;
export type MdBuilders = Readonly<Record<string, MdBuilder>>;
export type MdAppendix = (nodes: readonly ElementNode[], escape: (raw: string) => string) => string;
export type MdAppendices = Readonly<Record<string, MdAppendix>>;
