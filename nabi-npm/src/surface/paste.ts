import { $fromJson, cocoon, isElement, type NabiNode } from '../schema/index.js';
import { $isKnownType } from '../schema/env.js';
import { $guarded, $ownDataArray, $ownDataObject, $snapshotNodes } from '../schema/json.js';
import { caretAt, isCollapsed, marksAt, ordered, selectionExists, type Selection } from '../caret/index.js';
import { deleteRange, isolationPath, nodeAt } from '../doc/index.js';
import { fragmentOf, safeUrl } from '../html/index.js';
import {
  $isBuiltinHtmlFilter,
  TEXT_ICON,
  TEXT_LABEL,
  collectCandidates,
  textCandidate,
  type IoFilter,
  type PasteCandidate,
  type PasteData,
} from '../io/index.js';
import { localeOf, translate, type LocaleText } from '../locale/index.js';
import { coreCommands, hostOf, type ChooseOption, type Nabi } from '../editor/index.js';
import { insertFragmentOp } from './fragment.js';
import { resolvePastedUrl, type PasteUrlHandler } from './paste-url.js';

export interface PasteFlowOptions {
  readonly nabi: Nabi;
  readonly filters: readonly IoFilter[];
  readonly locale: () => string;
  readonly fileSink?: (files: readonly File[]) => void;
  readonly onPasteUrl?: PasteUrlHandler;
  readonly origin?: string;
  readonly signal?: AbortSignal;
}

export function pickLabel(label: LocaleText | string, locale: string): string {
  if (typeof label === 'string') return translate(label, locale);
  const code = localeOf(locale);
  return label[code] ?? label['en'] ?? '';
}

function textOf(node: NabiNode): string {
  if (typeof node === 'string') return node;
  return isElement(node) ? node.ch.map(textOf).join('') : '';
}

