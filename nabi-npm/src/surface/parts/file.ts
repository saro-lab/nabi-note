import type { LocaleInput } from '../../locale/index.js';
import { localeValue, translate, type LocaleText } from '../../locale/index.js';
import { hostOf, type Nabi } from '../../editor/index.js';
import type { ParseNode } from '../../html/index.js';
import { AsyncMountScope, DisposerStack, openFilePicker } from '../../lifecycle.js';
import { collectSheets } from '../../style/index.js';
import type { Registry } from '../../wing/index.js';
import {
  NABI_FILE_EXTENSION,
  renderMarkdown,
  textCandidate,
  today,
  writeHtmlFile,
  type DocSource,
  type FileStore,
  type IoFilter,
} from '../../io/index.js';
import { ioFiltersOf } from '../filters.js';

export function browserFileStore(owner: Document, accept: readonly string[] = []): FileStore {
  return {
    save({ name, text, mime }) {
      const view = owner.defaultView;
      const blob = new Blob([text], { type: mime ?? 'application/json' });
      const url = view ? view.URL.createObjectURL(blob) : '';
      const link = owner.createElement('a');
      link.href = url;
      link.download = name;
      link.style.display = 'none';
      try {
        owner.body.append(link);
        link.click();
      } finally {
        link.remove();
        if (view) {
          const revoke = (): void => view.URL.revokeObjectURL(url);
          try {
            view.setTimeout(revoke, 0);
          } catch {
            revoke();
          }
        }
      }
    },
    open(signal) {
      return new Promise((resolve, reject) => {
        openFilePicker(owner, {
          ...(accept.length > 0 ? { accept: accept.join(',') } : {}),
          ...(signal ? { signal } : {}),
          onCancel: () => resolve(null),
          onError: reject,
          onFiles: (files) => {
            const file = files[0];
            if (!file || signal?.aborted) {
              resolve(null);
              return;
            }
            const onAbort = (): void => resolve(null);
            signal?.addEventListener('abort', onAbort, { once: true });
            file.text().then(
              (text) => {
                signal?.removeEventListener('abort', onAbort);
                resolve(signal?.aborted ? null : { name: file.name, text });
              },
              (error) => {
                signal?.removeEventListener('abort', onAbort);
                reject(error);
              },
            );
          },
        });
      });
    },
  };
}

export function readExtensions(filters: readonly IoFilter[]): readonly string[] {
  const out: string[] = [];
  for (const filter of filters) {
    for (const ext of filter.read?.extensions ?? []) {
      const normalized = ext.toLowerCase();
      if (normalized !== '' && !out.includes(normalized)) out.push(normalized);
    }
  }
  return out;
}

const endsWith = (name: string, ext: string): boolean => name.toLowerCase().endsWith(ext.toLowerCase());

export interface FileMountOptions {
  readonly nabi: Nabi;
  readonly store: FileStore;
  readonly registry: Registry;
  readonly ioFilters?: readonly IoFilter[];
  readonly parse?: (html: string) => readonly ParseNode[];
  readonly allowLocalUrls?: boolean;
  readonly name?: () => string;
  readonly discardMessage?: string;
  readonly locale?: LocaleInput;
  readonly onError?: (error: unknown) => void;
}

export interface SaveFormat {
  readonly id: string;
  readonly label: LocaleText | string;
  readonly extension: string;
  readonly lossy: boolean;
}

export interface FileMount {
  save(name?: string): void;
  saveAs(id: string, name?: string): void;
  formats(): readonly SaveFormat[];
  open(): Promise<boolean>;
  unmount(): void;
}

