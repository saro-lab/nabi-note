import { Translations } from './parts/translation.js';
import type { LocaleInput } from '../locale/index.js';
import { hostOf, type Nabi } from '../editor/index.js';
import { localeDirection, makeTranslator, type Translator } from '../locale/index.js';
import { make } from './parts/dom.js';
import { iconHtml } from '../style/icon.js';
import { renderViewToolsHtml, type ViewToolsVisibility } from '../wing/toolbar-html.js';
import { setPressed, wireIconButton } from './parts/button.js';
import { openScrim, type Scrim } from './parts/scrim.js';
import { acquireGestureRoot, HostElementBaseline, HostElementLease, ownsGestureRoot } from '../lifecycle.js';
import { refreshCompactViewTools, registerCompactViewTools } from './compact.js';
import { nodeAt, type Position } from '../doc/index.js';
import { holderElOf, toDomPoint, type DomPoint } from '../surface/map.js';
import type { NabiHost } from '../editor/index.js';

export const FULLSCREEN_CLASS = 'is-fullscreen';

export { FULLSCREEN_ENTER_ICON, FULLSCREEN_EXIT_ICON, PREVIEW_ICON } from '../wing/toolbar-html.js';

const fullscreenHosts = new WeakMap<HTMLElement, () => void>();

function moveFullscreenRoot(root: HTMLElement, move: () => void): void {
  const owner = root.ownerDocument;
  const focused = owner.activeElement as HTMLElement | null;
  const restoreFocus = focused && root.contains(focused) ? focused : null;
  const selection = owner.getSelection();
  const saved =
    selection?.anchorNode &&
    selection.focusNode &&
    root.contains(selection.anchorNode) &&
    root.contains(selection.focusNode)
      ? {
          anchor: selection.anchorNode,
          anchorOffset: selection.anchorOffset,
          focus: selection.focusNode,
          focusOffset: selection.focusOffset,
        }
      : null;
  move();
  if (restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
  if (saved?.anchor.isConnected && saved.focus.isConnected)
    selection?.setBaseAndExtent(saved.anchor, saved.anchorOffset, saved.focus, saved.focusOffset);
}

function syncFullscreenHost(root: HTMLElement): void {
  if (!isFullscreen(root)) {
    fullscreenHosts.get(root)?.();
    return;
  }
  if (fullscreenHosts.has(root)) return;
  const owner = root.ownerDocument;
  const source = root.parentElement;
  const view = owner.defaultView;
  if (!source || !view || source === owner.body || !root.isConnected) return;
  const marker = owner.createComment('');
  const host = owner.createElement('div');
  host.className = 'nabi-fullscreen-host';
  host.style.display = 'contents';
  const inherited = [
    'color',
    'color-scheme',
    'direction',
    'font-family',
    'font-size',
    'font-style',
    'font-weight',
    'font-stretch',
    'line-height',
    'letter-spacing',
    'text-align',
    'text-transform',
    'word-spacing',
  ];
  const copied = new Set<string>();
  const sync = (): void => {
    const style = view.getComputedStyle(source);
    const names = new Set(inherited);
    for (let at = 0; at < style.length; at += 1) {
      const name = style.item(at);
      if (name.startsWith('--')) names.add(name);
    }
    for (const name of names) {
      const value = style.getPropertyValue(name);
      if (host.style.getPropertyValue(name) !== value) host.style.setProperty(name, value);
    }
    for (const name of copied) if (!names.has(name)) host.style.removeProperty(name);
    copied.clear();
    for (const name of names) copied.add(name);
    const language = source.closest('[lang]')?.getAttribute('lang');
    if (language !== null && language !== undefined) host.lang = language;
    else host.removeAttribute('lang');
  };
  const observer = new view.MutationObserver((records) => {
    if (
      records.some(
        ({ target }) =>
          target === source ||
          (target.nodeType === 1 && (target as Element).contains(source)) ||
          owner.head?.contains(target),
      )
    )
      sync();
  });
  let released = false;
  const release = (): void => {
    if (released) return;
    released = true;
    fullscreenHosts.delete(root);
    observer.disconnect();
    view.removeEventListener('resize', sync);
    owner.removeEventListener('load', sync, true);
    if (root.parentNode === host) {
      moveFullscreenRoot(root, () => {
        if (marker.parentNode) marker.parentNode.insertBefore(root, marker);
        else source.append(root);
      });
    }
    marker.remove();
    host.remove();
  };
  try {
    sync();
    root.before(marker);
    owner.body.append(host);
    moveFullscreenRoot(root, () => host.append(root));
    observer.observe(owner.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'dir', 'lang', 'data-nabi-theme'],
      childList: true,
      characterData: true,
      subtree: true,
    });
    view.addEventListener('resize', sync);
    owner.addEventListener('load', sync, true);
    fullscreenHosts.set(root, release);
  } catch (error) {
    release();
    throw error;
  }
}

