import { make } from './dom.js';
import { suppressMousedownTap } from './button.js';
import { openPanel, type Panel, type PanelOptions } from './panel.js';
import { localeDirection, type Translator } from '../../locale/index.js';
import { Translations } from './translation.js';

export interface PromptField {
  readonly name: string;
  readonly label: string;
  readonly value?: string;
  readonly placeholder?: string;
  readonly optional?: boolean;
  readonly kind?: 'text' | 'url' | 'textarea';
  readonly singleLine?: boolean;
  readonly validate?: (value: string) => boolean;
}

export interface PromptOptions extends PanelOptions {
  readonly translator?: Translator;
  readonly fields: readonly PromptField[];
  readonly okLabel: string;
  readonly submitOnOutside?: boolean;
  readonly validate?: (values: Readonly<Record<string, string>>) => boolean;
  readonly onSubmit: (values: Readonly<Record<string, string>>) => void;
}

export function promptValid(fields: readonly PromptField[], values: Readonly<Record<string, string>>): boolean {
  for (const field of fields) {
    const value = (values[field.name] ?? '').trim();
    if (value === '') {
      if (!field.optional) return false;
      continue;
    }
    if (field.validate && !field.validate(value)) return false;
  }
  return true;
}

export function openPrompt(owner: Document, options: PromptOptions): Panel {
  const copy = options.translator ? new Translations(options.translator) : null;
  let cleanup = (): void => {};
  let submit = (): void => {};
  const panel = openPanel(owner, {
    ...options,
    className: options.fields.some((field) => field.kind === 'textarea')
      ? 'nabi-prompt nabi-prompt-wide'
      : 'nabi-prompt',
    modal: false,
    restore: options.restore ?? options.anchor,
    onClose: () => {
      copy?.dispose();
      cleanup();
      options.onClose?.();
    },
    ...(options.submitOnOutside
      ? {
          onOutside: () => {
            submit();
            options.onOutside?.();
          },
        }
      : {}),
  });
  panel.root.setAttribute('role', 'dialog');
  const inputs: (HTMLInputElement | HTMLTextAreaElement)[] = [];
  const close = (): void => panel.close();

  try {
    for (const field of options.fields) {
      const input = make(owner, field.kind === 'textarea' ? 'textarea' : 'input', 'nabi-input', {
        ...(field.kind === 'textarea' ? { rows: '4' } : { type: field.kind ?? 'text' }),
        placeholder: field.placeholder ?? field.label,
        'aria-label': field.label,
        'data-name': field.name,
      }) as HTMLInputElement | HTMLTextAreaElement;
      input.value = field.value ?? '';
      copy?.attribute(input, 'placeholder', () => field.placeholder ?? field.label);
      copy?.attribute(input, 'aria-label', () => field.label);
      panel.root.append(input);
      inputs.push(input);
    }

    const ok = options.submitOnOutside
      ? null
      : (make(owner, 'button', 'nabi-btn nabi-go', {
          type: 'button',
          'aria-label': options.okLabel,
        }) as HTMLButtonElement);
    if (ok) {
      ok.textContent = options.okLabel;
      copy?.text(ok, () => options.okLabel);
      copy?.attribute(ok, 'aria-label', () => options.okLabel);
      panel.root.append(ok);
    }
    if (copy && options.translator) {
      const t = options.translator;
      copy.attribute(panel.root, 'dir', () => localeDirection(t.locale));
      copy.attribute(
        panel.root,
        'aria-label',
        () =>
          options.fields
            .map((field) => field.label.trim())
            .filter(Boolean)
            .join(', ') || options.okLabel,
      );
    }

    const read = (): Record<string, string> => {
      const values: Record<string, string> = {};
      options.fields.forEach((field, i) => {
        values[field.name] = inputs[i]?.value.trim() ?? '';
      });
      return values;
    };

    const good = (values: Readonly<Record<string, string>>): boolean =>
      promptValid(options.fields, values) && (options.validate?.(values) ?? true);

    const sync = (): void => {
      options.fields.forEach((field, i) => {
        const input = inputs[i];
        if (!input || !field.singleLine) return;
        const clean = (value: string): string => value.replace(/\r\n?|[\n\u2028\u2029]/g, ' ');
        const value = clean(input.value);
        if (value === input.value) return;
        const start = clean(input.value.slice(0, input.selectionStart ?? 0)).length;
        const end = clean(input.value.slice(0, input.selectionEnd ?? 0)).length;
        input.value = value;
        input.setSelectionRange(start, end);
      });
      const values = read();
      const valid = good(values);
      if (ok) ok.disabled = !valid;
    };

    submit = (): void => {
      const values = read();
      if (!good(values)) return;
      close();
      options.onSubmit(values);
    };

    const keydown =
      (control: HTMLElement) =>
      (event: KeyboardEvent): void => {
        event.stopPropagation();
        if (event.key === 'Tab') {
          const controls = [...inputs, ...(ok && !ok.disabled ? [ok] : [])];
          if (controls.length < 2) return;
          event.preventDefault();
          const at = controls.indexOf(control as HTMLInputElement & HTMLButtonElement);
          const next = (at + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
          controls[next]?.focus();
          return;
        }
        if (event.isComposing || event.keyCode === 229) return;
        if (
          event.key === 'Enter' &&
          (control.tagName !== 'TEXTAREA' ||
            !event.shiftKey ||
            options.fields[inputs.indexOf(control as HTMLTextAreaElement)]?.singleLine)
        ) {
          event.preventDefault();
          submit();
        }
      };
    const keys = new Map<HTMLElement, (event: KeyboardEvent) => void>();
    for (const input of inputs) {
      input.addEventListener('input', sync);
      const onKey = keydown(input);
      keys.set(input, onKey);
      input.addEventListener('keydown', onKey as EventListener);
    }
    const releaseMouse = ok ? suppressMousedownTap(ok) : (): void => {};
    if (ok) {
      ok.addEventListener('click', submit);
      const onOkKey = keydown(ok);
      keys.set(ok, onOkKey);
      ok.addEventListener('keydown', onOkKey);
    }
    cleanup = () => {
      releaseMouse();
      ok?.removeEventListener('click', submit);
      if (ok) ok.removeEventListener('keydown', keys.get(ok) as EventListener);
      for (const input of inputs) {
        input.removeEventListener('input', sync);
        input.removeEventListener('keydown', keys.get(input) as EventListener);
      }
    };

    try {
      sync();
    } catch (error) {
      panel.close();
      throw error;
    }
    panel.reposition();
    if (!panel.root.hasAttribute('dir')) {
      const inherited =
        owner.defaultView?.getComputedStyle(options.anchor).direction ?? options.anchor.getAttribute('dir') ?? 'ltr';
      panel.root.setAttribute('dir', inherited === 'rtl' ? 'rtl' : 'ltr');
    }
    if (!panel.root.hasAttribute('aria-label') && !panel.root.hasAttribute('aria-labelledby')) {
      const name =
        options.fields
          .map((field) => field.label.trim())
          .filter(Boolean)
          .join(', ') || options.okLabel;
      panel.root.setAttribute('aria-label', name);
    }
    (inputs[0] ?? ok ?? panel.root).focus();
    return panel;
  } catch (error) {
    try {
      close();
    } catch {}
    throw error;
  }
}