export function mountFile(options: FileMountOptions): FileMount {
  const { nabi, store, registry } = options;
  const fail = (error: unknown): void => {
    try {
      options.onError?.(error);
    } catch {}
  };
  const releases = new DisposerStack();
  const openLifetime = new AsyncMountScope();
  const saveLifetime = new AsyncMountScope();
  let openController: AbortController | null = null;

  const filters = ioFiltersOf({
    registry,
    ...(options.ioFilters ? { extra: options.ioFilters } : {}),
    ...(options.parse ? { parse: options.parse } : {}),
    ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
  });
  const savers = filters.filter((filter) => filter.save !== undefined);

  const formats = (): readonly SaveFormat[] =>
    savers.map((filter) => ({
      id: filter.id,
      label: filter.label,
      extension: filter.save?.extension ?? '',
      lossy: filter.save?.lossy === true,
    }));

  const docSource = (title: string): DocSource => ({
    json: () => nabi.getJson(),
    html: () =>
      writeHtmlFile({
        title,
        sheets: collectSheets(registry),
        body: nabi.getHtml(),
        ...(options.locale !== undefined ? { lang: localeValue(options.locale) } : {}),
      }),
    md: () =>
      `${renderMarkdown(hostOf(nabi).doc(), {
        env: hostOf(nabi).env,
        builders: registry.mdBuilders,
        appendices: registry.mdAppendices,
        html: {
          env: hostOf(nabi).env,
          builders: registry.builders,
          ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
        },
      })}\n`,
  });

  const nameFor = (extension: string, name?: string): string => {
    const base =
      name !== undefined && name.trim() !== '' ? name.trim() : `${today()} ${options.name?.() ?? 'document'}`;
    return endsWith(base, extension) ? base : `${base}${extension}`;
  };

  const saveAs = (id: string, name?: string): void => {
    if (saveLifetime.disposed) return;
    const filter = savers.find((item) => item.id === id);
    const spec = filter?.save;
    if (!spec) return;
    const chosen = nameFor(spec.extension, name);
    const saved = hostOf(nabi).doc();
    const canonical = spec.canonical;
    const generation = canonical ? saveLifetime.next() : 0;
    const alive = (): boolean => !saveLifetime.disposed && (!canonical || saveLifetime.active(generation));
    try {
      const text = spec.write(docSource(chosen.slice(0, chosen.length - spec.extension.length) || chosen));
      const answer = store.save({
        name: chosen,
        text,
        ...(spec.mime !== undefined ? { mime: spec.mime } : {}),
      });
      let pending = false;
      if ((typeof answer === 'object' && answer !== null) || typeof answer === 'function') {
        pending = typeof (answer as { readonly then?: unknown }).then === 'function';
      }
      if (pending) {
        void Promise.resolve(answer).then(
          () => {
            if (canonical && alive()) hostOf(nabi).markSaved(saved);
          },
          (error) => {
            if (alive()) fail(error);
          },
        );
      } else if (canonical && alive()) {
        hostOf(nabi).markSaved(saved);
      }
    } catch (error) {
      if (alive()) fail(error);
    }
  };

  const defaultId = (): string =>
    (savers.find((filter) => filter.save?.extension === NABI_FILE_EXTENSION) ?? savers[0])?.id ?? '';

  const save = (name?: string): void => saveAs(defaultId(), name);

  const install = async (name: string, text: string, alive: () => boolean): Promise<boolean> => {
    if (!alive()) return false;
    const readers = filters.filter(
      (filter) => filter.read?.extensions.some((extension) => endsWith(name, extension)) === true,
    );
    let body: unknown = readers.length === 0 ? textCandidate(text, '').build() : null;
    for (const filter of readers) {
      const answer = filter.read?.run(name, text);
      if (answer !== null && answer !== undefined) {
        body = answer;
        break;
      }
    }
    if (body === null) throw new TypeError(`No reader accepted ${name}`);
    if (!alive()) return false;
    if (nabi.isChanged()) {
      const go = await hostOf(nabi).ask.confirm(
        options.discardMessage ?? translate('openWhileChanged', localeValue(options.locale)),
      );
      if (!go || !alive()) return false;
    }
    if (!alive()) return false;
    if (!nabi.setJson(body)) throw new TypeError(`Reader returned an invalid document for ${name || 'unnamed file'}`);
    return true;
  };

  const open = async (): Promise<boolean> => {
    if (openLifetime.disposed) return false;
    openController?.abort();
    const controller = new AbortController();
    openController = controller;
    const generation = openLifetime.next();
    const alive = (): boolean => openLifetime.active(generation) && !controller.signal.aborted;
    try {
      const answer = await store.open(controller.signal);
      if (!alive() || answer === null || answer === undefined) return false;
      return await install(answer.name, answer.text, alive);
    } catch (error) {
      if (alive()) fail(error);
      return false;
    } finally {
      if (openController === controller) openController = null;
    }
  };

  releases.add(
    hostOf(nabi).registerCommand('saveFile', (_doc, _sel, args) => {
      save(typeof args['name'] === 'string' ? (args['name'] as string) : undefined);
      return null;
    }),
  );
  releases.add(
    hostOf(nabi).registerCommand('openFile', () => {
      void open();
      return null;
    }),
  );

  return {
    save,
    saveAs,
    formats,
    open,
    unmount() {
      openLifetime.dispose();
      saveLifetime.dispose();
      openController?.abort();
      openController = null;
      releases.dispose();
    },
  };
}