export function isFullscreen(root: HTMLElement): boolean {
  return root.classList.contains(FULLSCREEN_CLASS);
}

export function setFullscreen(root: HTMLElement, on: boolean): void {
  root.classList.toggle(FULLSCREEN_CLASS, on);
  syncFullscreenHost(root);
}

export interface PreviewOptions {
  readonly nabi: Nabi;
  readonly surface: HTMLElement;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
  readonly onBody?: (body: HTMLElement) => (() => void) | void;
}

export interface Overlay {
  readonly card: HTMLElement;
  close(): void;
}

export function openPreview(options: PreviewOptions): Overlay {
  const owner = options.surface.ownerDocument;
  const host = hostOf(options.nabi);
  const focus = options.nabi.getSelection().focus;
  const t = options.translator ?? makeTranslator(options.locale);
  const copy = new Translations(t);
  const direction =
    options.locale !== undefined || options.translator !== undefined
      ? localeDirection(t.locale)
      : owner.defaultView?.getComputedStyle(options.surface).direction === 'rtl'
        ? 'rtl'
        : 'ltr';

  const card = make(owner, 'div', 'nabi-card nabi-preview');
  if (!card.hasAttribute('aria-label') && !card.hasAttribute('aria-labelledby'))
    card.setAttribute('aria-label', t.t('preview'));
  if (!card.hasAttribute('dir')) card.setAttribute('dir', direction);
  card.style.setProperty('--nabi-preview-width', `${Math.round(options.surface.getBoundingClientRect().width)}px`);

  const close = make(owner, 'button', 'nabi-close', { type: 'button', 'aria-label': t.t('close') });
  close.innerHTML = iconHtml('panel-preview-close', 'close');

  const body = make(owner, 'div', 'nabi-content nabi-preview-body');
  body.innerHTML = host.previewHtml();
  const resolveCaret = previewCaretResolver(body, host, focus);
  for (const link of body.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }

  card.append(close, body);

  let inner: Overlay | null = null;

  const detachBody = options.onBody?.(body);

  let scrim: Scrim;
  let disposed = false;
  const onCloseButton = (): void => scrim.close();
  const onBodyClick = (event: Event): void => {
    if (disposed) return;
    const node = event.target as Node | null;
    if (node?.nodeType !== 1 || (node as Element).tagName !== 'IMG') return;
    const target = node as HTMLImageElement;
    event.preventDefault();
    inner = openLightbox({
      surface: options.surface,
      src: target.currentSrc || target.src,
      alt: target.alt,
      ...(options.translator ? { translator: options.translator } : {}),
      ...(options.locale ? { locale: options.locale } : {}),
    });
  };
  try {
    copy.attribute(card, 'aria-label', () => t.t('preview'));
    copy.attribute(close, 'aria-label', () => t.t('close'));
    if (options.locale !== undefined || options.translator !== undefined)
      copy.attribute(card, 'dir', () => localeDirection(t.locale));
    scrim = openScrim(owner, {
      card,
      restore: options.surface,
      onClose: () => {
        disposed = true;
        copy.dispose();
        close.removeEventListener('click', onCloseButton);
        body.removeEventListener('click', onBodyClick);
        let failure: unknown = null;
        try {
          if (typeof detachBody === 'function') detachBody();
        } catch (error) {
          failure = error;
        }
        try {
          inner?.close();
        } catch (error) {
          failure ??= error;
        }
        if (failure) throw failure;
      },
    });
  } catch (error) {
    copy.dispose();
    try {
      if (typeof detachBody === 'function') detachBody();
    } catch {}
    throw error;
  }

  try {
    const { target, point } = resolveCaret();
    if (target) revealPreviewCaret(card, body, target, point);

    close.addEventListener('click', onCloseButton);

    body.addEventListener('click', onBodyClick);

    return { card, close: () => scrim.close() };
  } catch (error) {
    try {
      scrim.close();
    } catch {}
    throw error;
  }
}

