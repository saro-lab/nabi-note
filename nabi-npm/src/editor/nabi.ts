import type { LocaleInput } from '../locale/index.js';
import { $fromJson, $guarded, $toJson, cocoon, type ElementNode, type NabiDoc } from '../schema/index.js';
import { $callbackTree } from '../schema/json.js';
import type { EditEnv } from '../doc/index.js';
import {
  caretAt,
  docStart,
  isCollapsed,
  makeArmed,
  marksAt,
  normalizeSelection,
  ordered,
  sameSelection,
  type Selection,
} from '../caret/index.js';
import {
  renderEditorHtml,
  renderHtml,
  type HtmlAppendices,
  type HtmlBuilders,
  type HtmlOptions,
  type ImportOptions,
  type ParseNode,
} from '../html/index.js';
import { $importDoc } from '../html/import.js';
import { renderPreviewHtml } from '../html/render.js';
import { attrsArg, coreCommands, markArg, type Command, type CommandArgs, type CommandOutcome } from './commands.js';
import { diffParagraphs, type NabiChange } from './signal.js';
import { toastAsk, type Ask, type Choose } from './ask.js';
import { TOAST_MAX, TOAST_MS, type Toast } from './toast.js';
import { localeValue, translate } from '../locale/index.js';
import { bindHost, type NabiHost, type HistoryExtension } from './host.js';
import {
  callbackEnv,
  callbackSelection,
  frozenSelection,
  makeSessionId,
  snapshotArgs,
  snapshotCommandResult,
  snapshotSelection,
  type Snapshot,
  type CommandResultSnapshot,
} from './nabi-internals.js';

export type CommandHand = 'keyboard' | 'pointer';

export interface NabiOptions {
  readonly doc?: unknown;
  readonly allowLocalUrls?: boolean;
  readonly ask?: Partial<Ask>;
  readonly toast?: Toast;
  readonly toastMs?: number;
  readonly toastMax?: number;
  readonly onError?: (error: unknown) => void;
  readonly undoLimit?: number;
  readonly typingMergeMs?: number;
  readonly locale?: LocaleInput;
}

export interface NabiCoreOptions extends NabiOptions {
  readonly env: EditEnv;
  readonly commands?: Readonly<Record<string, Command>>;
  readonly builders?: HtmlBuilders;
  readonly appendices?: HtmlAppendices;
  readonly parseHtml?: (html: string) => readonly ParseNode[];
  readonly claim?: ImportOptions['claim'];
}

export interface Nabi {
  readonly sessionId: string;
  getJson(): unknown[];
  setJson(value: unknown): boolean;
  getHtml(): string;
  getEditorHtml(): string;
  setHtml(html: string): boolean;
  applyCommand(name: string, args?: CommandArgs, by?: CommandHand): boolean;
  select(sel: Selection): boolean;
  getSelection(): Selection;
  undo(): boolean;
  redo(): boolean;
  group(fn: () => void): void;
  onChange(fn: (change: NabiChange) => void): () => void;
  isChanged(): boolean;
}

