import type { LocaleInput } from '../../locale/index.js';
import { hostOf, type Nabi } from '../../editor/index.js';
import { sameSelection } from '../../caret/index.js';
import { AsyncMountScope, DisposerStack, HostElementLease } from '../../lifecycle.js';
import { makeTranslator, type Translator } from '../../locale/index.js';
import {
  acceptFiles,
  isImageFile,
  type UploadFile,
  type UploadItem,
  type UploadLimits,
  type UploadReject,
} from '../../wings/upload/upload.js';

export interface UploadTask {
  readonly id: string;
  readonly file: UploadFile;
  readonly name: string;
  readonly extension: string;
  readonly size: number;
  readonly type: string;
  onProgress(percent: number): void;
  readonly signal: AbortSignal;
}

export type Uploader = (task: UploadTask) => Promise<{ readonly uri: string } | null> | { readonly uri: string } | null;

export interface StartedTask {
  readonly id: string;
  readonly file: UploadFile;
  readonly name: string;
  readonly size: number;
  readonly image: boolean;
}

export interface UploadOptions extends UploadLimits {
  readonly nabi: Nabi;
  readonly uploader: Uploader;
  readonly root?: HTMLElement;
  readonly onStart?: (tasks: readonly StartedTask[]) => void;
  readonly onProgress?: (id: string, percent: number) => void;
  readonly onSettle?: () => void | Promise<void>;
  readonly onDone?: (result: { readonly committed: number; readonly cancelled: boolean }) => void;
  readonly onReject?: (problem: UploadReject) => void;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
}

export interface UploadMount {
  take(files: readonly UploadFile[]): void;
  isRunning(): boolean;
  cancel(): void;
  unmount(): void;
}

const UPLOAD_TOAST_MS = 5000;

