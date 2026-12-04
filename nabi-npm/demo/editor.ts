import {
  browserFileStore,
  browserHistoryStorage,
  collectSheets,
  createNabiWith,
  diffWing,
  injectSheets,
  localHistoryWing,
  mountContextToolbar,
  mountFile,
  mountHints,
  mountPickedMark,
  mountLocalHistory,
  mountSticky,
  mountSurface,
  mountToolbar,
  mountUpload,
  mountUploadView,
  openHistoryPanel,
  mountViewTools,
  renderStoredHtml,
  watchSettle,
  wings,
  type FileMount,
  type HistoryMount,
  type Nabi,
  type Registry,
  type Surface,
  type Toolbar,
  type UploadMount,
  type UploadTask,
  type UploadView,
  type Wing,
  type LocaleInput,
} from '../src/index.js';
import { attachViewer } from '../src/viewer/index.js';
import { mountDiffWing, type DiffWingMount } from '../src/diff/index.js';

export interface EditorHosts {
  readonly root: HTMLElement;
  readonly chrome: HTMLElement;
  readonly toolbar: HTMLElement;
  readonly context: HTMLElement;
  readonly tools?: HTMLElement;
  readonly content: HTMLElement;
}

export interface StandOptions {
  readonly doc?: unknown;
  readonly locale?: LocaleInput;
  readonly wings?: readonly Wing[];
  readonly bare?: boolean;
  readonly keyboardInset?: boolean;
}

export interface StoodEditor {
  readonly nabi: Nabi;
  readonly registry: Registry;
  readonly surface: Surface;
  readonly toolbar: Toolbar;
  readonly upload: UploadMount;
  readonly file: FileMount | null;
  readonly history: HistoryMount | null;
  readonly diff: DiffWingMount | null;
  unmount(): void;
}

export const demoWings: readonly Wing[] = wings()
  .all()
  .use('img', { allowLocalUrls: true })
  .use('upload', { allowLocalUrls: true })
  .build();

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function demoUpload(task: UploadTask): Promise<{ uri: string } | null> {
  const file = task.file as unknown as File;
  for (let percent = 5; percent <= 100; percent += 5) {
    await sleep(45);
    if (task.signal.aborted) return null;
    task.onProgress(percent);
  }
  if (!file.type.startsWith('image/')) {
    return { uri: 'https://nabi.saro.me/file-link-test.txt' };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { uri: `data:${file.type};base64,${btoa(binary)}` };
}

export function standEditor(hosts: EditorHosts, options: StandOptions = {}): StoodEditor {
  const owner = hosts.root.ownerDocument;
  const locale = options.locale ?? owner.documentElement.lang;

  const { nabi, registry } = createNabiWith(options.wings ?? demoWings, {
    ask: {
      confirm: (text) => owner.defaultView?.confirm(text) ?? false,
    },
    ...(options.doc !== undefined ? { doc: options.doc } : {}),
    ...(locale ? { locale } : {}),
    allowLocalUrls: true,
  });

  const dropSheets = injectSheets(owner, collectSheets(registry));

  let uploadView: UploadView | null = null;
  const upload = mountUpload({
    nabi,
    uploader: demoUpload,
    root: hosts.content,
    extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'pdf', 'txt', 'zip'],
    maxFileSize: 10 * 1024 * 1024,
    maxTotalSize: 20 * 1024 * 1024,
    ...(locale ? { locale } : {}),
    onStart: (tasks) => uploadView?.start(tasks),
    onProgress: (id, percent) => uploadView?.progress(id, percent),
    onSettle: () => uploadView?.settle(),
    onDone: () => uploadView?.done(),
  });
  uploadView = mountUploadView({ nabi, surface: hosts.content, upload, ...(locale ? { locale } : {}) });
  const file = options.bare
    ? null
    : mountFile({
        nabi,
        registry,
        store: browserFileStore(owner),
        name: () => 'NABI NOTE',
        allowLocalUrls: true,
        ...(locale ? { locale } : {}),
      });
  const history = options.bare ? null : mountLocalHistory({ nabi, storage: browserHistoryStorage(owner.defaultView) });
  const diff = options.bare
    ? null
    : mountDiffWing({ nabi, registry, surface: hosts.content, allowLocalUrls: true, ...(locale ? { locale } : {}) });

  const surface = mountSurface({
    nabi,
    registry,
    root: hosts.content,
    ...(locale ? { locale } : {}),
    allowLocalUrls: true,
    fileSink: (files) => upload.take(files),
  });

  const settle = watchSettle(owner, { surface: hosts.content });
  const common = { nabi, registry, surface: hosts.content, settle, ...(locale ? { locale } : {}) };

  const toolbar = mountToolbar({
    ...common,
    root: hosts.toolbar,
    onFiles: (files) => upload.take(files),
    ...(file ? { file } : {}),
    onHost: (w) => {
      if (w === diffWing.w) {
        diff?.open();
        return;
      }
      if (w !== localHistoryWing.w || !history) return;
      openHistoryPanel({
        history,
        surface: hosts.content,
        ...(locale ? { locale } : {}),
        render: (record) =>
          renderStoredHtml(JSON.parse(record.body) as unknown, registry, { allowLocalUrls: true }) ?? '',
        sessionId: history.sessionId,
      });
    },
  });
  const context = mountContextToolbar({ ...common, root: hosts.context });
  const hints = mountHints({ toolbar, context, root: hosts.chrome, surface: hosts.content });
  const picked = mountPickedMark({ nabi, surface: hosts.content });
  const view = !hosts.tools
    ? null
    : mountViewTools({
        nabi,
        surface: hosts.content,
        root: hosts.root,
        container: hosts.tools,
        ...(locale ? { locale } : {}),
        onBody: (body) => {
          const viewer = attachViewer(body, ...(locale ? [{ locale }] : []));
          return () => viewer.unmount();
        },
      });
  const sticky =
    options.keyboardInset === false
      ? null
      : mountSticky({ nabi, root: hosts.root, surface: hosts.content, chrome: hosts.chrome, settle });

  return {
    nabi,
    registry,
    surface,
    toolbar,
    upload,
    file,
    history,
    diff,
    unmount() {
      sticky?.unmount();
      view?.unmount();
      picked.unmount();
      hints.unmount();
      context.unmount();
      toolbar.unmount();
      settle.unmount();
      surface.unmount();
      diff?.unmount();
      history?.unmount();
      file?.unmount();
      upload.unmount();
      uploadView?.unmount();
      dropSheets();
    },
  };
}
