import { ICON_CSS } from './icon-css.js';
import {
  MOTION_FAST_MS,
  MOTION_PRESS_MS,
  MOTION_PROGRESS_MS,
  MOTION_TOAST_MS,
  Z_DIALOG,
  Z_OVERLAY,
  Z_STICKY,
} from './tokens.js';

export interface SheetSource {
  readonly wings: readonly { readonly styles?: string }[];
}

export function sheetKey(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = (((hash << 5) + hash) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

export function collectSheets(source: SheetSource, core: string = CORE_CSS): readonly string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (text: string | undefined): void => {
    const sheet = text?.trim();
    if (!sheet || seen.has(sheet)) return;
    seen.add(sheet);
    out.push(sheet);
  };
  add(core);
  for (const wing of source.wings) add(wing.styles);
  return out;
}

export const CORE_CSS = `${ICON_CSS}

.nabi-outline {
  position: fixed; z-index: var(--nabi-outline-z, 1100); box-sizing: border-box;
  display: flex; flex-direction: column; width: var(--nabi-outline-width, 20rem);
  max-height: min(var(--nabi-outline-height, 26rem), var(--nabi-outline-available-height, 80dvh));
  padding: .375rem; border: 1px solid var(--nabi-line, #e2e2e8);
  border-radius: var(--nabi-outline-radius, .75rem); background: var(--nabi-bg, #fff);
  color: var(--nabi-fg, #1b1b1f); box-shadow: var(--nabi-shadow, 0 8px 24px #10182820);
  font: 400 .875rem/1.5 var(--nabi-font, var(--nabi-font-fallback, sans-serif));
  text-align: start;
  opacity: 0; transform: var(--nabi-outline-enter, translateY(.5rem));
  transition: opacity var(--nabi-outline-duration, 150ms), transform var(--nabi-outline-duration, 150ms);
}
.nabi-outline, .nabi-outline * {
  -webkit-user-select: none; user-select: none; -webkit-user-drag: none;
  -webkit-touch-callout: none; touch-action: none;
}
.nabi-outline[data-state="open"] { opacity: 1; transform: translateY(0); }
.nabi-outline[data-state="closing"] { transform: var(--nabi-outline-exit, translateY(.5rem)); pointer-events: none; }
.nabi-outline[hidden], .nabi-outline [hidden] { display: none !important; }
.nabi-outline-list {
  flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain;
  list-style: none; margin: 0; padding: 0; scrollbar-width: thin;
}
.nabi-outline-list > li { margin: 0; padding: 0; list-style: none; }
.nabi-outline-item, .nabi-outline-edge {
  box-sizing: border-box; appearance: none; display: flex; align-items: baseline;
  width: 100%; margin: 0; padding: .5rem .625rem; border: 0; border-radius: .375rem;
  background: transparent; color: inherit; font: inherit; text-align: start; cursor: pointer;
}
.nabi-outline-item { gap: .5rem; }
.nabi-outline-item bdi { overflow-wrap: anywhere; }
.nabi-outline-item[data-level="2"] { padding-inline-start: 2rem; color: var(--nabi-muted, #6b6b76); }
.nabi-outline-item:hover, .nabi-outline-edge:hover { background: var(--nabi-soft, #0000000b); }
.nabi-outline-item[aria-current="location"] { background: var(--nabi-soft, #0000000b); color: var(--nabi-accent, #3b6fe0); }
.nabi-outline :focus-visible { outline: 2px solid var(--nabi-accent, #3b6fe0); outline-offset: -2px; }
.nabi-outline-number { flex: none; font-variant-numeric: tabular-nums; }
.nabi-outline-edge { flex: none; justify-content: center; padding: .25rem; min-height: 2rem; }
.nabi-outline-edge[aria-disabled="true"] { opacity: .3; cursor: default; }
@media (prefers-reduced-motion: reduce) { .nabi-outline { transition: none; } }

:is(.nabi, .nabi-scrim, .nabi-content:where(:not(.nabi *))) {
  color-scheme: light;

  --nabi-fg: #1b1b1f; --nabi-bg: #fff; --nabi-muted: #6b6b76; --nabi-line: #e2e2e8;
  --nabi-accent: #3b6fe0; --nabi-on-accent: #fff; --nabi-soft: rgb(0 0 0 / 4.5%);
  --nabi-danger: #d93b3b; --nabi-on-danger: #fff;
  --nabi-placeholder-color-fallback: #6b6b76aa;

  --nabi-radius: 6px; --nabi-radius-sm: 4px; --nabi-radius-xs: 3px;
  --nabi-layer-radius: .25rem;
  --nabi-grid-cell: 1.125rem;
  --nabi-control-size: 2rem;
  --nabi-touch-control-size: 2.75rem;
  --nabi-motion-press: ${MOTION_PRESS_MS}ms;
  --nabi-motion-fast: ${MOTION_FAST_MS}ms;
  --nabi-motion-progress: ${MOTION_PROGRESS_MS}ms;
  --nabi-motion-toast: ${MOTION_TOAST_MS}ms;
  --nabi-shadow: 0 8px 24px rgb(16 24 40 / 12%);
  --nabi-scrim: rgb(12 14 18 / 72%);
  --nabi-z-sticky: ${Z_STICKY};
  --nabi-z-overlay: ${Z_OVERLAY};
  --nabi-z-dialog: ${Z_DIALOG};

  --nabi-font-fallback:
    system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial,
    "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Noto Sans",
    sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji";
  --nabi-font-serif-fallback:
    Georgia, Cambria, "Times New Roman", Times,
    "Nanum Myeongjo", "Noto Serif KR", AppleMyungjo, Batang,
    serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji";
  --nabi-font-mono-fallback:
    ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas,
    "Liberation Mono", "Roboto Mono", "Noto Sans Mono",
    monospace, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR",
    "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji";
  --nabi-font-cursive-fallback:
    "Segoe Script", "Bradley Hand", "Snell Roundhand", "Apple Chancery",
    Gungsuh, "Noto Sans KR", cursive;
  --nabi-typeface-base: var(--nabi-font, var(--nabi-font-fallback));

  --nabi-hl-yellow: rgb(250 204 21 / 45%);
  --nabi-hl-green: rgb(74 222 128 / 45%);
  --nabi-hl-cyan: rgb(56 189 248 / 45%);
  --nabi-hl-pink: rgb(244 114 182 / 45%);
  --nabi-hl-purple: rgb(192 132 252 / 45%);
  --nabi-hl-orange: rgb(251 146 60 / 45%);
  --nabi-cell-yellow: rgb(250 204 21 / 14%);
  --nabi-cell-green: rgb(74 222 128 / 14%);
  --nabi-cell-cyan: rgb(56 189 248 / 14%);
  --nabi-cell-pink: rgb(244 114 182 / 14%);
  --nabi-cell-purple: rgb(192 132 252 / 14%);
  --nabi-cell-orange: rgb(251 146 60 / 14%);
  --nabi-tc-green: #009e73;
  --nabi-tc-coral: #e05638;
  --nabi-tc-violet: #8b5cf6;
  --nabi-tc-amber: #d97706;
  --nabi-tc-blue: #0284c7;
}

:where(html, body).dark :is(.nabi, .nabi-scrim, .nabi-content:where(:not(.nabi *))):not([data-nabi-theme="light"]),
:is(.nabi, .nabi-scrim)[data-nabi-theme="dark"] {
  color-scheme: dark;
  --nabi-fg: #e8e8ee; --nabi-bg: #16161a; --nabi-muted: #9a9aa6; --nabi-line: #2e2e36;
  --nabi-accent: #7ea2ff; --nabi-on-accent: #16161a; --nabi-soft: rgb(255 255 255 / 7%);
  --nabi-danger: #f0616a; --nabi-on-danger: #1a0d0f;
  --nabi-placeholder-color-fallback: #9a9aa6aa;
  --nabi-shadow: 0 8px 24px rgb(0 0 0 / 50%);
  --nabi-scrim: rgb(0 0 0 / 78%);
  --nabi-hl-yellow: rgb(250 204 21 / 35%);
  --nabi-hl-green: rgb(74 222 128 / 35%);
  --nabi-hl-cyan: rgb(56 189 248 / 35%);
  --nabi-hl-pink: rgb(244 114 182 / 35%);
  --nabi-hl-purple: rgb(192 132 252 / 35%);
  --nabi-hl-orange: rgb(251 146 60 / 35%);
  --nabi-cell-yellow: rgb(245 214 115 / 20%);
  --nabi-cell-green: rgb(155 213 148 / 20%);
  --nabi-cell-cyan: rgb(146 201 232 / 20%);
  --nabi-cell-pink: rgb(230 170 203 / 20%);
  --nabi-cell-purple: rgb(194 177 230 / 20%);
  --nabi-cell-orange: rgb(229 180 140 / 20%);
}
:where(html, body).light :is(.nabi, .nabi-scrim, .nabi-content:where(:not(.nabi *))):not([data-nabi-theme="dark"]),
:is(.nabi, .nabi-scrim)[data-nabi-theme="light"] {
  color-scheme: light;
  --nabi-fg: #1b1b1f; --nabi-bg: #fff; --nabi-muted: #6b6b76; --nabi-line: #e2e2e8;
  --nabi-accent: #3b6fe0; --nabi-on-accent: #fff; --nabi-soft: rgb(0 0 0 / 4.5%);
  --nabi-danger: #d93b3b; --nabi-on-danger: #fff;
  --nabi-placeholder-color-fallback: #6b6b76aa;
  --nabi-shadow: 0 8px 24px rgb(16 24 40 / 12%);
  --nabi-scrim: rgb(12 14 18 / 72%);
  --nabi-hl-yellow: rgb(250 204 21 / 45%);
  --nabi-hl-green: rgb(74 222 128 / 45%);
  --nabi-hl-cyan: rgb(56 189 248 / 45%);
  --nabi-hl-pink: rgb(244 114 182 / 45%);
  --nabi-hl-purple: rgb(192 132 252 / 45%);
  --nabi-hl-orange: rgb(251 146 60 / 45%);
  --nabi-cell-yellow: rgb(250 204 21 / 14%);
  --nabi-cell-green: rgb(74 222 128 / 14%);
  --nabi-cell-cyan: rgb(56 189 248 / 14%);
  --nabi-cell-pink: rgb(244 114 182 / 14%);
  --nabi-cell-purple: rgb(192 132 252 / 14%);
  --nabi-cell-orange: rgb(251 146 60 / 14%);
}

.nabi {
  color: var(--nabi-fg); background: transparent; font-family: var(--nabi-typeface-base);
  position: relative;
  display: flex; flex-direction: column; min-height: 0;
}

.nabi-toolbar, .nabi-toolbar-row, .nabi-context, .nabi-tools,
.nabi-panel, .nabi-toolbox, .nabi-toast,
.nabi-card:not(.nabi-preview):not(.nabi-content), .nabi-content nabi-upload {
  font-family: var(--nabi-font, var(--nabi-font-fallback, sans-serif));
}

.nabi-toolbar {
  position: sticky; z-index: var(--nabi-z-sticky);
  inset-block-start: calc(var(--nabi-sticky-top, 0px) + var(--nabi-keyboard-top, 0px));
  background: var(--nabi-bg);
  padding-block: .25rem;
}
.nabi-toolbar:has(.nabi-context:not([hidden])) { padding-block-end: 0; }
.nabi-toolbar-row { padding: 0 .375rem; position: relative; }
.nabi-toolbar-row::after { content: ""; display: block; clear: both; }
.nabi-tools {
  float: inline-end; display: inline-flex; gap: .125rem; margin-inline-start: .75rem;
  position: relative; z-index: 1;
  padding-block: .1875rem;
}
.nabi-group {
  display: inline-flex; vertical-align: middle; flex-wrap: wrap; align-items: center;
  gap: .125rem; padding: .1875rem; border-radius: var(--nabi-radius-sm);
  margin-inline-end: .75rem; min-inline-size: 0; position: relative;
}
.nabi-group[hidden] { display: none; }
.nabi-group:not([hidden]):not(:empty) ~ .nabi-group:not([hidden]):not(:empty)::before,
.nabi-ctx-group:not([hidden]):not(:empty) ~ .nabi-ctx-group:not([hidden]):not(:empty)::before,
.nabi-toolbox-group + .nabi-toolbox-group::before {
  content: ""; position: absolute; inset-inline-start: -.375rem; inset-block-start: 50%;
  block-size: 1rem; border-inline-start: 1px solid var(--nabi-line);
  transform: translateY(-50%); pointer-events: none;
}
.nabi-strip { display: contents; }

.nabi-btn {
  appearance: none; border: 0; background: transparent; color: inherit; cursor: pointer;
  block-size: 1.875rem; min-inline-size: 1.875rem; padding: 0; font: inherit; font-size: .8125rem;
  border-radius: calc(var(--nabi-radius-sm) - .1875rem);
  display: inline-flex; align-items: center; justify-content: center; position: relative;
}
.nabi-btn:hover { color: var(--nabi-accent); }
@keyframes nabi-tap {
  0% { transform: translateY(0); }
  45% { transform: translateY(2px); }
  100% { transform: translateY(0); }
}
.nabi-tap { animation: nabi-tap 220ms ease-out; }
@media (prefers-reduced-motion: reduce) {
  @keyframes nabi-tap {
    0% { transform: translateY(0); }
    45% { transform: translateY(1px); }
    100% { transform: translateY(0); }
  }
}
.nabi-btn.on, .nabi-btn.on:hover {
  color: var(--nabi-accent); background: color-mix(in srgb, var(--nabi-accent) 12%, var(--nabi-bg));
  box-shadow: none;
}
.nabi-btn:focus-visible, .nabi-btn.on:focus-visible {
  outline: none; background: color-mix(in srgb, var(--nabi-accent) 20%, var(--nabi-bg));
}
.nabi-btn[hidden] { display: none; }
.nabi-group[hidden] { display: none; }
.nabi-btn:disabled { opacity: .4; cursor: default; }
.nabi-btn:active:not(:disabled), .nabi-close:active, .nabi-input:active,
.nabi-choose-row:active, .nabi-save-row:active {
  transform: translateY(2px); transition: transform var(--nabi-motion-press) ease-out;
}
.nabi-btn svg { inline-size: 1rem; block-size: 1rem; }
.nabi-btn.nabi-word { inline-size: auto; padding: 0 .5rem; }
.nabi-swatch {
  inline-size: 1.75rem; block-size: 1.75rem; min-inline-size: 1.75rem;
  border: 0; border-radius: calc(.25rem + var(--nabi-radius-xs));
}
.nabi-swatch::before {
  content: ""; position: absolute; inset-block-start: 50%; left: 50%; transform: translate(-50%, -50%);
  inline-size: 1.25rem; block-size: 1.25rem; box-sizing: border-box;
  background: var(--nabi-swatch-color); border-radius: var(--nabi-radius-xs);
  border: 1px solid color-mix(in srgb, var(--nabi-line) 70%, transparent);
  pointer-events: none;
}
.nabi-swatch:not(.on):hover::before { border-color: var(--nabi-muted); }
.nabi-ctx-group:has(.nabi-swatch) { gap: 5px; }

[data-nabi-tip]:hover::after {
  content: attr(data-nabi-tip); position: absolute; inset-block-start: 100%; left: 50%;
  transform: translate(-50%, 4px); background: var(--nabi-fg); color: var(--nabi-bg);
  font-size: 11px; line-height: 1.6; padding: 2px 6px; border-radius: 4px; white-space: nowrap;
  pointer-events: none; z-index: 2;
  font-family: var(--nabi-font, var(--nabi-font-fallback, sans-serif));
}
[data-nabi-tip][aria-expanded="true"]::after { content: none; }
[data-nabi-tooltips] [data-nabi-tip]:hover::after { content: none !important; }
.nabi-tooltip {
  position: fixed; box-sizing: border-box; inline-size: max-content; max-inline-size: calc(100vw - 16px);
  padding: 2px 6px; border-radius: 4px; background: var(--nabi-fg); color: var(--nabi-bg);
  font-size: 11px; line-height: 1.6; white-space: normal; overflow-wrap: anywhere; pointer-events: none;
  font-family: var(--nabi-font, var(--nabi-font-fallback, sans-serif));
}

.nabi-panel {
  position: absolute; z-index: calc(var(--nabi-z-sticky) + 5); background: var(--nabi-bg);
  border: 1px solid var(--nabi-line); border-radius: 0; padding: .375rem;
  box-shadow: var(--nabi-shadow);
  outline: none;
  inline-size: max-content; max-inline-size: min(92vw, 30rem);
}
.nabi-grid { display: grid; grid-template-columns: repeat(8, var(--nabi-grid-cell)); gap: .1875rem; }
.nabi-cell {
  inline-size: var(--nabi-grid-cell); block-size: var(--nabi-grid-cell); box-sizing: border-box;
  padding: 0; border: 1px solid var(--nabi-line); border-radius: 0;
  background: transparent; cursor: pointer;
}
.nabi-cell.on {
  border-color: transparent;
  background: color-mix(in srgb, var(--nabi-accent) 32%, var(--nabi-bg));
}
.nabi-readout {
  margin-block-start: .5rem; text-align: center; color: var(--nabi-muted);
  font-size: .75rem; font-variant-numeric: tabular-nums;
}
.nabi-menu { display: flex; flex-wrap: wrap; gap: 2px; max-inline-size: 200px; }
.nabi-prompt { display: flex; align-items: center; gap: .375rem; }
.nabi-menu { gap: .1875rem; }
.nabi-prompt .nabi-input { inline-size: 16rem; }
.nabi-go {
  flex: none; inline-size: auto; min-inline-size: 0; box-sizing: border-box;
  block-size: 1.75rem; padding: 0 .625rem; font: inherit; font-size: .8125rem; white-space: nowrap;
  background: var(--nabi-bg); color: var(--nabi-accent);
  border: 1px solid var(--nabi-accent); border-radius: 0;
}
.nabi-go:hover:not(:disabled) { background: color-mix(in srgb, var(--nabi-accent) 12%, transparent); }
.nabi-go:disabled {
  opacity: 1; cursor: default;
  color: var(--nabi-muted); border-color: var(--nabi-line); background: var(--nabi-bg);
}
.nabi-field { display: flex; align-items: center; gap: 6px; }
.nabi-field > span { font-size: 11px; color: var(--nabi-muted); min-inline-size: 44px; }

.nabi-panel.nabi-narrow:not(.nabi-custom-panel-inline):not(.nabi-prompt-wide),
.nabi-narrow .nabi-panel:not(.nabi-custom-panel-inline):not(.nabi-prompt-wide) {
  position: fixed !important;
  inset-inline: 5vw !important;
  inset-block-start: var(--nabi-panel-mid, 50%) !important;
  transform: translateY(-50%);
  inline-size: auto; max-inline-size: 30rem; margin-inline: auto;
  max-block-size: 90vh;
  max-block-size: var(--nabi-panel-room, 90dvh);
  overflow: auto;
  box-shadow: var(--nabi-shadow);
}
.nabi-menu.nabi-narrow, .nabi-narrow .nabi-menu { max-inline-size: 100%; }
.nabi-panel.nabi-narrow:has(> .nabi-grid), .nabi-narrow .nabi-panel:has(> .nabi-grid) { inline-size: fit-content !important; margin-inline: auto; }
.nabi-prompt.nabi-narrow, .nabi-narrow .nabi-prompt { flex-wrap: wrap; }
.nabi-prompt.nabi-narrow .nabi-input, .nabi-narrow .nabi-prompt .nabi-input { inline-size: auto; flex: 1 1 8rem; }
.nabi-input {
  flex: 1 1 auto; min-inline-size: 0; box-sizing: border-box;
  block-size: 1.75rem; font: inherit; font-size: .8125rem; padding: 0 .5rem; color: inherit;
  background: var(--nabi-bg); border: 1px solid var(--nabi-line); border-radius: 0;
}
.nabi-input:focus, .nabi-input:focus-visible {
  outline: none; background: color-mix(in srgb, var(--nabi-accent) 12%, var(--nabi-bg));
}
.nabi-actions { display: flex; justify-content: flex-end; gap: 4px; }

.nabi-context {
  display: flex; flex-wrap: wrap; align-items: center;
  gap: 0 .75rem; padding: 0 .375rem; min-block-size: var(--nabi-control-size);
  background: var(--nabi-soft);
}
.nabi-context[hidden] { display: none; }
.nabi-ctx-group {
  display: flex; flex-wrap: wrap; align-items: center; gap: .1875rem;
  min-inline-size: 0; position: relative;
}
.nabi-ctx-tag {
  font-size: .75rem; opacity: .62; white-space: nowrap;
  margin-inline-end: .125rem; user-select: none;
}
.nabi-toolbar .nabi-btn, .nabi-toolbar-row .nabi-btn, .nabi-context .nabi-btn { block-size: 2rem; min-inline-size: 2rem; }
.nabi-toolbar .nabi-icon, .nabi-toolbar-row .nabi-icon, .nabi-context .nabi-icon,
.nabi-toolbar .nabi-btn > svg, .nabi-toolbar-row .nabi-btn > svg, .nabi-context .nabi-btn > svg { inline-size: .875rem; block-size: .875rem; }

@media (pointer: coarse) {
  .nabi-context { gap: .25rem .75rem; }
  .nabi-ctx-group { min-block-size: var(--nabi-control-size); gap: .25rem .1875rem; }
  .nabi-context .nabi-btn { block-size: 2rem; min-inline-size: 2rem; }
  .nabi-context .nabi-range { block-size: 1.75rem; }
  .nabi-input { font-size: var(--nabi-touch-font-size, 16px); }
}

.nabi-context.nabi-narrow { gap: .25rem .75rem; }
.nabi-narrow .nabi-ctx-group { min-block-size: var(--nabi-control-size); gap: .25rem .1875rem; }
.nabi-context.nabi-narrow .nabi-btn { block-size: 2rem; min-inline-size: 2rem; }
.nabi-context .nabi-range, .nabi-context.nabi-narrow .nabi-range { block-size: 1.75rem; }
.nabi-narrow .nabi-input { font-size: var(--nabi-touch-font-size, 16px); }

.nabi-toolbar-row.nabi-narrow .nabi-strip {
  display: flex; flex-wrap: nowrap; align-items: center;
  overflow-x: auto; scrollbar-width: none;
  background:
    linear-gradient(to right, var(--nabi-bg) 1rem, transparent) left / 2rem 100%,
    linear-gradient(to left, var(--nabi-bg) 1rem, transparent) right / 2rem 100%,
    radial-gradient(farthest-side at 0 50%, color-mix(in srgb, var(--nabi-fg) 20%, transparent), transparent) left / .5rem 100%,
    radial-gradient(farthest-side at 100% 50%, color-mix(in srgb, var(--nabi-fg) 20%, transparent), transparent) right / .5rem 100%;
  background-repeat: no-repeat;
  background-attachment: local, local, scroll, scroll;
}
.nabi-toolbar-row.nabi-narrow .nabi-strip::-webkit-scrollbar { display: none; }
.nabi-toolbar-row.nabi-narrow,
.nabi-toolbar-row:has(> .nabi-toolbar-row.nabi-narrow) { padding-inline-start: 0; }
.nabi-toolbar-row.nabi-narrow .nabi-strip { padding-inline-start: .375rem; }
.nabi-context.nabi-narrow {
  flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none;
  background:
    linear-gradient(to right, var(--nabi-soft) 1rem, transparent) left / 2rem 100%,
    linear-gradient(to right, var(--nabi-bg) 1rem, transparent) left / 2rem 100%,
    linear-gradient(to left, var(--nabi-soft) 1rem, transparent) right / 2rem 100%,
    linear-gradient(to left, var(--nabi-bg) 1rem, transparent) right / 2rem 100%,
    radial-gradient(farthest-side at 0 50%, color-mix(in srgb, var(--nabi-fg) 20%, transparent), transparent) left / .5rem 100%,
    radial-gradient(farthest-side at 100% 50%, color-mix(in srgb, var(--nabi-fg) 20%, transparent), transparent) right / .5rem 100%,
    var(--nabi-soft);
  background-repeat: no-repeat;
  background-attachment: local, local, local, local, scroll, scroll, scroll;
}
.nabi-context.nabi-narrow::-webkit-scrollbar { display: none; }
.nabi-narrow .nabi-group, .nabi-narrow .nabi-ctx-group { flex: none; flex-wrap: nowrap; }
.nabi-toolbar-row.nabi-narrow .nabi-strip [data-nabi-tip]:hover::after,
.nabi-context.nabi-narrow [data-nabi-tip]:hover::after { content: none; }

.nabi-range {
  inline-size: 6.5rem; margin: 0 .125rem; accent-color: var(--nabi-accent);
  cursor: pointer; vertical-align: middle;
}
.nabi-range:focus-visible {
  outline: none; border-radius: var(--nabi-radius-xs);
  background: color-mix(in srgb, var(--nabi-accent) 20%, var(--nabi-bg));
}
.nabi-ctx-readout {
  font-size: .75rem; opacity: .62; min-inline-size: 3.5rem;
  font-variant-numeric: tabular-nums; white-space: nowrap;
}

.nabi-toolbar.nabi-compact, .nabi-compact-row,
.nabi-toolbar:has([data-nabi-compact]) { padding: 0; }
.nabi-toolbar.nabi-compact { position: sticky; }
.nabi-compact-row { position: relative; min-inline-size: 0; min-block-size: 2.25rem; }
.nabi-compact-row::after { display: none; }
.nabi-compact .nabi-tools { display: none !important; }
.nabi-compact [hidden], .nabi-compact-row [hidden],
.nabi-compact-row .nabi-strip[hidden] { display: none !important; }
.nabi-compact-bar {
  display: flex; flex-wrap: nowrap; align-items: center; gap: .125rem;
  box-sizing: border-box; inline-size: 100%; block-size: 2.25rem;
  min-inline-size: 0; padding: .125rem; background: var(--nabi-bg);
}
.nabi-compact-bar > .nabi-btn,
.nabi-compact-quick > .nabi-btn,
.nabi-compact-view > .nabi-btn {
  flex: none; box-sizing: border-box; block-size: 2rem; min-inline-size: 2rem;
}
.nabi-compact-view { display: flex; flex: none; gap: .125rem; }
.nabi-compact-quick {
  display: flex; flex: 1 1 0; flex-wrap: nowrap; align-items: center;
  min-inline-size: 0; gap: .125rem; overflow: hidden;
}
.nabi-compact-quick > .nabi-btn {
  inline-size: 2rem; max-inline-size: 2rem; overflow: hidden;
}
.nabi-compact-context, .nabi-compact-context.nabi-narrow {
  flex-wrap: wrap; gap: .25rem .75rem; padding: .25rem .375rem;
  box-sizing: border-box; min-inline-size: 0; overflow: visible; background: var(--nabi-soft);
}
.nabi-compact-context > .nabi-ctx-group {
  flex: 0 1 auto; flex-wrap: wrap; gap: .25rem;
  min-inline-size: 0; max-inline-size: 100%; min-block-size: 0; margin: 0; padding: 0;
}
.nabi-compact-context .nabi-btn {
  flex: none; box-sizing: border-box; block-size: 2rem; min-inline-size: 2rem;
}
.nabi-compact-context .nabi-ctx-tag { max-inline-size: 100%; white-space: normal; }
.nabi-compact-context .nabi-range { max-inline-size: 100%; }
.nabi-compact-context :is(.nabi-input, .nabi-range) { block-size: 1.75rem; }
.nabi-compact-context .nabi-field { flex: 1 1 12rem; min-inline-size: 0; max-inline-size: 100%; }
.nabi-compact-context .nabi-field > .nabi-input { inline-size: 0; }
.nabi-context > .nabi-ctx-group[data-wing="a"] {
  flex: 1 1 100%; flex-wrap: wrap; gap: .375rem .75rem;
  min-inline-size: 0; max-inline-size: 100%;
}
.nabi-context > .nabi-ctx-group[data-wing="a"] > .nabi-field {
  flex: 1 1 16rem; min-inline-size: 0; max-inline-size: 100%;
}
.nabi-context > .nabi-ctx-group[data-wing="a"] > .nabi-field > span { flex: none; }
.nabi-context > .nabi-ctx-group[data-wing="a"] > .nabi-field > .nabi-input { inline-size: 0; }
.nabi-toolbox {
  position: absolute; inset-block-start: var(--nabi-toolbox-top, 100%); inset-inline-start: 0;
  z-index: calc(var(--nabi-z-sticky) + 5); display: flex; flex-direction: column;
  box-sizing: border-box; inline-size: 100%; max-inline-size: 100%;
  max-block-size: min(32rem, calc(100dvh - 2.25rem)); min-block-size: 0;
  color: var(--nabi-fg); background: var(--nabi-bg); border: 1px solid var(--nabi-line);
  box-shadow: var(--nabi-shadow); outline: none;
}
.nabi-toolbox.nabi-toolbox-above {
  inset-block-start: auto; inset-block-end: var(--nabi-toolbox-bottom, 100%);
}
.nabi-toolbox-body {
  flex: 1 1 auto; min-block-size: 0; min-inline-size: 0; padding: 0;
  overflow: auto; overscroll-behavior: contain;
}
.nabi-toolbox-icons { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .75rem; }
.nabi-toolbox-group {
  display: flex; flex: 0 1 auto; flex-wrap: wrap; align-items: center; position: relative;
  min-inline-size: 0; max-inline-size: 100%;
}
.nabi-toolbox-group > .nabi-btn {
  flex: none; box-sizing: border-box; inline-size: 2rem; min-inline-size: 2rem;
  block-size: 2rem; padding: 0; overflow: hidden;
}
.nabi-toolbox-group > .nabi-word { inline-size: auto; max-inline-size: 100%; padding-inline: .5rem; }
.nabi-toolbox-body .nabi-field { flex: 1 1 100%; min-inline-size: 0; }
.nabi-toolbox-body .nabi-input, .nabi-toolbox-body .nabi-range { block-size: 1.75rem; }
.nabi-toolbox-body .nabi-field > .nabi-input { inline-size: 0; }
.nabi-prompt.nabi-prompt-wide {
  flex-wrap: nowrap; box-sizing: border-box; max-inline-size: calc(100vw - 16px);
}
.nabi-prompt.nabi-prompt-wide > textarea.nabi-input {
  flex: 1 1 0; inline-size: 0; min-inline-size: 0; min-block-size: 0; block-size: calc(6em + 1rem + 2px);
  max-block-size: var(--nabi-prompt-room, none);
  padding: .5rem; line-height: 1.5; resize: none; white-space: pre-wrap; overflow-wrap: anywhere;
}
.nabi-prompt.nabi-prompt-wide.nabi-narrow > textarea.nabi-input,
.nabi-narrow .nabi-prompt.nabi-prompt-wide > textarea.nabi-input,
.nabi-toolbox-mobile .nabi-prompt.nabi-prompt-wide > textarea.nabi-input {
  block-size: calc(9em + 1rem + 2px);
}
.nabi-toolbox .nabi-panel.nabi-hosted-panel {
  position: static !important; inset: auto !important; inset-inline: auto !important;
  inset-block: auto !important; transform: none !important;
  display: flex; flex-wrap: wrap; align-items: center; gap: 0;
  box-sizing: border-box; inline-size: 100% !important; max-inline-size: 100%;
  min-inline-size: 0; max-block-size: none; margin: 0; padding: 0;
  border: 0; box-shadow: none; overflow: visible;
}
.nabi-toolbox .nabi-hosted-panel > .nabi-btn {
  min-block-size: 2rem; min-inline-size: 2rem;
}
.nabi-toolbox .nabi-hosted-panel > .nabi-input { flex: 1 1 8rem; inline-size: 0; }
.nabi-toolbox .nabi-hosted-panel > .nabi-readout { flex: 1 1 100%; }
.nabi-custom-panel-content { flex: 1 1 100%; min-inline-size: 0; }
.nabi-custom-panel-inline { min-inline-size: min(20rem, 80vw); min-block-size: 10rem; max-block-size: 80dvh; overflow: auto; }
.nabi-toolbox .nabi-btn {
  block-size: 2rem; min-block-size: 2rem; min-inline-size: 2rem;
}
.nabi-toolbox .nabi-toolbox-group > .nabi-btn:not(.nabi-word) {
  inline-size: 2rem;
}
.nabi-toolbox .nabi-btn .nabi-icon,
.nabi-toolbox .nabi-btn > svg {
  inline-size: .875rem; block-size: .875rem;
}
.nabi-toolbox .nabi-input,
.nabi-toolbox .nabi-range { block-size: 1.75rem; }
.nabi-context .nabi-ctx-group > .nabi-swatch {
  inline-size: 1.75rem; min-inline-size: 1.75rem; block-size: 1.75rem; min-block-size: 1.75rem;
}
.nabi-context .nabi-ctx-group > .nabi-swatch:hover {
  transform: none;
}
.nabi-toolbox-mobile {
  inset-block-start: var(--nabi-toolbox-top, 100%); inset-inline: 0; inline-size: 100%;
  block-size: var(--nabi-toolbox-height); max-block-size: var(--nabi-toolbox-height);
  border-inline: 0; box-shadow: 0 1px 0 var(--nabi-line);
}
.nabi-toolbox-mobile .nabi-input { font-size: var(--nabi-touch-font-size, 16px); }
.nabi-toolbox-input.nabi-toolbox-inline {
  inset-block-start: 0; block-size: 2.25rem; max-block-size: 2.25rem;
  flex-direction: row; align-items: center; border: 0; box-shadow: none;
}
.nabi-toolbox-input.nabi-toolbox-inline > .nabi-toolbox-body {
  order: 1; padding: 0; overflow: visible;
}
.nabi-toolbox-input.nabi-toolbox-inline .nabi-panel.nabi-hosted-panel {
  flex-wrap: nowrap; block-size: 2.25rem; min-block-size: 2.25rem; gap: .25rem; padding: .125rem;
}
.nabi-toolbox-input.nabi-toolbox-inline .nabi-hosted-panel > .nabi-input {
  flex: 1 1 0; inline-size: 0; min-inline-size: 0; block-size: 1.75rem;
}
.nabi-toolbox-input.nabi-toolbox-inline .nabi-hosted-panel > .nabi-btn {
  flex: none; block-size: 2rem; min-inline-size: 2rem;
}

.nabi-toolbar-row:has(> [data-nabi-compact]), .nabi-toolbar:has(> [data-nabi-compact]) {
  display: flex; flex-wrap: nowrap; align-items: center; gap: .125rem;
  box-sizing: border-box; block-size: 2.25rem; min-inline-size: 0; padding: .125rem;
  overflow: hidden;
}
.nabi-toolbar-row:has(> [data-nabi-compact]) > .nabi-group,
.nabi-toolbar:has(> [data-nabi-compact]) > .nabi-group { display: contents; }
.nabi-toolbar-row:has(> [data-nabi-compact]) > .nabi-group > .nabi-btn:not([data-nabi-quick]),
.nabi-toolbar:has(> [data-nabi-compact]) > .nabi-group > .nabi-btn:not([data-nabi-quick]),
.nabi-toolbar:has([data-nabi-compact]) .nabi-tools { display: none !important; }
.nabi-toolbar-row:has(> [data-nabi-compact]) .nabi-btn,
.nabi-toolbar:has(> [data-nabi-compact]) .nabi-btn {
  flex: none; block-size: 2rem; min-inline-size: 2rem;
}
.nabi-toolbar-row:has(> [data-nabi-compact]) [hidden],
.nabi-toolbar:has(> [data-nabi-compact]) [hidden] { display: none !important; }

.nabi-toasts {
  position: absolute; inset-block-start: calc(100% + .375rem); left: 50%;
  transform: translateX(-50%);
  z-index: calc(var(--nabi-z-sticky) + 6);
  display: flex; flex-direction: column; align-items: center; gap: .375rem;
  inline-size: max-content; max-inline-size: min(92vw, 30rem);
  pointer-events: none;
}
.nabi-toast {
  pointer-events: auto; cursor: pointer; user-select: none;
  box-sizing: border-box; max-inline-size: 100%;
  padding: .375rem .75rem; font-size: .8125rem; line-height: 1.5;
  white-space: pre-wrap; overflow-wrap: break-word;
  color: var(--nabi-fg); background: var(--nabi-bg);
  border: 0; border-inline-start: 3px solid var(--nabi-accent);
  border-radius: 0; box-shadow: var(--nabi-shadow);
  transition: opacity var(--nabi-motion-toast) linear;
}
.nabi-toast[data-level="warn"] { border-inline-start-color: var(--nabi-tc-amber); }
.nabi-toast[data-level="error"] { border-inline-start-color: var(--nabi-danger); }
.nabi-toast.is-fading { opacity: 0; }


@property --nabi-per { syntax: "<number>"; inherits: true; initial-value: 0; }

.nabi-content nabi-upload {
  --nabi-per: 0;
  --nabi-span: 25;
  --nabi-blur-max: 12px;
  --nabi-wipe: linear-gradient(to right, #000 0 calc(var(--nabi-per) * 1%), rgb(0 0 0 / 25%) calc(var(--nabi-per) * 1% + 10%));

  transition: --nabi-per var(--nabi-motion-progress) linear;
  position: relative;
  display: flex; align-items: center; justify-content: center;
  min-inline-size: 6rem; min-block-size: 6rem; max-inline-size: 100%;
  margin: 0 0 .65em;
  overflow: hidden;
  color: var(--nabi-muted); background: var(--nabi-soft);
  border: 1px dashed var(--nabi-line); border-radius: var(--nabi-radius);
  cursor: progress; user-select: none;
}
.nabi-content nabi-upload:has(img) {
  inline-size: 60%; max-inline-size: 60%; margin-inline: auto;
  background: transparent; border: 0;
}
.nabi-content nabi-upload:has(img):has(nabi-grid) { min-inline-size: 0; min-block-size: 0; }

.nabi-content nabi-upload > img {
  display: block; inline-size: 100%; block-size: auto; border-radius: var(--nabi-radius);
}
.nabi-content nabi-upload[data-nabi-kind="file"] {
  display: inline-flex; align-items: center; gap: .35em;
  inline-size: auto; min-inline-size: 0; min-block-size: 0;
  padding: .1em .5em; margin: 0 0 .65em;
  border: 1px solid var(--nabi-line); border-radius: 4px; overflow: hidden;
  color: var(--nabi-accent); background: transparent;
  background-image: linear-gradient(
    to right,
    color-mix(in srgb, var(--nabi-accent) 24%, transparent) 0 calc(var(--nabi-per) * 1%),
    transparent calc(var(--nabi-per) * 1% + 1.5%)
  );
}
.nabi-content nabi-upload[data-nabi-kind="file"] > .nabi-upload-clip { font-size: .9em; }
.nabi-content nabi-upload[data-nabi-kind="file"]:not([data-nabi-label=""])::before {
  content: attr(data-nabi-label);
  order: 3; font-size: .75em; color: var(--nabi-muted); letter-spacing: .04em;
}
.nabi-content nabi-upload[data-nabi-kind="file"]::after {
  position: static; order: 4;
  font-size: .8em; color: var(--nabi-muted); text-shadow: none;
}

.nabi-content nabi-upload::after {
  content: attr(data-nabi-per) "%";
  position: absolute; z-index: 1;
  font-size: 1.1em; font-weight: 700; font-variant-numeric: tabular-nums;
  color: #fff; text-shadow: 0 1px 3px rgb(0 0 0 / 85%);
}
.nabi-content nabi-upload:has(img):not(:has(nabi-grid))::after { inset-block-start: .625rem; }

.nabi-content nabi-upload > nabi-grid {
  position: absolute; inset: 0; display: grid;
  grid-template-columns: repeat(var(--nabi-cols), 1fr);
  overflow: hidden; border-radius: var(--nabi-radius); pointer-events: none;
}
.nabi-content nabi-upload nabi-tile {
  --nabi-clear: clamp(0, (var(--nabi-per) - var(--nabi-t)) / var(--nabi-span), 1);
  -webkit-backdrop-filter: blur(calc((1 - var(--nabi-clear)) * var(--nabi-blur-max))) grayscale(calc(1 - var(--nabi-clear)));
  backdrop-filter: blur(calc((1 - var(--nabi-clear)) * var(--nabi-blur-max))) grayscale(calc(1 - var(--nabi-clear)));
}

.nabi-content nabi-upload > .nabi-upload-stop {
  position: absolute; z-index: 2; inset-block-start: 4px; inset-inline-end: 4px;
  inline-size: 22px; block-size: 22px; padding: 0; border: 0; border-radius: 999px;
  display: inline-flex; align-items: center; justify-content: center;
  font: inherit; font-size: 14px; line-height: 1; cursor: pointer;
  color: var(--nabi-fg); background: color-mix(in srgb, var(--nabi-bg) 70%, transparent);
  -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
}
.nabi-content nabi-upload[data-nabi-kind="file"] > .nabi-upload-stop {
  position: static; order: 5;
  inline-size: 1rem; block-size: 1rem; font-size: .75rem; background: none;
  -webkit-backdrop-filter: none; backdrop-filter: none;
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .nabi-content nabi-upload > img {
    -webkit-mask-image: var(--nabi-wipe); mask-image: var(--nabi-wipe);
    filter: grayscale(calc(1 - var(--nabi-per) / 100));
  }
}
@media (prefers-reduced-motion: reduce) {
  .nabi-content nabi-upload { transition: none; }
}


.nabi-content.nabi-uploading { cursor: progress; }

.nabi-history { inline-size: min(46rem, 100%); max-block-size: 100%; display: flex; flex-direction: column; overflow: hidden; }
.nabi-history-head { padding: .75rem 4.5rem .5rem .9rem; }
.nabi-history-title { font-size: .95rem; font-weight: 650; }
.nabi-history-corner {
  position: absolute; inset-block-start: .5rem; inset-inline-end: .5rem; z-index: 1;
  display: inline-flex; gap: .125rem;
}
.nabi-history-list {
  overflow-y: auto; padding: 0 .5rem .5rem; display: grid; gap: .125rem;
  grid-template-columns: minmax(0, 1fr);
}
.nabi-history-empty { padding: 1.5rem; text-align: center; opacity: .62; font-size: .85rem; }
.nabi-history-row {
  display: flex; align-items: center; gap: .25rem; min-inline-size: 0;
  border-radius: var(--nabi-radius-sm); padding-inline-end: .25rem;
}
.nabi-history-row:nth-child(odd) { background: color-mix(in srgb, var(--nabi-fg) 4%, transparent); }
.nabi-history-row:hover { background: var(--nabi-soft); }
.nabi-history-open {
  flex: 1; min-inline-size: 0; display: flex; align-items: baseline; gap: .75rem;
  padding: .5rem .6rem; border: 0; background: none; color: inherit; font: inherit;
  text-align: start; cursor: pointer; border-radius: var(--nabi-radius-sm);
}
.nabi-history-open:disabled { cursor: default; }
.nabi-history-summary {
  flex: 1; min-inline-size: 0; font-size: .85rem;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.nabi-history-when { flex: none; text-align: end; font-size: .72rem; opacity: .62; line-height: 1.5; white-space: nowrap; }
.nabi-history-time, .nabi-history-made { position: relative; }
.nabi-history-when [data-nabi-tip]:hover::after {
  inset-inline-start: auto; inset-inline-end: 0; transform: translateY(4px);
}
.nabi-history-here { color: var(--nabi-accent); opacity: 1; }
.nabi-history-tool { flex: none; block-size: 1.625rem; min-inline-size: 1.625rem; opacity: .62; }
.nabi-history-tool:hover { opacity: 1; }
.nabi-history-preview { padding: 1rem 1.25rem; }

.nabi-move-handle {
  position: fixed; z-index: 1100; box-sizing: border-box; width: 44px; height: 28px;
  display: flex; align-items: center; justify-content: center; padding: 0; margin: 0;
  border: 1px solid var(--nabi-line, #e2e2e8); border-radius: 7px;
  color: var(--nabi-accent, #3b6fe0); background: var(--nabi-bg, #fff);
  box-shadow: 0 2px 6px #0002; cursor: grab;
  font: 400 .875rem/1 var(--nabi-font, var(--nabi-font-fallback, sans-serif));
  touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
}
.nabi-move-handle * { pointer-events: none; -webkit-user-drag: none; }
.nabi-move-handle.is-moving { cursor: grabbing; pointer-events: none; opacity: .6; }
.nabi-move-handle:focus-visible { outline: 2px solid var(--nabi-accent, #3b6fe0); outline-offset: 2px; }
.nabi-content.nabi-move-preview {
  position: fixed; inset: 0 auto auto 0; z-index: 1150; margin: 0; padding: 0;
  min-block-size: 0; overflow: hidden; contain: layout paint; opacity: .5;
  background: var(--nabi-bg, #fff); pointer-events: none; user-select: none;
}
.nabi-move-preview * { pointer-events: none !important; }
@media (pointer: coarse) { .nabi-move-handle { height: 44px; } }
@media print { .nabi-move-handle, .nabi-media-drop, .nabi-move-preview { display: none !important; } }

.nabi-content [data-nabi-picked] {
  outline: 2px dashed var(--nabi-accent);
  outline-offset: 2px;
  border-radius: var(--nabi-radius-xs);
}
.nabi-content[contenteditable] ::selection { background: color-mix(in srgb, var(--nabi-accent) 28%, transparent); }
.nabi-content [data-nabi-picked]::selection,
.nabi-content [data-nabi-picked] ::selection { background: transparent; }

.nabi-content > * {
  scroll-margin-block-start: calc(var(--nabi-sticky-top, 0px) + var(--nabi-keyboard-top, 0px) + var(--nabi-bar-height, 3.5rem));
}


.nabi-content { padding: 12px 14px; line-height: 1.7; outline: none; overflow-wrap: break-word; }
.nabi-content.nabi-editing { min-block-size: var(--nabi-content-min-height, 12.5rem); }
.nabi-editing.nabi-narrow[contenteditable="true"]:has(> [data-nabi-p]:last-child)::after {
  content: ""; display: block; clear: both; min-block-size: 44px; cursor: text; user-select: none;
}
.nabi-content > :where(:not(.nabi-fn-tip)) { margin: 0; padding-block-end: .6em; }
.nabi-content > :nth-last-child(1 of :where(:not(.nabi-fn-tip))) { padding-block-end: 0; }
.nabi-content :is(p, h1, h2, h3, h4, h5, h6):empty { min-block-size: 1lh; }
.nabi-content.nabi-editing { position: relative; }
.nabi-content.nabi-editing:not(:focus):has(> :is(p, h1, h2, h3, h4, h5, h6):only-child > br:only-child)::before {
  content: var(--nabi-placeholder, "");
  position: absolute; inset-block-start: 0; inset-inline: 0;
  padding: inherit;
  text-align: start; white-space: pre-line;
  color: var(--nabi-placeholder-color, var(--nabi-placeholder-color-fallback, #6b6b76aa));
  pointer-events: none; user-select: none;
}
.nabi-content [data-nabi-align="l"] { text-align: start; }
.nabi-content [data-nabi-align="c"] { text-align: center; }
.nabi-content [data-nabi-align="r"] { text-align: end; }
.nabi-content [data-nabi-align] > .nabi-scroll,
.nabi-content [data-nabi-align] > table { inline-size: fit-content; max-inline-size: 100%; }
.nabi-content [data-nabi-align] > :is(img, iframe) { display: block; }
.nabi-content [data-nabi-align="l"] > :is(.nabi-scroll, table, img, iframe) { margin-inline: 0 auto; }
.nabi-content [data-nabi-align="c"] > :is(.nabi-scroll, table, img, iframe) { margin-inline: auto; }
.nabi-content [data-nabi-align="r"] > :is(.nabi-scroll, table, img, iframe) { margin-inline: auto 0; }
.nabi-content:not(.nabi-editing) [data-nabi-dropcap="1"]::first-letter,
.nabi-content.nabi-editing [data-nabi-dropcap-letter] {
  float: inline-start;
  font-size: 5.9em; line-height: .83;
  padding-inline-end: .095em; margin-inline-end: .04em;
}
.nabi-content [data-nabi-p] { display: block; }
.nabi-scroll { overflow-x: auto; inline-size: fit-content; max-inline-size: 100%; }
.nabi-content .nabi-scroll > [data-nabi-picked] { outline-offset: -2px; }

.nabi.is-fullscreen {
  position: fixed !important; inset: 0 !important;
  inset-block-end: var(--nabi-keyboard-bottom, 0px) !important;
  box-sizing: border-box;
  width: auto !important; height: auto !important;
  inline-size: auto !important; block-size: auto !important;
  min-width: 0 !important; min-height: 0 !important;
  min-inline-size: 0 !important; min-block-size: 0 !important;
  max-width: none !important; max-height: none !important;
  max-inline-size: none !important; max-block-size: none !important;
  margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important;
  z-index: var(--nabi-z-overlay); overflow: auto;
  background: var(--nabi-fullscreen-bg, color-mix(in srgb, var(--nabi-bg) 94%, var(--nabi-fg)));
}
.nabi.is-fullscreen .nabi-toolbar {
  flex: none; inset-block-start: var(--nabi-keyboard-top, 0px);
}
.nabi-toolbar.nabi-expanded { padding-block: .25rem; }
.nabi-expanded .nabi-compact-row { min-block-size: 0; }
.nabi-expanded .nabi-compact-row::after { display: block; }
.nabi-expanded .nabi-compact-bar { display: contents; }
.nabi-expanded .nabi-compact-view {
  float: inline-end; margin-inline-start: .75rem; padding-block: .1875rem;
}
.nabi-expanded .nabi-compact-view > .nabi-btn {
  block-size: var(--nabi-control-size); min-inline-size: var(--nabi-control-size);
}
.nabi-expanded .nabi-toolbar-row.nabi-narrow .nabi-strip,
.nabi-expanded.nabi-toolbar-row .nabi-strip,
.nabi.is-fullscreen .nabi-toolbar-row.nabi-narrow .nabi-strip {
  display: contents; overflow: visible; background: none;
}
.nabi.is-fullscreen .nabi-context.nabi-narrow {
  flex-wrap: wrap; overflow: visible; background: var(--nabi-soft);
}
.nabi-expanded .nabi-group,
.nabi-expanded .nabi-ctx-group,
.nabi.is-fullscreen .nabi-narrow .nabi-group,
.nabi.is-fullscreen .nabi-narrow .nabi-ctx-group {
  flex: 0 1 auto; flex-wrap: wrap; max-inline-size: 100%;
}
.nabi.is-fullscreen .nabi-content.nabi-fullscreen-content {
  box-sizing: border-box; flex: 1 0 auto;
  inline-size: min(100%, var(--nabi-fullscreen-content-width, 100%));
  margin-block: 0; margin-inline: auto;
  background: var(--nabi-fullscreen-content-bg, var(--nabi-bg));
}
.nabi.is-fullscreen .nabi-content.nabi-fullscreen-content.nabi-fullscreen-framed {
  margin-block: 1.5rem;
  box-shadow: 0 -2px 8px rgb(0 0 0 / 6%), 0 3px 10px rgb(0 0 0 / 8%);
}

.nabi-scrim {
  position: fixed; inset: 0; z-index: var(--nabi-z-dialog); display: flex; align-items: center;
  justify-content: center; padding: 4vmin; background: var(--nabi-scrim);
  -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
}
.nabi-card {
  position: relative; background: var(--nabi-bg); color: var(--nabi-fg);
  border: 1px solid var(--nabi-line); border-radius: var(--nabi-radius-xs); box-shadow: var(--nabi-shadow);
  inline-size: var(--nabi-preview-width, 720px); max-inline-size: 100%; max-block-size: 100%;
  overflow: auto; outline: none;
}
.nabi-preview { min-block-size: min(50dvh, 100%); }
.nabi-custom-scrim { box-sizing: border-box; -webkit-backdrop-filter: none; backdrop-filter: none; }
.nabi-custom-panel-modal { box-sizing: border-box; inline-size: 40rem; min-block-size: min(20rem, 100%); }
.nabi-grid-panel.nabi-custom-panel-modal { inline-size: fit-content; min-block-size: 0; padding: .75rem; }
.nabi-custom-fullscreen { padding: 0; }
.nabi-custom-fullscreen > .nabi-custom-panel-modal { inline-size: 100%; block-size: 100%; border: 0; border-radius: 0; }
.nabi-close {
  position: absolute; inset-block-start: 8px; inset-inline-end: 8px; inline-size: 32px; block-size: 32px;
  z-index: 1; border: 0; border-radius: 999px; color: inherit; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  background: color-mix(in srgb, var(--nabi-bg) 65%, transparent);
  -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
}
.nabi-close:hover { background: color-mix(in srgb, var(--nabi-soft) 85%, transparent); }
.nabi-lightbox { max-inline-size: 100%; max-block-size: 100%; object-fit: contain; outline: none; }
.nabi-preview-body img { cursor: pointer; }

.nabi-choose, .nabi-save { inline-size: fit-content; max-inline-size: min(24rem, 100%); padding: .9rem; }
.nabi-choose-title, .nabi-save-title {
  font-size: .9rem; font-weight: 650; margin-block-end: .8rem; text-align: center;
}
.nabi-choose-list, .nabi-save-list {
  display: grid; grid-template-columns: repeat(var(--nabi-grid-cols, 3), minmax(0, 5.25rem));
  justify-content: center; gap: .4rem;
}
.nabi-choose-row, .nabi-save-row {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .4rem;
  min-inline-size: 0; min-block-size: 4.5rem; text-align: center; cursor: pointer;
  padding: .7rem .4rem; border: 1px solid transparent; border-radius: var(--nabi-radius-xs);
  background: none; color: inherit; font: inherit; font-size: .64rem; font-weight: 400;
  letter-spacing: .04em; line-height: 1.2; overflow-wrap: anywhere;
}
.nabi-choose-icon, .nabi-save-icon { display: flex; color: var(--nabi-muted); }
.nabi-choose-icon svg, .nabi-save-icon svg { inline-size: 24px; block-size: 24px; display: block; }
.nabi-choose-row[aria-selected="true"], .nabi-save-row[aria-selected="true"] {
  outline: none; background: color-mix(in srgb, var(--nabi-accent) 12%, var(--nabi-bg));
}

.nabi-save { min-inline-size: min(18rem, 100%); }
.nabi-save-name { display: flex; align-items: center; gap: .375rem; margin-block-end: .6rem; }
.nabi-save-name .nabi-input { flex: 1 1 auto; min-inline-size: 0; }
.nabi-save-ext {
  font-size: .85rem; color: var(--nabi-muted); white-space: nowrap;
  flex: 0 0 auto; inline-size: calc(var(--nabi-save-ext-len, 5) * 1ch); text-align: start;
}
.nabi-save-note { font-size: .52rem; line-height: 1.1; color: var(--nabi-muted); margin-block-start: -.25rem; }
`;
