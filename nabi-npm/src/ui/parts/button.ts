import type { CommandHand } from '../../editor/index.js';
import { make } from './dom.js';
import { iconHtml } from '../../style/icon.js';
import { isIos } from '../band.js';

export interface IconButtonSpec {
  readonly name: string;
  readonly svg?: string;
  readonly icon?: string;
  readonly iconKey?: string;
  readonly text?: string;
  readonly label: string;
  readonly className?: string;
  readonly strokeWidth?: number;
  readonly swatch?: string;
  readonly press: (by: CommandHand) => void;
}

export function iconButton(owner: Document, spec: IconButtonSpec): HTMLButtonElement {
  const classes = ['nabi-btn'];
  if (spec.swatch) classes.push('nabi-swatch');
  else if (!spec.svg && !spec.icon && spec.text) classes.push('nabi-word');
  if (spec.className) classes.push(spec.className);

  const button = make(owner, 'button', classes.join(' '), {
    type: 'button',
    'data-name': spec.name,
    'aria-label': spec.label,
    'data-nabi-tip': spec.label,
  }) as HTMLButtonElement;

  if (spec.swatch) button.style.setProperty('--nabi-swatch-color', spec.swatch);
  else if (spec.icon || spec.svg)
    button.innerHTML = iconHtml(spec.iconKey ?? spec.name, spec.icon, spec.svg, spec.strokeWidth);
  else button.textContent = spec.text ?? spec.label;

  wireIconButton(button, spec.press);
  return button;
}

export function wireIconButton(button: HTMLElement, press: (by: CommandHand) => void): () => void {
  const releaseMouse = suppressMousedownTap(button);
  let releaseTouch = (): void => {};
  const onClick = (event: MouseEvent): void => {
    event.preventDefault();
    press(event.detail === 0 ? 'keyboard' : 'pointer');
  };
  try {
    releaseTouch = wireTouchTap(button, press);
    button.addEventListener('click', onClick);
  } catch (error) {
    releaseTouch();
    releaseMouse();
    throw error;
  }
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    releaseTouch();
    releaseMouse();
    button.removeEventListener('click', onClick);
  };
}

function wireTouchTap(button: HTMLElement, press: (by: CommandHand) => void): () => void {
  const owner = button.ownerDocument;
  const navigator = owner.defaultView?.navigator;
  if (!navigator || !isIos(navigator.userAgent, navigator.platform ?? '', navigator.maxTouchPoints ?? 0))
    return () => {};

  let start: { id: number; x: number; y: number; time: number } | null = null;
  const clear = (): void => {
    start = null;
  };
  const onStart = (event: TouchEvent): void => {
    clear();
    if (event.touches.length !== 1 || button.matches(':disabled, [aria-disabled="true"]')) return;
    const touch = event.touches[0]!;
    start = { id: touch.identifier, x: touch.clientX, y: touch.clientY, time: event.timeStamp };
  };
  const matches = (touch: Touch): boolean =>
    start !== null &&
    touch.identifier === start.id &&
    Math.hypot(touch.clientX - start.x, touch.clientY - start.y) <= 10;
  const onMove = (event: TouchEvent): void => {
    if (event.touches.length !== 1 || !matches(event.touches[0]!)) clear();
  };
  const onEnd = (event: TouchEvent): void => {
    const touch = event.changedTouches[0];
    const valid =
      start !== null &&
      event.touches.length === 0 &&
      event.changedTouches.length === 1 &&
      touch !== undefined &&
      matches(touch) &&
      event.timeStamp - start.time < 500;
    clear();
    if (!valid || !touch || !event.cancelable || event.defaultPrevented || !button.isConnected) return;
    if (button.matches(':disabled, [aria-disabled="true"]')) return;
    const hit = owner.elementFromPoint(touch.clientX, touch.clientY);
    if (!hit || !button.contains(hit)) return;
    event.preventDefault();
    tap(button);
    press('pointer');
  };
  const release = (): void => {
    clear();
    button.removeEventListener('touchstart', onStart);
    button.removeEventListener('touchmove', onMove);
    button.removeEventListener('touchend', onEnd);
    button.removeEventListener('touchcancel', clear);
  };
  try {
    button.addEventListener('touchstart', onStart, { passive: true });
    button.addEventListener('touchmove', onMove, { passive: true });
    button.addEventListener('touchend', onEnd, { passive: false });
    button.addEventListener('touchcancel', clear);
  } catch (error) {
    release();
    throw error;
  }
  return release;
}

export function suppressMousedownTap(element: HTMLElement): () => void {
  const onMouseDown = (event: MouseEvent): void => {
    event.preventDefault();
    tap(element);
  };
  element.addEventListener('mousedown', onMouseDown);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    clearTap(element);
    element.removeEventListener('mousedown', onMouseDown);
  };
}

const TAP_CLASS = 'nabi-tap';
const TAP_MS = 260;
interface TapState {
  readonly done: () => void;
  readonly owner: Window & typeof globalThis;
  timer: number | null;
}
const tapStates = new WeakMap<HTMLElement, TapState>();

function clearTap(button: HTMLElement): void {
  const state = tapStates.get(button);
  if (!state) return;
  if (state.timer !== null) state.owner.clearTimeout(state.timer);
  button.removeEventListener('animationend', state.done);
  button.classList.remove(TAP_CLASS);
  tapStates.delete(button);
}

function tap(button: HTMLElement): void {
  clearTap(button);
  void button.offsetWidth;
  button.classList.add(TAP_CLASS);
  const owner = button.ownerDocument.defaultView;
  if (!owner) {
    button.classList.remove(TAP_CLASS);
    return;
  }
  const done = (): void => clearTap(button);
  const state: TapState = { done, owner, timer: null };
  tapStates.set(button, state);
  button.addEventListener('animationend', done, { once: true });
  state.timer = owner.setTimeout(done, TAP_MS);
}

export function setPressed(button: HTMLElement, on: boolean): void {
  button.classList.toggle('on', on);
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
}
