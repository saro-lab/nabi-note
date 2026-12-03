import type { LocaleInput } from '../locale/index.js';
import type { Registry, Wing, WingButton } from './index.js';
import { makeTranslator, type Translator } from '../locale/index.js';
import { iconHtml } from '../style/icon.js';

export const TOOLBAR_GROUPS: readonly string[] = [
  'heading',
  'font',
  'emphasis',
  'script',
  'color',
  'clear',
  'align',
  'list',
  'link',
  'media',
  'structure',
  'container',
  'file',
];

export function iconSvg(body: string, strokeWidth = 1.4): string {
  return (
    `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${strokeWidth}"` +
    ` stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
  );
}

export interface ToolbarSlot {
  readonly wing: Wing;
  readonly decl: WingButton;
  readonly name: string;
  readonly group: string;
  readonly label: string;
  readonly tip: string;
}

const KEY_LABELS: Readonly<Record<string, string>> = { Escape: 'Esc' };

function doubleKeyOf(wing: Wing, decl: WingButton): string | undefined {
  const action = decl.action;
  if (!action || action.kind !== 'command') return undefined;
  const found = Object.entries(wing.doubleKeys ?? {}).find(([, name]) => name === action.command);
  return found ? (KEY_LABELS[found[0]] ?? found[0]) : undefined;
}

export function toolbarSlots(
  registry: Registry,
  t: Translator,
  order: readonly string[] = TOOLBAR_GROUPS,
): readonly ToolbarSlot[] {
  const groups = new Map<string, ToolbarSlot[]>();
  for (const name of order) groups.set(name, []);
  for (const wing of registry.wings) {
    const decls = wing.buttons ?? (wing.button ? [wing.button] : []);
    for (const decl of decls) {
      const label = t.pick(decl.label, `wing.${wing.w}.${decl.name ?? ''}`);
      const twice = doubleKeyOf(wing, decl);
      const tip = decl.accelerator ? `${label} (Ctrl/Cmd+${decl.accelerator.slice(4).toUpperCase()})` : label;
      const slots = groups.get(decl.group) ?? [];
      slots.push({
        wing,
        decl,
        name: decl.name === undefined ? wing.w : `${wing.w}:${decl.name}`,
        group: decl.group,
        label,
        tip: twice ? t.t('twiceTail', { label: tip, key: twice }) : tip,
      });
      groups.set(decl.group, slots);
    }
  }
  return [...groups.values()].flat();
}

const esc = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function buttonHtml(slot: ToolbarSlot, quick = false): string {
  const { wing, decl } = slot;
  const classes = decl.icon || decl.svg ? 'nabi-btn' : 'nabi-btn nabi-word';
  const inner =
    decl.icon || decl.svg
      ? iconHtml(`toolbar-${slot.name}`, decl.icon, decl.svg, wing.place === 'mark' ? 1.6 : 1.4)
      : esc(slot.label);
  return (
    `<button class="${classes}" type="button" data-name="${esc(slot.name)}"` +
    (quick ? ' data-nabi-quick="true"' : '') +
    ` aria-label="${esc(slot.label)}" data-nabi-tip="${esc(slot.tip)}" data-wing="${esc(wing.w)}"` +
    `>${inner}</button>`
  );
}

export interface ToolbarHtmlOptions {
  readonly layout?: 'compact' | 'wrap';
  readonly quick?: readonly string[];
  readonly registry: Registry;
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
  readonly groups?: readonly string[];
}

export function renderToolbarHtml(options: ToolbarHtmlOptions): string {
  const t = options.translator ?? makeTranslator(options.locale);
  const order = options.groups ?? TOOLBAR_GROUPS;
  const slots = toolbarSlots(options.registry, t, order);
  const compact = options.layout !== 'wrap';
  const quick = options.quick ?? ['b', 'i', 'tc', 'fs'];
  const byGroup = new Map<string, string[]>();
  for (const name of order) byGroup.set(name, []);
  for (const slot of slots) {
    const list = byGroup.get(slot.group);
    if (list) list.push(buttonHtml(slot, compact && quick.includes(slot.name)));
    else byGroup.set(slot.group, [buttonHtml(slot, compact && quick.includes(slot.name))]);
  }
  let html = compact
    ? `<button type="button" class="nabi-btn nabi-compact-tools" data-name="tools" data-nabi-compact="true" aria-label="${esc(t.t('tools'))}" data-nabi-tip="${esc(t.t('twiceTail', { label: t.t('tools'), key: 'Shift' }))}" aria-expanded="false">☷</button>`
    : '';
  for (const [name, list] of byGroup) {
    html += `<div class="nabi-group" data-group="${esc(name)}">${list.join('')}</div>`;
  }
  return html;
}

export const PREVIEW_ICON =
  '<path d="M1.5 8s2.5-4 6.5-4 6.5 4 6.5 4-2.5 4-6.5 4-6.5-4-6.5-4Z"/><circle cx="8" cy="8" r="1.75"/>';
export const FULLSCREEN_ENTER_ICON = '<path d="M6 2.75H2.75V6M10 2.75h3.25V6M6 13.25H2.75V10M10 13.25h3.25V10"/>';
export const FULLSCREEN_EXIT_ICON = '<path d="M2.75 6H6V2.75M13.25 6H10V2.75M2.75 10H6v3.25M13.25 10H10v3.25"/>';

export interface ViewToolsVisibility {
  readonly showPreview?: boolean;
  readonly showFullscreen?: boolean;
}

export interface ViewToolsHtmlOptions extends ViewToolsVisibility {
  readonly locale?: LocaleInput;
  readonly translator?: Translator;
}

export function renderViewToolsHtml(options: ViewToolsHtmlOptions = {}): string {
  const showPreview = options.showPreview !== false;
  const showFullscreen = options.showFullscreen !== false;
  if (!showPreview && !showFullscreen) return '';
  const t = options.translator ?? makeTranslator(options.locale);
  const one = (name: string, label: string, icon: string): string =>
    `<button class="nabi-btn" type="button" data-name="${esc(name)}"` +
    ` aria-label="${esc(label)}" data-nabi-tip="${esc(label)}">${iconHtml(`view-${icon}`, icon)}</button>`;
  return (
    '<span class="nabi-tools">' +
    (showPreview ? one('preview', t.t('preview'), 'preview') : '') +
    (showFullscreen ? one('fullscreen', t.t('fullscreenEnter'), 'fullscreen-enter') : '') +
    '</span>'
  );
}
