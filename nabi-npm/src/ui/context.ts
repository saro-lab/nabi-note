import type { LocaleInput } from '../locale/index.js';
import { Translations } from './parts/translation.js';
import type { ElementNode } from '../schema/index.js';
import { hostOf, type Nabi } from '../editor/index.js';
import type { ContextControl, Registry, Wing } from '../wing/index.js';
import { localeDirection, makeTranslator, type Translator } from '../locale/index.js';
import { bandFix, bandOf, type Rect } from './band.js';
import { controlValueOf, hasToken, stackValue } from './press.js';
import { contextGroupsAt, type ContextGroup } from './groups.js';
import { focusQuiet, make } from './parts/dom.js';
import { iconButton, setPressed } from './parts/button.js';
import { openPrompt } from './parts/prompt.js';
import type { Panel } from './parts/panel.js';
import { watchSettle, type Settle } from './parts/settle.js';
import { openLightbox } from './overlay.js';
import type { Overlay } from './overlay.js';
import { watchNarrow } from '../surface/narrow.js';
import { compactKeepsFocus, refreshCompactContext, registerCompactContext } from './compact.js';
import { visibleViewportRect } from './dock.js';
import { claimMountRoot, DisposerStack, HostElementBaseline, HostElementLease } from '../lifecycle.js';

export interface ContextToolbarOptions {
  readonly nabi: Nabi;
  readonly registry: Registry;
  readonly root: HTMLElement;
  readonly surface?: HTMLElement;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
  readonly settle?: Settle;
}

export interface ContextToolbar {
  readonly root: HTMLElement;
  groups(): readonly ContextGroupView[];
  buttons(): readonly HTMLButtonElement[];
  refresh(): void;
  unmount(): void;
}

export interface ContextGroupView {
  readonly w: string;
  readonly el: HTMLElement;
  readonly buttons: readonly HTMLButtonElement[];
  readonly node: ElementNode;
}

interface Draw {
  readonly owner: Document;
  readonly wing: Wing;
  readonly node: ElementNode;
  readonly value: string | undefined;
  readonly values?: Readonly<Record<string, string | undefined>>;
  readonly t: Translator;
  readonly copy: Translations;
  readonly named: boolean;
  run(command: string, args?: Readonly<Record<string, unknown>>): void;
  ask(anchor: HTMLElement, control: Extract<ContextControl, { kind: 'prompt' }>): void;
  view(src: string, alt?: string): void;
}

