import type { AttrValue, ElementNode, NabiNode } from '../../schema/index.js';
import { P } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import { ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import { safeUrl } from '../../html/url.js';
import { LUMP_DEFAULT_ALIGN, LUMP_DEFAULT_WIDTH, type Wing } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';

export interface UploadFile {
  readonly name: string;
  readonly size: number;
  readonly type: string;
}

export interface UploadItem {
  readonly kind: 'image' | 'file' | 'text';
  readonly uri: string;
  readonly name: string;
}

const MB = 1024 * 1024;

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0
    ? name
        .slice(dot + 1)
        .trim()
        .toLowerCase()
    : '';
}

const EXTENSION_SHAPE = /^[a-z0-9]{1,8}$/;

export function formatBytes(bytes: number): string {
  if (bytes >= MB) {
    const value = bytes / MB;
    return `${Number.isInteger(value) ? value : value.toFixed(1)}MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

export interface UploadLimits {
  readonly extensions?: readonly string[];
  readonly maxFileSize?: number;
  readonly maxTotalSize?: number;
}

export interface UploadReject {
  readonly code: string;
  readonly file: UploadFile | null;
  readonly max?: string;
}

export function acceptFiles<T extends UploadFile>(
  files: readonly T[],
  limits: UploadLimits,
  reject?: (problem: UploadReject) => void,
): T[] {
  const allowed = limits.extensions ? new Set(limits.extensions.map((e) => e.trim().toLowerCase())) : null;
  const maxFile = Math.max(0, limits.maxFileSize ?? 10 * MB);
  const maxTotal = Math.max(0, limits.maxTotalSize ?? 10 * MB);
  const passed: T[] = [];

  for (const file of files) {
    if (allowed && !allowed.has(extensionOf(file.name))) {
      reject?.({ code: 'unsupported_type', file });
      continue;
    }
    if (file.size <= 0) {
      reject?.({ code: 'empty_file', file });
      continue;
    }
    if (maxFile > 0 && file.size > maxFile) {
      reject?.({ code: 'file_too_large', file, max: formatBytes(maxFile) });
      continue;
    }
    passed.push(file);
  }

  const total = passed.reduce((sum, file) => sum + file.size, 0);
  if (maxTotal > 0 && total > maxTotal) {
    reject?.({ code: 'total_too_large', file: null, max: formatBytes(maxTotal) });
    return [];
  }
  return passed;
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg', 'ico', 'heic', 'heif']);

export function isImageFile(file: UploadFile): boolean {
  if (file.type.startsWith('image/')) return true;
  return file.type === '' && IMAGE_EXTENSIONS.has(extensionOf(file.name));
}

export interface CommitOptions {
  readonly allowLocalUrls?: boolean;
}

function blockOf(item: UploadItem, allowLocal: boolean, label: string): ElementNode | null {
  const uri = safeUrl(item.uri, allowLocal);
  const name = item.name.trim();
  if (uri === null) return name === '' ? null : { w: P, ch: [name] };
  if (item.kind === 'text') return { w: P, ch: [name === '' ? uri : name] };
  if (item.kind === 'image') {
    const a: Record<string, AttrValue> = { src: uri, w: LUMP_DEFAULT_WIDTH };
    return { w: P, a: { a: LUMP_DEFAULT_ALIGN }, ch: [{ w: 'img', a, ch: [] }] };
  }
  const extension = extensionOf(name);
  const file = EXTENSION_SHAPE.test(extension) ? extension : '';
  return { w: P, ch: [{ w: 'a', a: { href: uri, file }, ch: [label === '' ? uri : label] }] };
}

function itemsArg(raw: unknown): UploadItem[] {
  if (!Array.isArray(raw)) return [];
  const out: UploadItem[] = [];
  for (const value of raw) {
    if (typeof value !== 'object' || value === null) continue;
    const item = value as Partial<UploadItem>;
    if (typeof item.uri !== 'string' || item.uri === '') continue;
    const kind = item.kind === 'image' || item.kind === 'text' ? item.kind : 'file';
    out.push({ kind, uri: item.uri, name: typeof item.name === 'string' ? item.name : '' });
  }
  return out;
}

const UPLOAD_NAME: LocaleText = {
  ko: '파일 업로드',
  en: 'Upload',
  ja: 'ファイルをアップロード',
  zh: '上传文件',
  de: 'Datei hochladen',
  fr: 'Téléverser un fichier',
  es: 'Subir archivo',
  pt: 'Enviar arquivo',
  ru: 'Загрузить файл',
  ar: 'رفع ملف',
  hi: 'फ़ाइल अपलोड करें',
  bn: 'ফাইল আপলোড করুন',
  ur: 'فائل اپ لوڈ کریں',
  id: 'Unggah berkas',
};

const UPLOAD_ICON = 'upload-upload';

export function makeUploadWing(options: CommitOptions = {}): Wing {
  const allowLocal = options.allowLocalUrls === true;

  const commitUpload: Command = (doc, sel, args) => {
    const items = itemsArg(args['items']);
    if (items.length === 0) return null;
    const raw = args['label'];
    const label = typeof raw === 'string' ? raw.trim() : '';
    const blocks = items
      .map((item) => blockOf(item, allowLocal, label))
      .filter((block): block is ElementNode => block !== null);
    if (blocks.length === 0) return null;

    const [, end] = ordered(sel);
    const top = (end.path[0] ?? doc.length - 1) as number;
    const anchor = doc[top];
    const empty = anchor !== undefined && anchor.w === P && anchor.ch.length === 0;
    const head = doc.slice(0, empty ? top : top + 1);
    const next = [...head, ...blocks, ...doc.slice(top + 1)];

    const landed = blocks[blocks.length - 1] as ElementNode;
    const index = head.length + blocks.length - 1;
    const inner = landed.ch[0];
    const isLump = typeof inner !== 'string' && inner !== undefined && inner.w === 'img';
    const offset = isLump ? 1 : lengthOfInline(landed.ch);
    const caret = { path: [index], offset };
    return { doc: next, selection: { anchor: caret, focus: caret } };
  };

  const wing: Wing = {
    w: 'upload',
    place: 'tool',
    requiresAnyOf: ['img', 'a'],
    commands: { commitUpload },
    button: {
      group: 'media',
      icon: UPLOAD_ICON,
      label: UPLOAD_NAME,
      action: { kind: 'file' },
    },
  };
  $markBuiltinAttrOwner(wing, []);
  return wing;
}

function lengthOfInline(nodes: readonly NabiNode[]): number {
  let total = 0;
  for (const node of nodes) {
    if (typeof node === 'string') total += node.length;
    else total += lengthOfInline(node.ch);
  }
  return total;
}

export const uploadWing: Wing = makeUploadWing();
