import type { LocaleInput } from '../locale/index.js';
import { Translations } from './parts/translation.js';
import { hostOf, type CommandHand, type Nabi } from '../editor/index.js';
import { sameSelection } from '../caret/index.js';
import type { Registry, Wing, WingAction, WingButton } from '../wing/index.js';
import { localeDirection, makeTranslator, type Translator } from '../locale/index.js';
import { markNode, pressedOf, pressedValue, type PressEnv } from './press.js';
import { reachAt, visibleAt } from './visible.js';
import { focusQuiet, make } from './parts/dom.js';
import { watchNarrow } from '../surface/narrow.js';
import { iconButton, setPressed, suppressMousedownTap, wireIconButton } from './parts/button.js';
import { TOOLBAR_GROUPS as GROUP_ORDER, renderToolbarHtml, toolbarSlots } from '../wing/toolbar-html.js';
import { openPanel, type Panel } from './parts/panel.js';
import { openPrompt } from './parts/prompt.js';
import { openToolbarPanel, type ToolbarPanelOptions, type ToolbarPanelRenderer } from './parts/toolbar-panel.js';
import { openToolbarPanelFrame } from './parts/toolbar-panel-frame.js';
import { watchSettle, type Settle } from './parts/settle.js';
import { mountToast, type ToastMount } from './toast.js';
import { openChoosePanel } from './choose.js';
import { mountCompactToolbar, compactKeepsFocus, type CompactToolbar } from './compact.js';
import { openSavePanel } from './save.js';
import { saveFileWing } from '../wings/file/file.js';
import type { FileMount } from '../surface/index.js';
import {
  claimMountRoot,
  acquireGestureRoot,
  DisposerStack,
  HostElementBaseline,
  HostElementLease,
  openFilePicker,
  type Disposer,
  ownsGestureRoot,
} from '../lifecycle.js';

export { TOOLBAR_GROUPS } from '../wing/toolbar-html.js';

export interface ToolbarOptions {
  readonly layout?: 'compact' | 'wrap';
  readonly quick?: readonly string[];
  readonly panels?: Readonly<Record<string, ToolbarPanelRenderer | ToolbarPanelOptions>>;
  readonly nabi: Nabi;
  readonly registry: Registry;
  readonly root: HTMLElement;
  readonly surface?: HTMLElement;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
  readonly groups?: readonly string[];
  readonly settle?: Settle;
  readonly onFiles?: (files: readonly File[]) => void;
  readonly onHost?: (w: string, anchor: HTMLElement) => void;
  readonly file?: FileMount;
  readonly accelerators?: boolean;
}

export interface ToolbarButton {
  readonly w: string;
  readonly group: string;
  readonly value?: string | number;
  readonly el: HTMLButtonElement;
  readonly shortcut?: string;
  readonly accelerator?: string;
  press(by?: CommandHand): boolean;
  accelerate(): boolean;
}

export interface Toolbar {
  readonly root: HTMLElement;
  readonly buttons: readonly ToolbarButton[];
  refresh(): void;
  unmount(): void;
}

export interface KeyBox {
  contains(node: unknown): boolean;
}

export interface KeyScope {
  readonly surface?: KeyBox | null;
  readonly root?: KeyBox | null;
}

export function ownsKey(scope: KeyScope, target: unknown): boolean {
  const { surface, root } = scope;
  if (!surface) return true;
  if (target === null || target === undefined) return false;
  return surface.contains(target) || root?.contains(target) === true;
}

export function actionReaches(
  action: WingAction | undefined,
  wired: { readonly savePanel: boolean; readonly onHost: boolean },
): boolean {
  if (!action) return false;
  if (action.kind !== 'host') return true;
  return wired.savePanel || wired.onHost;
}