export function createNabi(options: NabiCoreOptions): Nabi {
  const env = options.env;
  const customEnv = callbackEnv(env);
  const undoLimit = options.undoLimit ?? 200;
  const typingMergeMs = options.typingMergeMs ?? 1_000;
  if (!Number.isInteger(undoLimit) || undoLimit < 1) throw new RangeError('undoLimit must be a positive integer');
  if (!Number.isFinite(typingMergeMs) || typingMergeMs < 0)
    throw new RangeError('typingMergeMs must be a non-negative number');
  const htmlOptions: HtmlOptions = {
    env,
    ...(options.builders ? { builders: options.builders } : {}),
    ...(options.appendices ? { appendices: options.appendices } : {}),
    ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
  };

  const core = coreCommands();
  const trustedCommands = new Set<Command>(Object.values(core));
  const commands = new Map<string, Command>(Object.entries(core));
  for (const [name, command] of Object.entries(options.commands ?? {})) commands.set(name, command);
  const commandLayers = new Map<
    string,
    {
      readonly baseline: Command | undefined;
      readonly entries: { readonly command: Command }[];
    }
  >();

  const initial = options.doc !== undefined ? $guarded('doc option', null, () => $fromJson(options.doc, env)) : null;
  let doc: NabiDoc = initial ?? cocoon([], env);
  let cleanDoc: NabiDoc = doc;
  const startAt = (d: NabiDoc): Selection => frozenSelection(caretAt(docStart(d, env) ?? { path: [0], offset: 0 }));
  let selection: Selection = startAt(doc);
  const past: Snapshot[] = [];
  let future: Snapshot[] = [];
  let typingAt: Selection | null = null;
  let typingTime = 0;
  let groupDepth = 0;
  let groupPushed = false;
  let groupSelection: Selection | null = null;
  let historyExtension: HistoryExtension | null = null;
  const snapshot = (at: Selection = selection): Snapshot => ({
    doc,
    selection: at,
    ...(historyExtension ? { extension: { owner: historyExtension, value: historyExtension.capture() } } : {}),
  });
  const listeners = new Set<(change: NabiChange) => void>();
  const pushSnapshot = (stack: Snapshot[], snapshot: Snapshot): void => {
    stack.push(snapshot);
    if (stack.length > undoLimit) stack.splice(0, stack.length - undoLimit);
  };
  const locks: { readonly reason: string }[] = [];
  let inDoor = false;
  let armedDirty = false;
  const localeSinks: { readonly value: LocaleInput }[] = [];
  const toastSinks: { readonly value: Toast }[] = [];
  const chooseSinks: { readonly value: Choose }[] = [];
  const contextSinks: { readonly value: (w: string) => void }[] = [];
  const bindSink = <T>(sinks: { readonly value: T }[], value: T): (() => void) => {
    const entry = { value };
    sinks.push(entry);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const at = sinks.indexOf(entry);
      if (at !== -1) sinks.splice(at, 1);
    };
  };
  const localeNow = (): string => localeValue(localeSinks.at(-1)?.value ?? options.locale);
  const report = (error: unknown): void => {
    if (options.onError) {
      try {
        options.onError(error);
      } catch {}
      return;
    }
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[nabi-note] editor callback failed', error);
    }
  };
  const isolateAsync = <T>(value: T | Promise<T>, fallback: T): T | Promise<T> => {
    if ((typeof value !== 'object' || value === null) && typeof value !== 'function') return value;
    try {
      if (typeof (value as { readonly then?: unknown }).then !== 'function') return value;
      return Promise.resolve(value).catch((error) => {
        report(error);
        return fallback;
      });
    } catch (error) {
      report(error);
      return fallback;
    }
  };
  const toast: Toast = (level, message, ms) => {
    try {
      (options.toast ?? toastSinks.at(-1)?.value)?.(level, message, ms);
    } catch (error) {
      report(error);
    }
  };
  const fallbackAsk = toastAsk(toast);

  const emit = (change: NabiChange): void => {
    const snapshot = Object.freeze({
      ...change,
      paragraphs: Object.freeze([...change.paragraphs]),
      removed: Object.freeze([...change.removed]),
    });
    for (const fn of listeners) {
      try {
        fn(snapshot);
      } catch (error) {
        report(error);
      }
    }
  };
  const emitArmedOnly = (): void => {
    emit({ doc: false, selection: false, armed: true, paragraphs: [], removed: [] });
  };

  const armed = makeArmed(() => {
    armedDirty = true;
    if (!inDoor) {
      armedDirty = false;
      emitArmedOnly();
    }
  });

  const takeArmedFlag = (): boolean => {
    const flag = armedDirty;
    armedDirty = false;
    return flag;
  };

  const refuseArm = (): false => {
    toast('info', translate('noTarget', localeNow()));
    return false;
  };

  const invalidCommand = (name: string, detail: string): false => {
    report(new TypeError(`command ${name}: ${detail}`));
    return false;
  };

  const armedMarks = (base: readonly ElementNode[]): readonly ElementNode[] => {
    const pending = armed.peek();
    const stripped = base.filter((mark) => !pending.minus.includes(mark.w));
    return [...stripped.filter((mark) => !pending.plus.some((armedMark) => armedMark.w === mark.w)), ...pending.plus];
  };

  const door = (
    name: string,
    command: Command,
    rawArgs: CommandArgs,
    by: CommandHand = 'keyboard',
    extensionState?: { readonly value: unknown },
  ): boolean => {
    if (locks.length > 0) return false;
    let args: CommandArgs;
    try {
      const copied = snapshotArgs(rawArgs);
      if (!copied) return invalidCommand(name, 'invalid arguments');
      args = copied;
    } catch (error) {
      report(error);
      return false;
    }

    if (isCollapsed(selection)) {
      if (name === 'toggleMark') {
        const mark = markArg(args);
        if (mark) {
          if (by === 'pointer') return refuseArm();
          armed.arm(mark);
          return true;
        }
      }
      if (name === 'setMark') {
        const w = args['w'];
        const a = attrsArg(args);
        if (typeof w === 'string' && a !== undefined) {
          if (by === 'pointer') return refuseArm();
          if (a === null) armed.escape(w);
          else armed.arm({ w, a, ch: [] });
          return true;
        }
      }
    }

    inDoor = true;
    let pendingArmed = false;
    try {
      let commandArgs = args;
      let consumeArmed = false;
      if (name === 'insertText' && commandArgs['marks'] === undefined) {
        const text = commandArgs['text'];
        if (typeof text !== 'string' || text === '') return false;
        const [start] = ordered(selection);
        consumeArmed = !armed.isEmpty();
        commandArgs = Object.freeze({ ...commandArgs, marks: Object.freeze(armedMarks(marksAt(doc, start, env))) });
      }

      const trusted = trustedCommands.has(command);
      const given = trusted ? null : $callbackTree(doc);
      let rawResult: CommandOutcome | null;
      try {
        rawResult = command(
          trusted ? doc : ((given as NonNullable<typeof given>).nodes as NabiDoc),
          trusted ? selection : callbackSelection(selection),
          commandArgs,
          trusted ? env : customEnv,
        );
      } catch (error) {
        report(error);
        return false;
      }
      if (rawResult === null) {
        pendingArmed = takeArmedFlag();
        return false;
      }
      let result: CommandResultSnapshot | null;
      try {
        result = trusted
          ? rawResult
          : snapshotCommandResult(rawResult, doc, (given as NonNullable<typeof given>).originals);
      } catch (error) {
        report(error);
        return false;
      }
      if (result === null) {
        pendingArmed = takeArmedFlag();
        return invalidCommand(name, 'invalid result');
      }

      if (result.arm && isCollapsed(selection)) {
        if (result.doc !== doc || !sameSelection(result.selection, selection))
          return invalidCommand(name, 'armed result changed editor state');
        if (by === 'pointer') return refuseArm();
        armed.arm(result.arm);
        pendingArmed = takeArmedFlag();
        return true;
      }

      let cocooned: NabiDoc;
      try {
        cocooned = cocoon(result.doc, env);
      } catch (error) {
        report(error);
        return false;
      }
      const normalized = normalizeSelection(cocooned, result.selection, env);
      if (!normalized) return invalidCommand(name, 'selection does not exist in result document');
      const nextSel = frozenSelection(normalized);

      const treeChanged = cocooned !== doc;
      const selChanged = !sameSelection(nextSel, selection);
      if (!treeChanged && !selChanged && !extensionState) {
        pendingArmed = takeArmedFlag();
        return false;
      }

      const nextExtension =
        extensionState ??
        (treeChanged && historyExtension ? { value: historyExtension.change(doc, cocooned) } : undefined);

      if (treeChanged || extensionState) {
        const now = Date.now();
        const coalesce =
          name === 'insertText' &&
          typingMergeMs > 0 &&
          typingAt !== null &&
          now - typingTime <= typingMergeMs &&
          sameSelection(typingAt, selection);
        const grouped = groupDepth > 0;
        if (!coalesce && !(grouped && groupPushed)) {
          pushSnapshot(past, snapshot(grouped && groupSelection ? groupSelection : selection));
          future = [];
          if (grouped) groupPushed = true;
        }
        typingTime = name === 'insertText' ? now : 0;
      }
      typingAt = name === 'insertText' && treeChanged ? nextSel : null;
      if (consumeArmed && treeChanged) armed.clear();
      if (name !== 'insertText' && (treeChanged || selChanged)) armed.clear();

      const before = doc;
      doc = cocooned;
      selection = nextSel;
      if (nextExtension) historyExtension?.restore(nextExtension.value);
      const diff = treeChanged ? diffParagraphs(before, doc) : { paragraphs: [], removed: [] };
      emit({
        doc: treeChanged,
        selection: selChanged,
        armed: takeArmedFlag(),
        paragraphs: diff.paragraphs,
        removed: diff.removed,
      });
      return true;
    } finally {
      inDoor = false;
      if (pendingArmed) emitArmedOnly();
    }
  };

  const blank = (value: unknown): boolean =>
    value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

  const load = (next: NabiDoc): void => {
    inDoor = true;
    try {
      const nextExtension = historyExtension?.change(doc, next);
      pushSnapshot(past, snapshot());
      future = [];
      const before = doc;
      doc = next;
      cleanDoc = next;
      selection = startAt(next);
      historyExtension?.restore(nextExtension);
      typingAt = null;
      typingTime = 0;
      armed.clear();
      const diff = diffParagraphs(before, doc);
      emit({
        doc: true,
        selection: true,
        armed: takeArmedFlag(),
        loaded: true,
        paragraphs: diff.paragraphs,
        removed: diff.removed,
      });
    } finally {
      inDoor = false;
    }
  };

  const travel = (from: Snapshot[], to: Snapshot[]): boolean => {
    if (locks.length > 0) return false;
    const snap = from.pop();
    if (!snap) return false;
    inDoor = true;
    try {
      pushSnapshot(to, snapshot());
      const before = doc;
      const beforeSel = selection;
      doc = snap.doc;
      const normalized = normalizeSelection(doc, snap.selection, env);
      selection = normalized ? frozenSelection(normalized) : startAt(doc);
      if (historyExtension) {
        historyExtension.restore(
          snap.extension?.owner === historyExtension ? snap.extension.value : historyExtension.change(before, doc),
        );
      }
      typingAt = null;
      typingTime = 0;
      armed.clear();
      const diff = diffParagraphs(before, doc);
      emit({
        doc: before !== doc,
        selection: !sameSelection(beforeSel, selection),
        armed: takeArmedFlag(),
        paragraphs: diff.paragraphs,
        removed: diff.removed,
      });
    } finally {
      inDoor = false;
    }
    return true;
  };

  const nabi: Nabi = {
    sessionId: makeSessionId(),

    getJson() {
      return $toJson(doc);
    },
    setJson(value) {
      if (locks.length > 0) return false;
      if (blank(value)) {
        load(cocoon([], env));
        return true;
      }
      const parsed = $guarded('setJson', null, () => $fromJson(value, env));
      if (!parsed) return false;
      load(parsed);
      return true;
    },
    getHtml() {
      return renderHtml(doc, htmlOptions);
    },
    getEditorHtml() {
      return renderEditorHtml(doc, htmlOptions);
    },
    setHtml(html) {
      if (locks.length > 0) return false;
      if (blank(html)) {
        load(cocoon([], env));
        return true;
      }
      const parse = options.parseHtml;
      if (!parse) return false;
      const next = $guarded('setHtml', null, () => {
        const nodes = parse(html);
        return $importDoc(nodes, {
          env,
          ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
          ...(options.claim ? { claim: options.claim } : {}),
        });
      });
      if (!next) return false;
      load(next);
      return true;
    },

    applyCommand(name, args = {}, by = 'keyboard') {
      const command = commands.get(name);
      if (!command) return false;
      return door(name, command, args, by);
    },

    select(sel) {
      let copied: Selection | null;
      try {
        copied = snapshotSelection(sel);
      } catch {
        return false;
      }
      const normalized = copied ? normalizeSelection(doc, copied, env) : null;
      if (!normalized) return false;
      const next = frozenSelection(normalized);
      if (sameSelection(next, selection)) return false;
      typingAt = null;
      typingTime = 0;
      inDoor = true;
      let armedFlag = false;
      try {
        armed.clear();
        armedFlag = takeArmedFlag();
        selection = next;
      } finally {
        inDoor = false;
      }
      emit({ doc: false, selection: true, armed: armedFlag, paragraphs: [], removed: [] });
      return true;
    },

    getSelection() {
      return frozenSelection(selection);
    },

    undo() {
      return travel(past, future);
    },
    redo() {
      return travel(future, past);
    },

    group(fn) {
      if (groupDepth === 0) {
        groupPushed = false;
        groupSelection = selection;
      }
      groupDepth += 1;
      try {
        fn();
      } finally {
        groupDepth -= 1;
        if (groupDepth === 0) groupSelection = null;
      }
    },

    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    isChanged() {
      return doc !== cleanDoc;
    },
  };

  const host: NabiHost = {
    doc: () => doc,
    previewHtml: () => renderPreviewHtml(doc, htmlOptions),
    env,
    armed,
    ask: {
      message: (text) => {
        try {
          return options.ask?.message ? options.ask.message(text) : fallbackAsk.message(text);
        } catch (error) {
          report(error);
        }
      },
      confirm: (text) => {
        try {
          const answer = options.ask?.confirm ? options.ask.confirm(text) : fallbackAsk.confirm(text);
          return isolateAsync(answer, false);
        } catch (error) {
          report(error);
          return false;
        }
      },
      choose: (question, choices) => {
        try {
          const answer = options.ask?.choose
            ? options.ask.choose(question, choices)
            : (chooseSinks.at(-1)?.value(question, choices) ?? 0);
          return isolateAsync(answer, -1);
        } catch (error) {
          report(error);
          return 0;
        }
      },
    },
    toast,
    reportError: report,
    bindToast(sink) {
      return bindSink(toastSinks, sink);
    },
    bindChoose(sink) {
      return bindSink(chooseSinks, sink);
    },
    requestContext(w) {
      contextSinks.at(-1)?.value(w);
    },
    bindContextRequest(sink) {
      return bindSink(contextSinks, sink);
    },
    toastMs: options.toastMs ?? TOAST_MS,
    toastMax: options.toastMax ?? TOAST_MAX,
    bindLocale(locale) {
      return bindSink(localeSinks, locale);
    },
    locale: localeNow,
    applyRaw(run, name = 'raw') {
      return door(name, run, {});
    },
    applyHistory(run, state) {
      if (!historyExtension) return false;
      return door('history', run, {}, 'keyboard', { value: state });
    },
    bindHistory(extension) {
      if (historyExtension) throw new Error('Editor history already has an owner');
      historyExtension = extension;
      return () => {
        if (historyExtension === extension) historyExtension = null;
      };
    },
    markSaved(saved) {
      cleanDoc = saved;
    },
    registerCommand(name, command) {
      let layer = commandLayers.get(name);
      if (!layer) {
        layer = { baseline: commands.get(name), entries: [] };
        commandLayers.set(name, layer);
      }
      const entry = { command };
      layer.entries.push(entry);
      commands.set(name, command);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        const at = layer?.entries.indexOf(entry) ?? -1;
        if (!layer || at === -1) return;
        const top = at === layer.entries.length - 1;
        layer.entries.splice(at, 1);
        if (top && commands.get(name) === command) {
          const previous = layer.entries.at(-1)?.command ?? layer.baseline;
          if (previous) commands.set(name, previous);
          else commands.delete(name);
        }
        if (layer.entries.length === 0) commandLayers.delete(name);
      };
    },
    lock(reason) {
      const token = { reason };
      locks.push(token);
      return () => {
        const at = locks.indexOf(token);
        if (at !== -1) locks.splice(at, 1);
      };
    },
    lockedBy() {
      return locks[0]?.reason ?? null;
    },
  };

  bindHost(nabi, host);
  return nabi;
}