function previewCaretResolver(
  body: HTMLElement,
  host: NabiHost,
  focus: Position,
): () => { target: HTMLElement | null; point: DomPoint | null } {
  const doc = host.doc();
  const holder = nodeAt(doc, focus.path);
  const markers = Array.from(body.querySelectorAll('[data-key], [data-nabi-terminal]'), (element) => ({
    element,
    key: element.getAttribute('data-key'),
    terminal: element.hasAttribute('data-nabi-terminal'),
  }));
  const clear = (): void => {
    for (const { element } of markers) {
      element.removeAttribute('data-key');
      element.removeAttribute('data-nabi-terminal');
    }
  };
  clear();
  return () => {
    try {
      for (const { element, key, terminal } of markers) {
        if (!body.contains(element)) continue;
        if (key !== null) element.setAttribute('data-key', key);
        if (terminal) element.setAttribute('data-nabi-terminal', '');
      }
      return {
        target: holder?._id ? holderElOf(body, holder._id) : null,
        point: toDomPoint(body, doc, host.env, focus),
      };
    } finally {
      clear();
    }
  };
}

function revealPreviewCaret(
  scroller: HTMLElement,
  body: HTMLElement,
  target: HTMLElement,
  point: DomPoint | null,
): void {
  for (let parent = target.parentElement; parent && parent !== body; parent = parent.parentElement) {
    if (parent.tagName === 'DETAILS' && !parent.querySelector(':scope > summary')?.contains(target))
      (parent as HTMLDetailsElement).open = true;
  }
  let top = target.getBoundingClientRect().top;
  if (point) {
    const range = body.ownerDocument.createRange();
    range.setStart(point.node, point.offset);
    range.collapse(true);
    let rect = range.getBoundingClientRect?.();
    if (rect && (rect.width > 0 || rect.height > 0)) top = rect.top;
    else if (point.node.nodeType === 1) {
      const adjacent = point.node.childNodes[point.offset > 0 ? point.offset - 1 : 0];
      if (adjacent) {
        range.selectNode(adjacent);
        rect = range.getBoundingClientRect?.();
        if (rect && (rect.width > 0 || rect.height > 0)) top = point.offset > 0 ? rect.bottom : rect.top;
      }
    }
  }
  scroller.scrollTop += top - scroller.getBoundingClientRect().top - scroller.clientHeight / 3;
}

export interface LightboxOptions {
  readonly surface: HTMLElement;
  readonly src: string;
  readonly alt?: string;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
}

export function openLightbox(options: LightboxOptions): Overlay {
  const owner = options.surface.ownerDocument;
  const t = options.translator ?? makeTranslator(options.locale);
  const copy = new Translations(t);
  const image = owner.createElement('img');
  image.className = 'nabi-card nabi-lightbox';
  image.src = options.src;
  image.alt = options.alt ?? '';
  if (!options.alt?.trim()) image.setAttribute('aria-label', t.t('lightbox'));
  if (!image.hasAttribute('dir')) {
    const explicitLocale = options.locale !== undefined || options.translator !== undefined;
    const inherited = owner.defaultView?.getComputedStyle(options.surface).direction;
    image.setAttribute('dir', explicitLocale ? localeDirection(t.locale) : inherited === 'rtl' ? 'rtl' : 'ltr');
  }

  try {
    if (!options.alt?.trim()) copy.attribute(image, 'aria-label', () => t.t('lightbox'));
    if (options.locale !== undefined || options.translator !== undefined)
      copy.attribute(image, 'dir', () => localeDirection(t.locale));
    const scrim = openScrim(owner, { card: image, restore: options.surface, onClose: () => copy.dispose() });
    return { card: image, close: () => scrim.close() };
  } catch (error) {
    copy.dispose();
    throw error;
  }
}