export function mountToolbar(options: ToolbarOptions): Toolbar {
  const { nabi, registry, root } = options;
  const baseline = new HostElementBaseline(root);
  const lifecycle = new DisposerStack();
  lifecycle.add(claimMountRoot(root));
  let unmounting = false;
  try {
    const owner = root.ownerDocument;
    if (options.surface) lifecycle.add(acquireGestureRoot(root, [options.surface]));
    const t = options.translator ?? makeTranslator(options.locale);
    const copy = new Translations(t);
    lifecycle.add(() => copy.dispose());
    const suppliedSettle = options.settle;
    const settle = suppliedSettle ?? watchSettle(owner, options.surface ? { surface: options.surface } : {});
    const ownSettle = suppliedSettle === undefined;
    if (ownSettle) lifecycle.add(() => settle.unmount());

    const buttons: ToolbarButton[] = [];
    const groups = new Map<string, HTMLElement>();
    let picker: Panel | null = null;
    let closingPicker = false;
    let filePicker: Disposer | null = null;
    let pendingVisibility = false;
    let unmounted = false;
    let compact: CompactToolbar | null = null;
    const attributes = new HostElementLease(root);
    lifecycle.add(() => attributes.dispose());

    attributes.className('nabi-toolbar-row', true);

    const closePicker = (): void => {
      if (closingPicker) return;
      const current = picker;
      picker = null;
      const currentFile = filePicker;
      filePicker = null;
      closingPicker = true;
      try {
        current?.close();
        currentFile?.();
      } finally {
        closingPicker = false;
      }
    };
    lifecycle.add(closePicker);

    const run = (command: string, args?: Readonly<Record<string, unknown>>, by?: CommandHand): void => {
      if (unmounted || unmounting) return;
      const keepFocus = compactKeepsFocus(nabi);
      if (!keepFocus) closePicker();
      if (!keepFocus) focusQuiet(options.surface);
      nabi.applyCommand(command, args ?? {}, by);
    };

    const pressEnv = (): PressEnv => ({
      doc: hostOf(nabi).doc(),
      sel: nabi.getSelection(),
      env: hostOf(nabi).env,
      registry,
      armed: hostOf(nabi).armed,
    });

    const openMenu = (wing: Wing, anchor: HTMLButtonElement, action: Extract<WingAction, { kind: 'menu' }>): void => {
      const labels = new Translations(t);
      const panel = openPanel(owner, {
        anchor,
        className: 'nabi-menu',
        restore: options.surface ?? null,
        onClose: () => labels.dispose(),
      });
      picker = panel;
      labels.attribute(panel.root, 'dir', () => localeDirection(t.locale));
      for (const choice of action.values) {
        const label = (): string => t.pick(choice.label, `value.${wing.w}.${choice.value}`);
        const button = iconButton(owner, {
          name: String(choice.value),
          label: label(),
          iconKey: `menu-${anchor.getAttribute('data-name') ?? wing.w}-${choice.value}`,
          ...(choice.swatch
            ? { swatch: choice.swatch }
            : choice.icon
              ? { icon: choice.icon }
              : choice.svg
                ? { svg: choice.svg }
                : { text: label() }),
          ...(pressedValue(pressEnv(), wing.w, choice.value) ? { className: 'on' } : {}),
          press: (by) => run(action.command, { [action.argKey]: choice.value }, by),
        });
        labels.button(button, label, choice.swatch || choice.icon || choice.svg ? undefined : label);
        panel.root.append(button);
      }
      if (root.closest('.nabi-expanded')) focusQuiet(panel.root.querySelector('button') ?? panel.root);
    };

    const openGrid = (anchor: HTMLButtonElement, action: Extract<WingAction, { kind: 'grid' }>): void => {
      compact?.close(false);
      const max = action.max ?? 8;
      const labels = new Translations(t);
      const panel = openToolbarPanelFrame(
        owner,
        { anchor, className: 'nabi-grid-panel', restore: options.surface ?? null, onClose: () => labels.dispose() },
        'mobile-modal',
      );
      picker = panel;
      labels.attribute(panel.root, 'dir', () => localeDirection(t.locale));
      labels.attribute(panel.root, 'aria-label', () => anchor.getAttribute('aria-label') ?? '');
      const limit = panel.root.classList.contains('nabi-narrow') ? Math.min(max, 5) : max;
      const grid = make(owner, 'div', 'nabi-grid');
      grid.style.gridTemplateColumns = `repeat(${max}, auto)`;
      const readout = make(owner, 'div', 'nabi-readout');
      const cells: HTMLButtonElement[] = [];
      let rows = 1;
      let cols = 1;

      const paint = (): void => {
        cells.forEach((cell, i) => {
          const r = Math.floor(i / max) + 1;
          const c = (i % max) + 1;
          cell.classList.toggle('on', r <= rows && c <= cols);
        });
        readout.textContent = t.t('gridSize', { rows, cols });
      };

      for (let i = 0; i < max * max; i += 1) {
        const r = Math.floor(i / max) + 1;
        const c = (i % max) + 1;
        const cell = make(owner, 'button', 'nabi-cell', { type: 'button', tabindex: '-1' }) as HTMLButtonElement;
        labels.attribute(cell, 'aria-label', () => t.t('gridSize', { rows: r, cols: c }));
        suppressMousedownTap(cell);
        cell.addEventListener('mouseenter', () => {
          rows = r;
          cols = c;
          paint();
        });
        cell.addEventListener('click', () => run(action.command, { [action.rowsKey]: r, [action.colsKey]: c }));
        cells.push(cell);
        grid.append(cell);
      }
      panel.root.append(grid, readout);

      panel.root.addEventListener('keydown', (event) => {
        const key = (event as KeyboardEvent).key;
        const step = (dr: number, dc: number): void => {
          rows = Math.min(limit, Math.max(1, rows + dr));
          cols = Math.min(limit, Math.max(1, cols + dc));
          paint();
        };
        if (key === 'ArrowDown') step(1, 0);
        else if (key === 'ArrowUp') step(-1, 0);
        else if (key === 'ArrowRight') step(0, localeDirection(t.locale) === 'rtl' ? -1 : 1);
        else if (key === 'ArrowLeft') step(0, localeDirection(t.locale) === 'rtl' ? 1 : -1);
        else if (key === 'Enter' || key === ' ')
          run(action.command, { [action.rowsKey]: rows, [action.colsKey]: cols });
        else return;
        event.preventDefault();
      });

      labels.add(paint);
      focusQuiet(panel.root);
    };

    const openAsk = (wing: Wing, anchor: HTMLButtonElement, action: Extract<WingAction, { kind: 'prompt' }>): void => {
      let stopWatch = (): void => {};
      let changed = false;
      picker = openPrompt(owner, {
        anchor,
        ...(action.submitOnOutside ? { submitOnOutside: true } : {}),
        restore: options.surface ?? null,
        translator: t,
        get okLabel() {
          return t.t('ok');
        },
        fields: action.fields.map((field) => {
          const filled = field.initial?.();
          return {
            name: field.name,
            get label() {
              return t.pick(field.label, `field.${wing.w}.${field.name}`);
            },
            ...(filled !== undefined && filled !== '' ? { value: filled } : {}),
            ...(field.optional ? { optional: true } : {}),
            ...(field.kind ? { kind: field.kind } : {}),
            ...(field.singleLine ? { singleLine: true } : {}),
            ...(field.validate ? { validate: field.validate } : {}),
          };
        }),
        onClose: () => stopWatch(),
        onSubmit: (values) => {
          if (unmounted || unmounting) return;
          if (
            changed ||
            hostOf(nabi).doc() !== original ||
            (!sameSelection(nabi.getSelection(), target) && !nabi.select(target)) ||
            changed ||
            hostOf(nabi).doc() !== original ||
            !sameSelection(nabi.getSelection(), target)
          ) {
            closePicker();
            hostOf(nabi).toast('warn', t.t('insert.changed'));
            return;
          }
          run(action.command, values);
        },
      });
      const target = nabi.getSelection();
      const original = hostOf(nabi).doc();
      stopWatch = nabi.onChange((change) => {
        if (change.doc || change.loaded) changed = true;
      });
    };

    const openFiles = (action: Extract<WingAction, { kind: 'file' }>): void => {
      closePicker();
      let finished = false;
      const target = nabi.getSelection();
      const original = hostOf(nabi).doc();
      let changed = false;
      const stopWatch = nabi.onChange((change) => {
        if (change.doc || change.loaded) changed = true;
      });
      const dispose = openFilePicker(owner, {
        ...(action.accept !== undefined ? { accept: action.accept } : {}),
        multiple: action.multiple !== false,
        onFiles: (files) => {
          finished = true;
          filePicker = null;
          stopWatch();
          focusQuiet(options.surface);
          if (
            changed ||
            hostOf(nabi).doc() !== original ||
            (!sameSelection(nabi.getSelection(), target) && !nabi.select(target)) ||
            changed ||
            hostOf(nabi).doc() !== original ||
            !sameSelection(nabi.getSelection(), target)
          ) {
            if (files.length > 0) hostOf(nabi).toast('warn', t.t('upload.changed'));
            return;
          }
          if (files.length > 0) options.onFiles?.(files);
        },
        onCancel: () => {
          finished = true;
          filePicker = null;
          stopWatch();
          if (!unmounting) focusQuiet(options.surface);
        },
        onError: () => {
          finished = true;
          filePicker = null;
          stopWatch();
        },
      });
      const cleanup = (): void => {
        stopWatch();
        dispose();
      };
      if (finished) cleanup();
      else filePicker = cleanup;
    };

    const fire = (wing: Wing, button: HTMLButtonElement, decl?: WingButton, by?: CommandHand): boolean => {
      if (unmounted || unmounting || closingPicker) return false;
      const action = (decl ?? wing.button)?.action;
      return action ? act(wing, button, action, by, true) : false;
    };

    const act = (
      wing: Wing,
      button: HTMLButtonElement,
      action: WingAction,
      by?: CommandHand,
      custom = false,
    ): boolean => {
      if (unmounted || unmounting || closingPicker) return false;
      const wasOpen = button.getAttribute('aria-expanded') === 'true';
      closePicker();
      if (unmounted || unmounting) return false;
      if (wasOpen) return true;
      const name = button.getAttribute('data-name') ?? wing.w;
      const customPanel = custom && Object.hasOwn(options.panels ?? {}, name) ? options.panels?.[name] : undefined;
      if (customPanel) {
        if (typeof customPanel !== 'function') compact?.close(false);
        openToolbarPanel({
          nabi,
          anchor: button,
          translator: t,
          ...(typeof customPanel === 'function' ? { render: customPanel } : customPanel),
          active: () => !unmounted && !unmounting,
          closeForRun: (panel) => {
            if (picker === panel) closePicker();
            else panel.close();
          },
          ...(options.surface ? { surface: options.surface } : {}),
          onOpen: (panel) => {
            picker = panel;
          },
          onClose: (panel) => {
            if (picker === panel) picker = null;
          },
        });
        return true;
      }
      switch (action.kind) {
        case 'mark':
          run('toggleMark', { mark: markNode(wing.w) }, by);
          return true;
        case 'command':
          run(action.command, action.args, by);
          return true;
        case 'menu':
          openMenu(wing, button, action);
          return true;
        case 'grid':
          openGrid(button, action);
          return true;
        case 'prompt':
          openAsk(wing, button, action);
          return true;
        case 'file':
          compact?.close();
          openFiles(action);
          return true;
        default: {
          const savePanel = options.file !== undefined && wing.w === saveFileWing.w;
          if (!actionReaches(action, { savePanel, onHost: options.onHost !== undefined })) return false;
          compact?.close();
          if (savePanel && options.file) {
            openSavePanel({
              file: options.file,
              surface: options.surface ?? root,
              ...(options.locale !== undefined ? { locale: options.locale } : {}),
              ...(options.translator ? { translator: options.translator } : {}),
            });
            return true;
          }
          options.onHost?.(wing.w, button);
          return true;
        }
      }
    };

    if (options.locale !== undefined || options.translator !== undefined)
      copy.add(() => attributes.attribute('dir', localeDirection(t.locale)));

    const order = options.groups ?? GROUP_ORDER;
    const slots = toolbarSlots(registry, t, order);

    const standing = (): HTMLButtonElement[] =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('.nabi-group > button[data-name]'));
    const fits = (list: readonly HTMLButtonElement[]): boolean =>
      list.length === slots.length &&
      slots.every((slot, i) => {
        const el = list[i];
        return (
          el?.getAttribute('data-name') === slot.name &&
          el.getAttribute('aria-label') === slot.label &&
          (!(slot.decl.icon || slot.decl.svg) ||
            el.querySelector('[data-nabi-icon]')?.getAttribute('data-nabi-icon') === `toolbar-${slot.name}`)
        );
      });

    let standingButtons = standing();
    if (!fits(standingButtons)) {
      for (const el of Array.from(root.querySelectorAll(':scope > .nabi-group'))) el.remove();
      root.insertAdjacentHTML(
        'beforeend',
        renderToolbarHtml({
          registry,
          translator: t,
          groups: order,
          ...(options.layout ? { layout: options.layout } : {}),
          ...(options.quick ? { quick: options.quick } : {}),
        }),
      );
      standingButtons = standing();
    }
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(':scope > .nabi-group'))) {
      const name = el.getAttribute('data-group');
      if (name !== null) groups.set(name, el);
    }

    const strip = make(owner, 'div', 'nabi-strip');
    strip.append(...Array.from(root.querySelectorAll<HTMLElement>(':scope > .nabi-group')));
    root.append(strip);
    lifecycle.add(() => strip.remove());
    const stopNarrow = watchNarrow(root);
    lifecycle.add(stopNarrow);

    slots.forEach((slot, at) => {
      const el = standingButtons[at];
      if (!el) return;
      el.removeAttribute('data-hint');
      const { wing, decl } = slot;
      lifecycle.add(wireIconButton(el, (by) => fire(wing, el, decl, by)));
      buttons.push({
        w: wing.w,
        group: slot.group,
        el,
        ...(decl.value !== undefined ? { value: decl.value } : {}),
        ...(decl.shortcut ? { shortcut: decl.shortcut } : {}),
        ...(decl.accelerator ? { accelerator: decl.accelerator } : {}),
        press: (by = 'keyboard') => fire(wing, el, decl, by),
        accelerate: () => (decl.accelerated ? act(wing, el, decl.accelerated) : fire(wing, el, decl)),
      });
    });

    const paintPressed = (): void => {
      const env = pressEnv();
      for (const button of buttons) {
        setPressed(
          button.el,
          button.value === undefined ? pressedOf(env, button.w).on : pressedValue(env, button.w, button.value),
        );
      }
    };

    const paintVisibility = (): void => {
      const selection = nabi.getSelection();
      const reach = reachAt(hostOf(nabi).doc(), selection.focus, registry, hostOf(nabi).env, selection);
      for (const button of buttons) {
        const wing = registry.wingOf(button.w);
        button.el.hidden = wing ? !visibleAt(reach, wing) : true;
      }
      for (const [, group] of groups) {
        const alive = Array.from(group.children).some((child) => !(child as HTMLElement).hidden);
        group.hidden = !alive;
      }
    };

    const refresh = (): void => {
      if (unmounted || unmounting) return;
      paintPressed();
      if (settle.busy()) {
        pendingVisibility = true;
        return;
      }
      pendingVisibility = false;
      paintVisibility();
      compact?.refresh();
    };

    const stopChange = nabi.onChange(refresh);
    copy.add(() => {
      toolbarSlots(registry, t, order).forEach((slot, at) => {
        const button = buttons[at]?.el;
        if (!button) return;
        button.setAttribute('aria-label', slot.label);
        button.setAttribute('data-nabi-tip', slot.tip);
        if (!slot.decl.icon && !slot.decl.svg) button.textContent = slot.label;
      });
    });
    lifecycle.add(stopChange);
    const stopSettle = settle.onSettle(() => {
      if (unmounted || unmounting) return;
      if (!pendingVisibility) return;
      pendingVisibility = false;
      paintVisibility();
      compact?.refresh();
    });
    lifecycle.add(stopSettle);

    const onKey = (event: Event): void => {
      const key = event as KeyboardEvent;
      if (!(key.metaKey || key.ctrlKey) || key.altKey) return;
      const target = key.target as Element | null;
      if (
        target?.nodeType === 1 &&
        target.closest('.nabi-custom-panel-content') &&
        target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
      )
        return;
      if (!ownsKey({ surface: options.surface ?? null, root }, key.target)) return;
      if (options.surface && !ownsGestureRoot(root, key.target, options.surface)) return;
      const want = `mod+${key.key.toLowerCase()}`;
      const found = buttons.find((button) => button.accelerator === want);
      if (!found || found.el.hidden) return;
      if (!found.accelerate()) return;
      event.preventDefault();
    };
    if (options.accelerators !== false) {
      owner.addEventListener('keydown', onKey, true);
      lifecycle.add(() => owner.removeEventListener('keydown', onKey, true));
    }

    const toast: ToastMount = mountToast({ nabi, root });
    lifecycle.add(() => toast.unmount());

    const unbindChoose = hostOf(nabi).bindChoose((question, choices) =>
      openChoosePanel({
        question,
        options: choices,
        surface: options.surface ?? root,
        ...(options.locale !== undefined ? { locale: options.locale } : {}),
        ...(options.translator ? { translator: options.translator } : {}),
      }),
    );
    lifecycle.add(unbindChoose);

    const unbindLocale = options.locale === undefined ? null : hostOf(nabi).bindLocale(options.locale);
    if (unbindLocale) lifecycle.add(unbindLocale);

    if (options.layout !== 'wrap') {
      compact = mountCompactToolbar({
        nabi,
        root,
        strip,
        buttons,
        translator: t,
        quick: options.quick ?? ['b', 'i', 'tc', 'fs'],
        onLayoutChange: closePicker,
        ...(options.surface ? { surface: options.surface } : {}),
      });
      lifecycle.add(() => compact?.unmount());
    } else root.querySelector(':scope > [data-nabi-compact]')?.remove();
    refresh();

    return {
      root,
      buttons,
      refresh,
      unmount() {
        if (unmounted) return;
        unmounted = true;
        unmounting = true;
        lifecycle.dispose();
      },
    };
  } catch (error) {
    unmounting = true;
    lifecycle.dispose();
    baseline.restore();
    throw error;
  }
}
