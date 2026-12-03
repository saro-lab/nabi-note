export interface UiHost {
  readonly owner: Document;
  readonly view: (Window & typeof globalThis) | null;
}

export function hostOf(el: Element): UiHost {
  const owner = el.ownerDocument;
  return { owner, view: owner.defaultView };
}

export function make(
  owner: Document,
  tag: string,
  className?: string,
  attrs?: Readonly<Record<string, string | undefined>>,
): HTMLElement {
  const el = owner.createElement(tag);
  if (className) el.className = className;
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value !== undefined) el.setAttribute(key, value);
  }
  return el;
}

export function focusQuiet(el: HTMLElement | null | undefined): void {
  if (el?.isConnected) el.focus({ preventScroll: true });
}

export function flag(el: Element, name: string, on: boolean): void {
  if (on) el.setAttribute(name, '');
  else el.removeAttribute(name);
}

export { iconSvg } from '../../wing/toolbar-html.js';
