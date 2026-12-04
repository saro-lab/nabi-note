export const NABI_FILE_EXTENSION = '.nabi';

export interface NabiFileBody {
  readonly version: string;
  readonly body: unknown;
}

export const NABI_VERSION = '1.6.4';
export const NABI_FILE_VERSION = NABI_VERSION.split('.').slice(0, 2).join('.');

export function writeNabiFile(body: unknown): string {
  const file: NabiFileBody = { version: NABI_FILE_VERSION, body };
  return JSON.stringify(file);
}

export function readNabiFile(text: string): unknown | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (Array.isArray(value)) return value;
  if (typeof value !== 'object' || value === null) return null;
  const holder = value as Partial<NabiFileBody>;
  const body = 'body' in holder ? holder.body : value;
  return body === undefined || body === null ? null : body;
}

export function isNabiFile(file: { readonly name?: string }): boolean {
  return (file.name ?? '').toLowerCase().endsWith(NABI_FILE_EXTENSION);
}

export function today(now = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function defaultFileName(name = 'document', now = new Date()): string {
  return `${today(now)} ${name}${NABI_FILE_EXTENSION}`;
}

export interface NabiFileText {
  readonly name: string;
  readonly text: string;
  readonly mime?: string;
}

export interface FileStore {
  save(file: NabiFileText): void | PromiseLike<void>;
  open(signal?: AbortSignal): PromiseLike<NabiFileText | null>;
}