export function makePasteFlow(
  options: PasteFlowOptions,
): (data: PasteData, files: readonly File[], target?: Selection) => boolean {
  const { nabi } = options;
  const env = hostOf(nabi).env;

  const put = (candidate: PasteCandidate, target?: Selection, endAtFragment = false): boolean => {
    const built = $guarded(`paste candidate ${candidate.id}`, null, () => $snapshotNodes(candidate.build()));
    if (!built) return false;
    const chosen = target ?? nabi.getSelection();
    if (!selectionExists(hostOf(nabi).doc(), chosen, env)) return false;
    const anchorScope = isolationPath(hostOf(nabi).doc(), chosen.anchor.path, env);
    const focusScope = isolationPath(hostOf(nabi).doc(), chosen.focus.path, env);
    if (JSON.stringify(anchorScope) !== JSON.stringify(focusScope)) return false;
    if (candidate.inline === true) {
      const text = built.map(textOf).join('');
      if (text === '') return false;
      const insertText = coreCommands()['insertText'];
      return (
        insertText !== undefined &&
        hostOf(nabi).applyRaw((doc, _selection, _args, editEnv) => {
          const [start] = ordered(chosen);
          return insertText(doc, chosen, { text, marks: marksAt(doc, start, editEnv) }, editEnv);
        }, 'insertFragment')
      );
    }
    const fragment = $guarded(`paste candidate ${candidate.id} normalize`, null, () => fragmentOf(cocoon(built, env)));
    if (!fragment || fragment.length === 0) return false;
    const insert = insertFragmentOp(fragment, endAtFragment);
    return hostOf(nabi).applyRaw((doc, _selection, args, editEnv) => {
      const selection = chosen;
      if (isCollapsed(selection)) return insert(doc, selection, args, editEnv);
      const [start, end] = ordered(selection);
      const deleted = deleteRange(doc, { anchor: start, focus: end }, editEnv);
      return insert(deleted.doc, caretAt(deleted.caret), args, editEnv);
    }, 'insertFragment');
  };

  const customCandidate = (text: string): PasteCandidate | null => {
    if (text === '') return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return null;
    }
    const envelope = $ownDataObject(parsed);
    if (!envelope || Object.keys(envelope).some((key) => key !== 'version' && key !== 'body')) return null;
    if (envelope['version']?.value !== 1) return null;
    const body = $ownDataArray(envelope['body']?.value);
    if (!body) return null;
    const normalized = $guarded('clipboard custom body', null, () => $fromJson(body, env));
    if (!normalized) return null;
    const fragment = fragmentOf(normalized);
    return { id: 'nabi', label: 'nabi', build: () => fragment };
  };

  return (data, files, target) => {
    const chosen = target ?? nabi.getSelection();
    const [start, end] = ordered(chosen);
    const inCode =
      nodeAt(hostOf(nabi).doc(), start.path)?.w === 'code' &&
      start.path.length === end.path.length &&
      start.path.every((value, index) => value === end.path[index]);
    if (inCode && data.plain !== '') return put(textCandidate(data.plain, TEXT_LABEL, TEXT_ICON), chosen);

    const internal = customCandidate(data.custom);
    if (internal && put(internal, target)) return true;

    const url = data.plain.trim();
    if (/^https?:\/\/\S+$/i.test(url) && $isKnownType(env, 'a')) {
      const href = safeUrl(url);
      const chosen = target ?? nabi.getSelection();
      const [start] = ordered(chosen);
      if (href !== null && nodeAt(hostOf(nabi).doc(), start.path)?.w !== 'code') {
        let inserted = false;
        nabi.group(() => {
          inserted = put(
            { id: 'url', label: 'url', build: () => [{ w: 'p', ch: [{ w: 'a', a: { href }, ch: [url] }] }] },
            chosen,
            true,
          );
          if (inserted && options.onPasteUrl)
            resolvePastedUrl(nabi, url, href, options.onPasteUrl, options.origin, options.signal);
        });
        return inserted;
      }
    }

    if (data.html !== '') {
      const filter = options.filters.find($isBuiltinHtmlFilter);
      const candidate = $guarded('clipboard HTML candidate', null, () => filter?.paste?.(data) ?? null);
      if (candidate && !Array.isArray(candidate) && put(candidate as PasteCandidate, target)) return true;
      if (data.plain !== '') return put(textCandidate(data.plain, TEXT_LABEL, TEXT_ICON), target);
      return false;
    }
    if (inCode) return false;

    if (data.custom !== '' && data.plain !== '') {
      return put(textCandidate(data.plain, TEXT_LABEL, TEXT_ICON), target);
    }
    const locale = options.locale();
    const candidates = collectCandidates(data, {
      filters: options.filters,
      textLabel: TEXT_LABEL,
      textIcon: TEXT_ICON,
    });
    if (candidates.length === 0) {
      if (files.length === 0 || !options.fileSink) return false;
      const before = nabi.getSelection();
      const atTarget =
        !target ||
        (target.anchor.offset === before.anchor.offset &&
          target.focus.offset === before.focus.offset &&
          target.anchor.path.length === before.anchor.path.length &&
          target.focus.path.length === before.focus.path.length &&
          target.anchor.path.every((value, index) => value === before.anchor.path[index]) &&
          target.focus.path.every((value, index) => value === before.focus.path[index]));
      if (target && !atTarget && !nabi.select(target)) return false;
      try {
        options.fileSink(files);
        return true;
      } catch {
        if (target) nabi.select(before);
        return false;
      }
    }
    if (candidates.length === 1) {
      return put(candidates[0] as PasteCandidate, target);
    }
    const kept = target ?? nabi.getSelection();
    let stale = false;
    const stopRevision = nabi.onChange((change) => {
      if (change.doc) stale = true;
    });
    const question = translate('io.title', locale);
    const choices: readonly ChooseOption[] = candidates.map((candidate) => ({
      label: pickLabel(candidate.label, locale),
      ...(candidate.icon === undefined ? {} : { icon: candidate.icon }),
    }));
    void Promise.resolve(hostOf(nabi).ask.choose?.(question, choices) ?? 0).then(
      (at) => {
        stopRevision();
        if (stale) {
          hostOf(nabi).toast('warn', translate('paste.changed', locale));
          return;
        }
        const chosen = candidates[at];
        if (!chosen) return;
        if (!selectionExists(hostOf(nabi).doc(), kept, env)) return;
        put(chosen, kept);
      },
      () => stopRevision(),
    );
    return true;
  };
}