export function mountUpload(options: UploadOptions): UploadMount {
  const { nabi, uploader } = options;
  const t = options.translator ?? makeTranslator(options.locale);
  const lifetime = new AsyncMountScope();
  let running = false;
  let counter = 0;
  let active: {
    readonly generation: number;
    readonly controller: AbortController;
    readonly release: () => void;
    readonly stopTargetWatch: () => void;
  } | null = null;

  const lock = (): (() => void) => {
    const releases = new DisposerStack();
    try {
      releases.add(hostOf(nabi).lock('upload'));
      const root = options.root;
      if (root) {
        const lease = new HostElementLease(root);
        releases.add(() => lease.dispose());
        lease.attribute('contenteditable', 'false');
        lease.className('nabi-uploading', true);
      }
      return () => releases.dispose();
    } catch (error) {
      releases.dispose();
      throw error;
    }
  };

  const call = (fn: (() => void) | undefined): void => {
    try {
      fn?.();
    } catch {}
  };

  const refuse = (problem: UploadReject): void => {
    if (options.onReject) {
      options.onReject(problem);
      return;
    }
    const said = t.t(`upload.${problem.code}`, { name: problem.file?.name ?? '', max: problem.max ?? '' });
    hostOf(nabi).toast('warn', said, UPLOAD_TOAST_MS);
  };

  const take = (files: readonly UploadFile[]): void => {
    if (files.length === 0 || lifetime.disposed) return;
    if (running) {
      hostOf(nabi).toast('warn', t.t('upload.busy'), UPLOAD_TOAST_MS);
      return;
    }
    const generation = lifetime.next();
    const accepted = acceptFiles(files, options, (problem) => {
      if (!lifetime.active(generation) || running || active !== null) return;
      refuse(problem);
    });
    if (accepted.length === 0 || !lifetime.active(generation) || running || active !== null) return;

    const controller = new AbortController();
    const target = nabi.getSelection();
    const original = hostOf(nabi).doc();
    const release = lock();
    let changed = false;
    const stopTargetWatch = nabi.onChange((change) => {
      if (change.doc || change.loaded) changed = true;
    });
    const batch = { generation, controller, release, stopTargetWatch };
    active = batch;
    running = true;
    const signal = controller.signal;

    const started: StartedTask[] = accepted.map((file) => {
      counter += 1;
      return {
        id: `u${counter}`,
        file,
        name: file.name,
        size: file.size,
        image: isImageFile(file),
      };
    });
    try {
      options.onStart?.(started);
    } catch {
      if (lifetime.active(generation) && active === batch) {
        lifetime.invalidate();
        active = null;
        running = false;
        controller.abort();
        batch.stopTargetWatch();
        batch.release();
        call(() => options.onDone?.({ committed: 0, cancelled: true }));
      }
      return;
    }
    if (!lifetime.active(generation) || active !== batch) return;

    const failed: string[] = [];

    const work = accepted.map(async (file, at): Promise<UploadItem | null> => {
      if (!lifetime.active(generation) || active !== batch) return null;
      const id = (started[at] as StartedTask).id;
      const dot = file.name.lastIndexOf('.');
      const task: UploadTask = {
        id,
        file,
        name: file.name,
        extension: dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '',
        size: file.size,
        type: file.type,
        onProgress: (percent) => {
          if (!lifetime.active(generation) || active !== batch) return;
          call(() => options.onProgress?.(id, Math.max(0, Math.min(100, percent))));
        },
        signal,
      };
      try {
        if (!lifetime.active(generation) || active !== batch) return null;
        const answer = await uploader(task);
        if (!lifetime.active(generation) || active !== batch) return null;
        if (!answer || typeof answer.uri !== 'string' || answer.uri === '') {
          failed.push(file.name);
          return null;
        }
        return { kind: isImageFile(file) ? 'image' : 'file', uri: answer.uri, name: file.name };
      } catch {
        if (!lifetime.active(generation) || active !== batch) return null;
        failed.push(file.name);
        return null;
      }
    });

    void Promise.all(work).then(async (answers) => {
      if (!lifetime.active(generation) || active !== batch) return;
      const items = answers.filter((item): item is UploadItem => item !== null);
      batch.release();
      try {
        await options.onSettle?.();
      } catch {}
      if (!lifetime.active(generation) || active !== batch) return;
      const targetChanged = (): boolean => changed || hostOf(nabi).doc() !== original;
      if (
        targetChanged() ||
        (!sameSelection(nabi.getSelection(), target) && !nabi.select(target)) ||
        targetChanged() ||
        !sameSelection(nabi.getSelection(), target)
      ) {
        hostOf(nabi).toast('warn', t.t('upload.changed'), UPLOAD_TOAST_MS);
        abort(true);
        return;
      }
      if (!lifetime.active(generation) || active !== batch) return;
      let committed = false;
      if (items.length > 0) {
        nabi.group(() => {
          committed = nabi.applyCommand('commitUpload', { items, label: t.t('upload.attachment') });
        });
      }
      if (failed.length > 0) {
        const said =
          failed.length === 1
            ? t.t('upload.failed', { name: failed[0] as string })
            : t.t('upload.failed_many', { n: failed.length });
        hostOf(nabi).toast('error', said, UPLOAD_TOAST_MS);
      }
      active = null;
      running = false;
      batch.stopTargetWatch();
      call(() => options.onDone?.({ committed: committed ? items.length : 0, cancelled: false }));
    });
  };

  const abort = (notify: boolean): void => {
    const batch = active;
    if (!batch) return;
    lifetime.invalidate();
    active = null;
    running = false;
    batch.controller.abort();
    batch.stopTargetWatch();
    batch.release();
    if (notify) call(() => options.onDone?.({ committed: 0, cancelled: true }));
  };

  return {
    take,
    isRunning: () => running,
    cancel() {
      if (!running) return;
      abort(true);
    },
    unmount() {
      abort(false);
      lifetime.dispose();
    },
  };
}