export interface ViewToolsOptions extends PreviewOptions, ViewToolsVisibility {
  readonly root: HTMLElement;
  readonly container: HTMLElement;
}

export interface ViewTools {
  readonly buttons: readonly HTMLButtonElement[];
  unmount(): void;
}

export function mountViewTools(options: ViewToolsOptions): ViewTools {
  const root = options.root;
  const container = options.container;
  const surface = options.surface;
  const translator = options.translator;
  const locale = options.locale;
  const owner = container.ownerDocument;
  const baseline = new HostElementBaseline(container);
  const showPreview = options.showPreview !== false;
  const showFullscreen = options.showFullscreen !== false;
  const releaseRoot = showFullscreen ? acquireGestureRoot(root, [surface]) : () => {};
  const rootLease = new HostElementLease(root);
  let fullscreenSurfaceLease: HostElementLease | null = null;
  let releaseFullscreenHost: (() => void) | null = null;
  let fullscreenObserver: ResizeObserver | null = null;
  let unmounted = false;
  let preview: Overlay | null = null;
  let box: HTMLElement | null = null;
  let previewButton: HTMLButtonElement | null = null;
  let fullButton: HTMLButtonElement | null = null;
  let unbindPreview = (): void => {};
  let unbindFull = (): void => {};
  let unbindCompact = (): void => {};
  let copy: Translations | null = null;
  let rootReleased = false;
  const releaseGesture = (): void => {
    if (rootReleased) return;
    rootReleased = true;
    releaseRoot();
  };
  const syncFullscreenFrame = (): void => {
    if (unmounted || !fullscreenSurfaceLease) return;
    fullscreenSurfaceLease.className(
      'nabi-fullscreen-framed',
      isFullscreen(root) && root.clientWidth - surface.getBoundingClientRect().width > 1,
    );
  };
  const setOwnFullscreen = (on: boolean): void => {
    if (on && !isFullscreen(root)) {
      const width = surface.getBoundingClientRect().width;
      fullscreenSurfaceLease?.dispose();
      fullscreenSurfaceLease = new HostElementLease(surface);
      if (width > 0) fullscreenSurfaceLease.style('--nabi-fullscreen-content-width', `${width}px`);
      fullscreenSurfaceLease.className('nabi-fullscreen-content', true);
    }
    rootLease.className(FULLSCREEN_CLASS, on);
    syncFullscreenHost(root);
    releaseFullscreenHost = fullscreenHosts.get(root) ?? null;
    if (!on) {
      fullscreenSurfaceLease?.dispose();
      fullscreenSurfaceLease = null;
    } else syncFullscreenFrame();
  };

  const finish = (work: () => void, failure: { value: unknown }): void => {
    try {
      work();
    } catch (error) {
      failure.value ??= error;
    }
  };
  const dispose = (): void => {
    if (unmounted) return;
    unmounted = true;
    const failure: { value: unknown } = { value: null };
    finish(() => fullscreenObserver?.disconnect(), failure);
    finish(() => owner.defaultView?.removeEventListener('resize', syncFullscreenFrame), failure);
    finish(() => owner.removeEventListener('keydown', onKey), failure);
    finish(releaseGesture, failure);
    finish(unbindCompact, failure);
    finish(unbindPreview, failure);
    finish(unbindFull, failure);
    finish(() => copy?.dispose(), failure);
    finish(() => preview?.close(), failure);
    preview = null;
    finish(() => rootLease.dispose(), failure);
    finish(() => releaseFullscreenHost?.(), failure);
    releaseFullscreenHost = null;
    finish(() => fullscreenSurfaceLease?.dispose(), failure);
    fullscreenSurfaceLease = null;
    finish(() => previewButton?.remove(), failure);
    finish(() => fullButton?.remove(), failure);
    finish(() => box?.remove(), failure);
    if (failure.value) throw failure.value;
  };

  const paint = (): void => {
    if (fullButton) {
      const on = isFullscreen(root);
      const label = t.t(on ? 'fullscreenExit' : 'fullscreenEnter');
      const icon = on ? 'fullscreen-exit' : 'fullscreen-enter';
      fullButton.innerHTML = iconHtml(`view-${icon}`, icon);
      fullButton.setAttribute('aria-label', label);
      fullButton.setAttribute('data-nabi-tip', label);
      setPressed(fullButton, on);
    }
    refreshCompactViewTools(options.nabi);
  };

  const onKey = (event: Event): void => {
    if (event.defaultPrevented || (event as KeyboardEvent).key !== 'Escape') return;
    const target = event.target;
    if (target === null || typeof (target as Node).nodeType !== 'number' || !ownsGestureRoot(root, target, surface))
      return;
    if (!isFullscreen(root)) return;
    setOwnFullscreen(false);
    paint();
  };

  let t: Translator;
  try {
    t = translator ?? makeTranslator(locale);
    copy = new Translations(t);

    const want = [
      ...(showPreview ? [{ name: 'preview', label: t.t('preview'), icon: 'view-preview' }] : []),
      ...(showFullscreen ? [{ name: 'fullscreen', label: t.t('fullscreenEnter'), icon: 'view-fullscreen-enter' }] : []),
    ];
    const pick = (host: Element | null, name: string): HTMLButtonElement | null =>
      host?.querySelector<HTMLButtonElement>(`button[data-name="${name}"]`) ?? null;

    box = container.querySelector<HTMLElement>(':scope > .nabi-tools');
    const existing = Array.from(box?.querySelectorAll('button') ?? []);
    const fits =
      existing.length === want.length &&
      want.every(
        (item, at) =>
          existing[at]?.getAttribute('data-name') === item.name &&
          existing[at]?.getAttribute('aria-label') === item.label &&
          existing[at]?.querySelector('[data-nabi-icon]')?.getAttribute('data-nabi-icon') === item.icon,
      );
    if (!fits || want.length === 0) {
      box?.remove();
      box = null;
      const html = renderViewToolsHtml({ translator: t, showPreview, showFullscreen });
      if (html) {
        container.insertAdjacentHTML('afterbegin', html);
        box = container.querySelector<HTMLElement>(':scope > .nabi-tools');
      }
    }
    previewButton = showPreview ? pick(box, 'preview') : null;
    fullButton = showFullscreen ? pick(box, 'fullscreen') : null;

    if (previewButton) {
      unbindPreview = wireIconButton(previewButton, () => {
        preview?.close();
        preview = openPreview(options);
      });
    }
    if (fullButton) {
      const Observer = owner.defaultView?.ResizeObserver;
      if (Observer) {
        fullscreenObserver = new Observer(syncFullscreenFrame);
        fullscreenObserver.observe(root);
        fullscreenObserver.observe(surface);
      }
      owner.defaultView?.addEventListener('resize', syncFullscreenFrame);
      unbindFull = wireIconButton(fullButton, () => {
        setOwnFullscreen(!isFullscreen(root));
        paint();
      });
      owner.addEventListener('keydown', onKey);
    }
    if (previewButton) copy.button(previewButton, () => t.t('preview'));
    copy.add(paint);
    unbindCompact = registerCompactViewTools(options.nabi, {
      container,
      surface,
      buttons: [previewButton, fullButton].filter((button): button is HTMLButtonElement => button !== null),
    });

    return {
      buttons: [previewButton, fullButton].filter((button): button is HTMLButtonElement => button !== null),
      unmount: dispose,
    };
  } catch (error) {
    try {
      dispose();
    } catch {}
    try {
      baseline.restore();
    } catch {}
    throw error;
  }
}