export function mountContextToolbar(options: ContextToolbarOptions): ContextToolbar {
  const { nabi, registry, root } = options;
  const baseline = new HostElementBaseline(root);
  const lifecycle = new DisposerStack();
  lifecycle.add(claimMountRoot(root));
  let unmounted = false;
  try {
    const owner = root.ownerDocument;
    const t = options.translator ?? makeTranslator(options.locale);
    const copy = new Translations(t);
    const controlsCopy = new Translations(t);
    lifecycle.add(() => copy.dispose());
    lifecycle.add(() => controlsCopy.dispose());
    const attributes = new HostElementLease(root);
    lifecycle.add(() => attributes.dispose());
    if (options.locale !== undefined || options.translator !== undefined)
      copy.add(() => attributes.attribute('dir', localeDirection(t.locale)));
    const suppliedSettle = options.settle;
    const settle = suppliedSettle ?? watchSettle(owner, options.surface ? { surface: options.surface } : {});
    const ownSettle = suppliedSettle === undefined;
    if (ownSettle) lifecycle.add(() => settle.unmount());

    let views: ContextGroupView[] = [];
    let pending = false;
    let wanted: string | null = null;
    let panel: Panel | null = null;
    let lightbox: Overlay | null = null;
    let generation = 0;
    const closeFloating = (): void => {
      panel?.close();
      panel = null;
    };
    lifecycle.add(() => {
      for (const view of views) view.el.remove();
      views = [];
    });
    lifecycle.add(registerCompactContext(nabi, { root, groups: () => views, close: () => closeFloating() }));

    attributes.className('nabi-context', true);
    const stopNarrow = watchNarrow(root);
    lifecycle.add(stopNarrow);

    lifecycle.add(() => {
      closeFloating();
      lightbox?.close();
      lightbox = null;
    });

    const targetBox = (): Rect | null => {
      const selection = owner.getSelection?.() ?? owner.defaultView?.getSelection() ?? null;
      if (selection && selection.rangeCount > 0) {
        const box = selection.getRangeAt(0).getBoundingClientRect();
        if (box.height > 0) return { top: box.top, bottom: box.bottom };
      }
      const top = nabi.getSelection().focus.path[0];
      const node = typeof top === 'number' ? hostOf(nabi).doc()[top] : undefined;
      const id = node && typeof node._id === 'string' ? node._id : null;
      const el = id === null ? null : options.surface?.querySelector(`[data-key="${id.replace(/["\\]/g, '\\$&')}"]`);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom };
    };

    const reveal = (): void => {
      const view = owner.defaultView;
      if (!view || !options.surface) return;
      const box = targetBox();
      if (!box) return;
      const chrome = root.closest('.nabi-toolbar');
      const chromeBox = chrome?.getBoundingClientRect();
      const viewport = visibleViewportRect(owner);
      const band = bandOf(chromeBox?.bottom ?? null, viewport);
      const delta = bandFix(box, band, viewport.bottom - viewport.top);
      if (delta !== 0) view.scrollBy({ top: delta, behavior: 'auto' });
    };

    const run = (command: string, args?: Readonly<Record<string, unknown>>): void => {
      if (unmounted) return;
      const active = owner.activeElement;
      const group = views.find((view) => active !== null && view.el.contains(active));
      const name = group ? active?.getAttribute('data-name') : null;
      const keepsFocus = compactKeepsFocus(nabi) || name != null;
      if (!keepsFocus) focusQuiet(options.surface);
      nabi.applyCommand(command, args ?? {});
      if (name != null && group) {
        const next = views.find((view) => view.w === group.w && view.node._id === group.node._id);
        focusQuiet(
          [...(next?.el.querySelectorAll<HTMLElement>('[data-name]') ?? [])].find(
            (control) => control.getAttribute('data-name') === name,
          ),
        );
      }
      if (!keepsFocus) reveal();
    };

    const ask = (anchor: HTMLElement, control: Extract<ContextControl, { kind: 'prompt' }>): void => {
      if (unmounted) return;
      const wasOpen = anchor.getAttribute('aria-expanded') === 'true';
      closeFloating();
      if (wasOpen) return;
      const group = views.find((view) => view.el.contains(anchor));
      const wing = group ? registry.wingOf(group.w) : null;
      const node = group?.node;
      panel = openPrompt(owner, {
        anchor,
        ...(control.submitOnOutside ? { submitOnOutside: true } : {}),
        restore: options.surface ?? null,
        translator: t,
        get okLabel() {
          return t.t('ok');
        },
        fields: control.fields.map((field) => ({
          name: field.name,
          get label() {
            return t.pick(field.label, `field.${wing?.w ?? ''}.${field.name}`);
          },
          ...(field.attr && node ? { value: String(node.a?.[field.attr] ?? '') } : {}),
          ...(field.optional ? { optional: true } : {}),
          ...(field.kind ? { kind: field.kind } : {}),
          ...(field.singleLine ? { singleLine: true } : {}),
          ...(field.validate ? { validate: field.validate } : {}),
        })),
        onClose: () => {
          panel = null;
        },
        onSubmit: (values) => run(control.command, values),
      });
    };

    const view = (src: string, alt?: string): void => {
      if (unmounted) return;
      lightbox?.close();
      lightbox = options.surface
        ? openLightbox({
            surface: options.surface,
            src,
            ...(alt ? { alt } : {}),
            translator: t,
          })
        : null;
    };

    const invalidate = (): void => {
      generation += 1;
      closeFloating();
      lightbox?.close();
      lightbox = null;
    };

    const build = (): void => {
      if (unmounted) return;
      invalidate();
      controlsCopy.clear();
      for (const view of views) view.el.remove();
      views = [];
      const doc = hostOf(nabi).doc();
      const sel = nabi.getSelection();
      const current = generation;
      const alive = (): boolean => !unmounted && current === generation;
      for (const group of contextGroupsAt(doc, sel, registry, hostOf(nabi).env)) {
        const drawn = drawGroup(owner, group, t, controlsCopy, {
          run: (command, args) => {
            if (alive()) run(command, args);
          },
          ask: (anchor, control) => {
            if (alive()) ask(anchor, control);
          },
          view: (src, alt) => {
            if (alive()) view(src, alt);
          },
        });
        if (drawn.buttons.length === 0 && drawn.el.childElementCount === 0) continue;
        root.append(drawn.el);
        views.push(drawn);
      }
      attributes.attribute('hidden', views.length === 0 ? '' : null);
      refreshCompactContext(nabi);
      const w = wanted;
      wanted = null;
      if (w !== null) openWanted(w);
    };

    const openWanted = (w: string): void => {
      const view = views.find((candidate) => candidate.w === w);
      const control = registry
        .wingOf(w)
        ?.context?.controls.find(
          (candidate): candidate is Extract<ContextControl, { kind: 'prompt' }> => candidate.kind === 'prompt',
        );
      const button = control
        ? view?.buttons.find((each) => each.getAttribute('data-name') === control.name)
        : undefined;
      if (button && control) ask(button, control);
    };

    const refresh = (): void => {
      if (unmounted) return;
      if (settle.busy()) {
        invalidate();
        pending = true;
        return;
      }
      pending = false;
      build();
    };

    const stopChange = nabi.onChange(refresh);
    lifecycle.add(stopChange);
    lifecycle.add(
      hostOf(nabi).bindContextRequest((w) => {
        if (unmounted) return;
        wanted = w;
        refresh();
      }),
    );
    const stopSettle = settle.onSettle(() => {
      if (unmounted) return;
      if (!pending) return;
      pending = false;
      build();
    });
    lifecycle.add(stopSettle);

    refresh();

    return {
      root,
      groups: () => (unmounted ? [] : views),
      buttons: () => (unmounted ? [] : views.flatMap((view) => view.buttons)),
      refresh,
      unmount() {
        if (unmounted) return;
        unmounted = true;
        lifecycle.dispose();
      },
    };
  } catch (error) {
    unmounted = true;
    lifecycle.dispose();
    baseline.restore();
    throw error;
  }
}

