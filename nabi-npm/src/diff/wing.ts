import type { LocaleInput } from '../locale/index.js';
import { followIconTheme } from '../icon-theme.js';
import type { Nabi } from '../editor/index.js';
import { hostOf } from '../editor/host.js';
import { caretAt, docStart, normalizeSelection } from '../caret/index.js';
import { normalizeMergeInput } from '../merge/input.js';
import { mergeNodeKey } from '../merge/units.js';
import type { NabiDoc } from '../schema/types.js';
import type { Registry } from '../wing/index.js';
import { localeDirection, localeValue, makeTranslator } from '../locale/index.js';
import { inertDocumentBackground, pushDocumentLayer, topLayerFocus, type DocumentLayer } from '../layer.js';
import { mountDiff, diffButton, type DiffMount } from './mount.js';
import { ensureCss } from './styles.js';

export interface DiffWingMountOptions {
  readonly nabi: Nabi;
  readonly registry: Registry;
  readonly surface: HTMLElement;
  readonly allowLocalUrls?: boolean;
  readonly locale?: LocaleInput;
  readonly merge?: boolean;
  readonly onError?: (error: unknown) => void;
}

export interface DiffWingMount {
  open(): void;
  close(): void;
  baseline(): unknown;
  unmount(): void;
}

export function mountDiffWing(options: DiffWingMountOptions): DiffWingMount {
  const nabi = options.nabi;
  const registry = options.registry;
  const surface = options.surface;
  const locale = options.locale;
  const allowLocalUrls = options.allowLocalUrls;
  const merge = options.merge ?? true;
  const doc = surface.ownerDocument;
  const translator = makeTranslator(locale);
  const t = (key: string): string => translator.t(key);
  const releaseCss = ensureCss(doc);

  let base: unknown = nabi.getJson();
  let editorRevision = 0;
  let displayedEditorRevision = 0;
  const offChange = nabi.onChange((change) => {
    if (change.loaded) base = nabi.getJson();
    if (change.doc) {
      editorRevision += 1;
      if (merge && inner) {
        displayedEditorRevision = editorRevision;
        inner.update(base, nabi.getJson());
      }
    }
  });

  let stopTheme = () => {};
  let stopLocale = () => {};
  let screen: HTMLElement | null = null;
  let inner: DiffMount | null = null;
  let layer: DocumentLayer | null = null;
  let releaseInert: (() => void) | null = null;
  let priorFocus: HTMLElement | null = null;
  let closeButton: HTMLButtonElement | null = null;
  let offCloseButton: (() => void) | null = null;
  let disposed = false;

  const onKey = (event: Event): void => {
    if (!layer?.isTop()) return;
    const key = event as KeyboardEvent;
    if (key.key === 'Escape') {
      key.preventDefault();
      key.stopPropagation();
      close();
      return;
    }
    if (key.key !== 'Tab' || !screen) return;
    const focusable = [
      ...screen.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    ];
    if (focusable.length === 0) {
      key.preventDefault();
      screen.focus({ preventScroll: true });
      return;
    }
    const first = focusable[0] as HTMLElement;
    const last = focusable.at(-1) as HTMLElement;
    const active = doc.activeElement as HTMLElement | null;
    if (key.shiftKey ? active === first || !screen.contains(active) : active === last || !screen.contains(active)) {
      key.preventDefault();
      (key.shiftKey ? last : first).focus({ preventScroll: true });
    }
  };

  const close = (): void => {
    if (!screen) return;
    const closing = screen;
    stopTheme();
    stopLocale();
    stopLocale = () => {};
    let failure: unknown = null;
    try {
      offCloseButton?.();
    } catch (error) {
      failure ??= error;
    }
    offCloseButton = null;
    closeButton = null;
    try {
      doc.removeEventListener('keydown', onKey, true);
    } catch (error) {
      failure ??= error;
    }
    try {
      layer?.release();
    } catch (error) {
      failure ??= error;
    }
    layer = null;
    try {
      releaseInert?.();
    } catch (error) {
      failure ??= error;
    }
    releaseInert = null;
    try {
      inner?.unmount();
    } catch (error) {
      failure ??= error;
    }
    inner = null;
    try {
      closing.remove();
    } catch (error) {
      failure ??= error;
    }
    screen = null;
    const topFocus = topLayerFocus(doc);
    const prior = priorFocus?.isConnected ? priorFocus : null;
    const restore =
      prior && (!topFocus || topFocus.contains(prior))
        ? prior
        : (topFocus ?? prior ?? (surface.isConnected ? surface : null));
    priorFocus = null;
    try {
      restore?.focus({ preventScroll: true });
    } catch (error) {
      failure ??= error;
    }
    if (failure) throw failure;
  };

  const open = (): void => {
    if (disposed) return;
    if (screen) {
      displayedEditorRevision = editorRevision;
      inner?.update(base, nabi.getJson());
      return;
    }
    const active = doc.activeElement;
    priorFocus = active && typeof (active as Node).nodeType === 'number' ? (active as HTMLElement) : null;
    screen = doc.createElement('div');
    screen.className = 'nabi-diff-screen';
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-label', t('diff.region'));
    const inherited = doc.defaultView?.getComputedStyle(surface).direction;
    screen.setAttribute(
      'dir',
      locale === undefined ? (inherited === 'rtl' ? 'rtl' : 'ltr') : localeDirection(localeValue(locale)),
    );
    screen.tabIndex = -1;
    const host = doc.createElement('div');
    host.className = 'nabi-diff-screen-host';
    screen.append(host);
    doc.body.append(screen);
    const opening = screen;
    try {
      stopTheme = followIconTheme(surface, screen);
      displayedEditorRevision = editorRevision;
      const mounted = mountDiff({
        root: host,
        before: base,
        after: nabi.getJson(),
        registry,
        ...(allowLocalUrls ? { allowLocalUrls: true } : {}),
        ...(locale ? { locale } : {}),
        ...(options.onError ? { onError: options.onError } : {}),
        ...(merge
          ? {
              onMerge(proposal) {
                if (
                  disposed ||
                  screen !== opening ||
                  proposal.signal.aborted ||
                  displayedEditorRevision !== editorRevision
                )
                  return;
                const host = hostOf(nabi);
                if (host.lockedBy() !== null) return;
                const inputOptions = allowLocalUrls ? { allowLocalUrls: true } : undefined;
                const original = normalizeMergeInput(proposal.after, registry, inputOptions);
                const originalBase = normalizeMergeInput(proposal.before, registry, inputOptions);
                const currentBase = normalizeMergeInput(base, registry, inputOptions);
                const result = normalizeMergeInput(proposal.result, registry, inputOptions);
                const key = (value: NabiDoc): string => JSON.stringify(value.map(mergeNodeKey));
                if (
                  !original ||
                  !originalBase ||
                  !currentBase ||
                  !result ||
                  key(original) !== key(host.doc()) ||
                  key(originalBase) !== key(currentBase)
                )
                  return;
                host.applyRaw(
                  (_doc, selection, _args, env) => ({
                    doc: result,
                    selection:
                      normalizeSelection(result, selection, env) ??
                      caretAt(docStart(result, env) ?? { path: [0], offset: 0 }),
                  }),
                  'diffMerge',
                );
              },
            }
          : {}),
      });
      if (screen !== opening || disposed) {
        mounted.unmount();
        return;
      }
      inner = mounted;
      closeButton = diffButton(doc, t('close'), 'close');
      stopLocale =
        translator.onChange?.(() => {
          screen?.setAttribute('aria-label', t('diff.region'));
          if (locale !== undefined) screen?.setAttribute('dir', localeDirection(localeValue(locale)));
          closeButton?.setAttribute('aria-label', t('close'));
          if (closeButton) closeButton.title = t('close');
        }) ?? (() => {});
      const onCloseButton = (): void => {
        if (screen === opening) close();
      };
      closeButton.addEventListener('click', onCloseButton);
      offCloseButton = () => closeButton?.removeEventListener('click', onCloseButton);
      host.querySelector('.nabi-diff-bar')?.append(closeButton);
      layer = pushDocumentLayer(doc, screen);
      releaseInert = inertDocumentBackground(doc, screen);
      doc.addEventListener('keydown', onKey, true);
      closeButton.focus({ preventScroll: true });
    } catch (error) {
      stopTheme();
      stopLocale();
      stopLocale = () => {};
      try {
        offCloseButton?.();
      } catch {}
      offCloseButton = null;
      closeButton = null;
      try {
        doc.removeEventListener('keydown', onKey, true);
      } catch {}
      try {
        releaseInert?.();
      } catch {}
      releaseInert = null;
      try {
        layer?.release();
      } catch {}
      layer = null;
      try {
        inner?.unmount();
      } catch {}
      inner = null;
      try {
        screen?.remove();
      } catch {}
      screen = null;
      priorFocus = null;
      throw error;
    }
  };

  return {
    open,
    close,
    baseline: () => base,
    unmount() {
      if (disposed) return;
      disposed = true;
      close();
      offChange();
      releaseCss();
    },
  };
}