type Doors = Pick<Draw, 'run' | 'ask' | 'view'>;

function wordless(controls: readonly ContextControl[]): boolean {
  return controls.every(
    (control) =>
      control.kind === 'range' ||
      (control.kind === 'select' && control.values.every((choice) => choice.swatch !== undefined)),
  );
}

function drawGroup(
  owner: Document,
  group: ContextGroup,
  t: Translator,
  copy: Translations,
  doors: Doors,
): ContextGroupView {
  const { wing, node } = group;
  const el = make(owner, 'div', 'nabi-ctx-group', { 'data-wing': wing.w });
  const buttons: HTMLButtonElement[] = [];
  const controls = (wing.context?.controls ?? []).filter(
    (control) => !group.state?.hidden?.includes(control.name) && control.visible?.(node) !== false,
  );
  const title = wing.context?.title;
  const named = title !== undefined && wordless(controls);
  if (named && title) {
    const tag = make(owner, 'span', 'nabi-ctx-tag');
    copy.text(tag, () => t.pick(title, `wing.${wing.w}`));
    el.append(tag);
  }

  const draw: Draw = {
    owner,
    wing,
    node,
    value: stackValue(group.nodes, wing),
    ...(group.state?.values ? { values: group.state.values } : {}),
    t,
    copy,
    named,
    ...doors,
  };
  for (const control of controls) {
    const made = RENDERERS[control.kind](draw, control as never);
    el.append(...made.nodes);
    buttons.push(...made.buttons);
  }
  return { w: wing.w, el, buttons, node };
}

interface Made {
  readonly nodes: readonly Node[];
  readonly buttons: readonly HTMLButtonElement[];
}

const nameOf = (draw: Draw, control: ContextControl): string =>
  draw.t.pick(control.label, `ctx.${draw.wing.w}.${control.name}`);

const tipOf = (draw: Draw, control: ContextControl): string =>
  control.tip ? draw.t.pick(control.tip, `ctx.${draw.wing.w}.${control.name}`) : nameOf(draw, control);

function tagFor(draw: Draw, text: () => string): readonly Node[] {
  if (draw.named || text() === '') return [];
  const tag = make(draw.owner, 'span', 'nabi-ctx-tag');
  draw.copy.text(tag, text);
  return [tag];
}

type Renderer<K extends ContextControl['kind']> = (draw: Draw, control: Extract<ContextControl, { kind: K }>) => Made;

const drawButton: Renderer<'button'> = (draw, control) => {
  const button = iconButton(draw.owner, {
    name: control.name,
    label: tipOf(draw, control),
    iconKey: `context-${draw.wing.w}-${control.name}`,
    ...(control.icon ? { icon: control.icon } : control.svg ? { svg: control.svg } : { text: nameOf(draw, control) }),
    press: () => draw.run(control.command, control.args),
  });
  draw.copy.button(
    button,
    () => tipOf(draw, control),
    control.icon || control.svg ? undefined : () => nameOf(draw, control),
  );
  return { nodes: [button], buttons: [button] };
};

const drawToggle: Renderer<'toggle'> = (draw, control) => {
  const button = iconButton(draw.owner, {
    name: control.name,
    label: tipOf(draw, control),
    iconKey: `context-${draw.wing.w}-${control.name}`,
    ...(control.icon ? { icon: control.icon } : control.svg ? { svg: control.svg } : { text: nameOf(draw, control) }),
    press: () => draw.run(control.command, control.args),
  });
  setPressed(button, hasToken(draw.value, control.token));
  draw.copy.button(
    button,
    () => tipOf(draw, control),
    control.icon || control.svg ? undefined : () => nameOf(draw, control),
  );
  return { nodes: [button], buttons: [button] };
};

const drawSelect: Renderer<'select'> = (draw, control) => {
  const now =
    draw.values !== undefined && Object.prototype.hasOwnProperty.call(draw.values, control.name)
      ? draw.values?.[control.name]
      : controlValueOf(draw.node, draw.value, control.attr);
  const buttons: HTMLButtonElement[] = [];
  const nodes: Node[] = control.values.length > 1 ? [...tagFor(draw, () => nameOf(draw, control))] : [];
  for (const choice of control.values) {
    const text = draw.t.pick(choice.label, `value.${draw.wing.w}.${choice.value}`);
    const spoken = choice.tip ? draw.t.pick(choice.tip, `value.${draw.wing.w}.${choice.value}`) : text;
    const button = iconButton(draw.owner, {
      name: `${control.name}:${choice.value}`,
      label: spoken,
      iconKey: `context-${draw.wing.w}-${control.name}-${choice.value}`,
      ...(choice.swatch
        ? { swatch: choice.swatch }
        : choice.icon
          ? { icon: choice.icon }
          : choice.svg
            ? { svg: choice.svg }
            : { text }),
      press: () => draw.run(control.command, { [control.argKey]: choice.value }),
    });
    const label = (): string => draw.t.pick(choice.label, `value.${draw.wing.w}.${choice.value}`);
    draw.copy.button(
      button,
      () => (choice.tip ? draw.t.pick(choice.tip, `value.${draw.wing.w}.${choice.value}`) : label()),
      choice.swatch || choice.icon || choice.svg ? undefined : label,
    );
    button.setAttribute('data-value', String(choice.value));
    setPressed(button, choice.value === '' ? now === '' : hasToken(now, String(choice.value)));
    buttons.push(button);
    nodes.push(button);
  }
  return { nodes, buttons };
};

const drawText: Renderer<'text'> = (draw, control) => {
  const now =
    (control.initial ? control.initial(draw.node) : controlValueOf(draw.node, draw.value, control.attr)) ?? '';
  const label = nameOf(draw, control);
  const row = make(draw.owner, 'label', 'nabi-field');
  const tag = make(draw.owner, 'span');
  tag.textContent = label;
  const input = make(draw.owner, 'input', 'nabi-input', {
    type: 'text',
    'data-name': control.name,
    'aria-label': label,
    placeholder: control.placeholder
      ? draw.t.pick(control.placeholder, `ctx.${draw.wing.w}.${control.name}`)
      : undefined,
  }) as HTMLInputElement;
  input.value = now;
  draw.copy.text(tag, () => nameOf(draw, control));
  draw.copy.attribute(input, 'aria-label', () => nameOf(draw, control));
  if (control.placeholder)
    draw.copy.attribute(input, 'placeholder', () =>
      draw.t.pick(control.placeholder, `ctx.${draw.wing.w}.${control.name}`),
    );

  let sent: string | null = null;
  const commit = (): void => {
    const value = input.value.trim();
    if (value === now || value === sent) return;
    if (control.validate && !control.validate(value)) return;
    sent = value;
    draw.run(control.command, { [control.argKey]: value });
  };
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.isComposing) return;
      commit();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      input.value = now;
      input.blur();
    }
  });
  input.addEventListener('change', commit);
  row.append(tag, input);
  return { nodes: [row], buttons: [] };
};

const drawRange: Renderer<'range'> = (draw, control) => {
  const steps = control.values;
  if (steps.length === 0) return { nodes: [], buttons: [] };

  const nodes: Node[] = [...tagFor(draw, () => nameOf(draw, control))];

  const now = controlValueOf(draw.node, draw.value, control.attr);
  const declared = control.rest === undefined ? -1 : steps.findIndex((step) => String(step.value) === control.rest);
  const resting =
    declared >= 0
      ? declared
      : Math.max(
          steps.findIndex((step) => step.value === ''),
          0,
        );
  const at = steps.findIndex((step) => step.value !== '' && hasToken(now, String(step.value)));

  const slider = make(draw.owner, 'input', 'nabi-range', {
    type: 'range',
    min: '0',
    max: String(steps.length - 1),
    step: '1',
    'data-name': control.name,
    'aria-label': tipOf(draw, control),
  }) as HTMLInputElement;
  slider.value = String(at < 0 ? resting : at);

  const readout = control.readout ? make(draw.owner, 'span', 'nabi-ctx-readout') : null;

  const describe = (index: number): void => {
    const step = steps[index];
    if (!step) return;
    const text = draw.t.pick(step.label, `value.${draw.wing.w}.${step.value}`);
    slider.setAttribute('aria-valuetext', text);
    if (readout) readout.textContent = text;
  };
  draw.copy.attribute(slider, 'aria-label', () => tipOf(draw, control));
  draw.copy.add(() => describe(Number(slider.value)));

  slider.addEventListener('input', () => describe(Number(slider.value)));
  slider.addEventListener('change', () => {
    const step = steps[Number(slider.value)];
    if (!step) return;
    if (step.value === '') {
      if (now !== undefined && now !== '') draw.run(control.command, { [control.argKey]: now });
      return;
    }
    draw.run(control.command, { [control.argKey]: step.value });
  });
  slider.addEventListener('keydown', (event) => event.stopPropagation());

  nodes.push(slider);
  if (readout) nodes.push(readout);
  return { nodes, buttons: [] };
};

const drawPrompt: Renderer<'prompt'> = (draw, control) => {
  const label = tipOf(draw, control);
  const button = iconButton(draw.owner, {
    name: control.name,
    label,
    iconKey: `context-${draw.wing.w}-${control.name}`,
    ...(control.icon ? { icon: control.icon } : control.svg ? { svg: control.svg } : { text: nameOf(draw, control) }),
    press: () => draw.ask(button, control),
  });
  draw.copy.button(
    button,
    () => tipOf(draw, control),
    control.icon || control.svg ? undefined : () => nameOf(draw, control),
  );
  return { nodes: [button], buttons: [button] };
};

const drawLightbox: Renderer<'lightbox'> = (draw, control) => {
  const src = draw.node.a?.[control.src];
  if (typeof src !== 'string' || src === '') return { nodes: [], buttons: [] };
  const alt = control.alt === undefined ? undefined : draw.node.a?.[control.alt];
  const button = iconButton(draw.owner, {
    name: control.name,
    label: tipOf(draw, control),
    iconKey: `context-${draw.wing.w}-${control.name}`,
    ...(control.icon ? { icon: control.icon } : control.svg ? { svg: control.svg } : { text: nameOf(draw, control) }),
    press: () => draw.view(src, typeof alt === 'string' ? alt : undefined),
  });
  draw.copy.button(
    button,
    () => tipOf(draw, control),
    control.icon || control.svg ? undefined : () => nameOf(draw, control),
  );
  return { nodes: [button], buttons: [button] };
};

const RENDERERS: { [K in ContextControl['kind']]: Renderer<K> } = {
  button: drawButton,
  toggle: drawToggle,
  select: drawSelect,
  range: drawRange,
  text: drawText,
  prompt: drawPrompt,
  lightbox: drawLightbox,
};
