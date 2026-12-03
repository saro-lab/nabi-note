import { ICON_CSS } from '../style/icon-css.js';
import { acquireStyleSheet } from '../lifecycle.js';
import { MOTION_PRESS_MS, Z_DIFF_FULLSCREEN } from '../style/tokens.js';

export function ensureCss(doc: Document): () => void {
  return acquireStyleSheet(doc, DIFF_CSS, { name: 'data-nabi-diff' });
}

export const DIFF_CSS = `${ICON_CSS}

.nabi-diff {
  --nabi-motion-press: ${MOTION_PRESS_MS}ms;
  --nabi-z-diff-fullscreen: ${Z_DIFF_FULLSCREEN};
  --nabi-diff-del: rgb(217 59 59 / 12%);
  --nabi-diff-del-hard: rgb(217 59 59 / 30%);
  --nabi-diff-ins: rgb(22 163 74 / 12%);
  --nabi-diff-ins-hard: rgb(22 163 74 / 30%);
  --nabi-diff-move: rgb(59 111 224 / 12%);
  --nabi-diff-move-hard: rgb(59 111 224 / 30%);
  --nabi-diff-line-del: color-mix(in srgb, rgb(217 59 59) 12%, var(--nabi-bg, #fff));
  --nabi-diff-line-ins: color-mix(in srgb, rgb(22 163 74) 12%, var(--nabi-bg, #fff));
  --nabi-diff-line-move: color-mix(in srgb, rgb(59 111 224) 12%, var(--nabi-bg, #fff));
  --nabi-diff-mark-del: color-mix(in srgb, rgb(217 59 59) 30%, var(--nabi-bg, #fff));
  --nabi-diff-mark-ins: color-mix(in srgb, rgb(22 163 74) 30%, var(--nabi-bg, #fff));
  display: flex; flex-direction: column; gap: .375rem;
  color: var(--nabi-fg, #1b1b1f);
}
:where(html, body).dark .nabi-diff:not([data-nabi-theme="light"]),
.nabi-diff[data-nabi-theme="dark"] {
  color-scheme: dark;
  --nabi-fg: #e8e8ee; --nabi-bg: #16161a; --nabi-muted: #9a9aa6; --nabi-line: #2e2e36;
  --nabi-accent: #7ea2ff; --nabi-soft: rgb(255 255 255 / 7%);
  --nabi-diff-del: rgb(248 196 200 / 18%);
  --nabi-diff-del-hard: rgb(248 196 200 / 40%);
  --nabi-diff-ins: rgb(178 238 200 / 16%);
  --nabi-diff-ins-hard: rgb(178 238 200 / 36%);
  --nabi-diff-move: rgb(200 214 250 / 18%);
  --nabi-diff-move-hard: rgb(200 214 250 / 38%);
  --nabi-diff-line-del: color-mix(in srgb, rgb(248 196 200) 18%, var(--nabi-bg, #16161a));
  --nabi-diff-line-ins: color-mix(in srgb, rgb(178 238 200) 16%, var(--nabi-bg, #16161a));
  --nabi-diff-line-move: color-mix(in srgb, rgb(200 214 250) 18%, var(--nabi-bg, #16161a));
  --nabi-diff-mark-del: color-mix(in srgb, rgb(248 196 200) 40%, var(--nabi-bg, #16161a));
  --nabi-diff-mark-ins: color-mix(in srgb, rgb(178 238 200) 36%, var(--nabi-bg, #16161a));
}
:where(html, body).light .nabi-diff:not([data-nabi-theme="dark"]),
.nabi-diff[data-nabi-theme="light"] {
  color-scheme: light;
  --nabi-fg: #1b1b1f; --nabi-bg: #fff; --nabi-muted: #6b6b76; --nabi-line: #e2e2e8;
  --nabi-accent: #3b6fe0; --nabi-soft: rgb(0 0 0 / 4.5%);
  --nabi-diff-del: rgb(217 59 59 / 12%);
  --nabi-diff-del-hard: rgb(217 59 59 / 30%);
  --nabi-diff-ins: rgb(22 163 74 / 12%);
  --nabi-diff-ins-hard: rgb(22 163 74 / 30%);
  --nabi-diff-move: rgb(59 111 224 / 12%);
  --nabi-diff-move-hard: rgb(59 111 224 / 30%);
  --nabi-diff-line-del: color-mix(in srgb, rgb(217 59 59) 12%, var(--nabi-bg, #fff));
  --nabi-diff-line-ins: color-mix(in srgb, rgb(22 163 74) 12%, var(--nabi-bg, #fff));
  --nabi-diff-line-move: color-mix(in srgb, rgb(59 111 224) 12%, var(--nabi-bg, #fff));
  --nabi-diff-mark-del: color-mix(in srgb, rgb(217 59 59) 30%, var(--nabi-bg, #fff));
  --nabi-diff-mark-ins: color-mix(in srgb, rgb(22 163 74) 30%, var(--nabi-bg, #fff));
}

.nabi-diff-bar {
  display: flex; align-items: center; gap: .25rem;
  font-family: var(--nabi-font, var(--nabi-font-fallback, sans-serif));
}
.nabi-diff-spacer { flex: 1; }
.nabi-diff-btn {
  appearance: none; border: 1px solid var(--nabi-line, #e2e2e8); border-radius: 0;
  background: transparent; color: inherit; cursor: pointer;
  block-size: 1.75rem; min-inline-size: 1.75rem; padding: 0 .375rem;
  display: inline-flex; align-items: center; justify-content: center;
  font: inherit; font-size: .8125rem;
  font-family: var(--nabi-font, var(--nabi-font-fallback, sans-serif));
}
.nabi-diff-btn:hover:not(:disabled) { color: var(--nabi-accent, #3b6fe0); }
.nabi-diff-btn:disabled { opacity: .4; cursor: default; }
.nabi-diff-btn[aria-pressed="false"]:hover:not(:disabled) { background: var(--nabi-soft, rgb(0 0 0 / 4.5%)); }
.nabi-diff-btn[aria-pressed="true"]:not(:disabled) {
  color: #fff;
  background: color-mix(in srgb, var(--nabi-accent, #3b6fe0) 80%, #000);
  forced-color-adjust: none;
}
.nabi-diff-btn[aria-pressed="true"]:not(:disabled) [data-nabi-icon="diff-fold"] {
  background-image: var(--nabi-icon-diff-fold, var(--nabi-default-icon-diff-fold-active));
}
.nabi-diff-btn:active:not(:disabled) { transform: translateY(2px); transition: transform var(--nabi-motion-press) ease-out; }
.nabi-diff-btn svg { inline-size: 1rem; block-size: 1rem; }
.nabi-diff-count {
  font-size: .75rem; color: var(--nabi-muted, #6b6b76);
  font-variant-numeric: tabular-nums; margin-inline-start: .25rem;
}

.nabi-diff-body {
  display: grid; grid-template-columns: minmax(0, 1fr) 1.75rem minmax(0, 1fr);
  border: 1px solid var(--nabi-line, #e2e2e8); background: var(--nabi-bg, #fff);
}
.nabi-diff-pane {
  position: relative; overflow: scroll;
  block-size: var(--nabi-diff-height, 30rem);
  background: var(--nabi-bg, #fff);
}
.nabi-diff-pane::-webkit-scrollbar { inline-size: .625rem; block-size: .625rem; }
.nabi-diff-pane::-webkit-scrollbar-track { background: transparent; }
.nabi-diff-pane::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--nabi-fg, #1b1b1f) 26%, transparent);
  border-radius: .3125rem;
}
.nabi-diff-pane { scrollbar-width: thin; }
.nabi-diff-doc { padding: .75rem 0; box-sizing: border-box; }

.nabi-diff-gutter { position: relative; overflow: hidden; background: var(--nabi-soft, rgb(0 0 0 / 4.5%)); }
.nabi-diff-gutter > svg { position: absolute; inset: 0; display: block; }
.nabi-diff-merge-action { position: absolute; inset-inline: 0; inline-size: 100%; padding: 0; border: 0; background: transparent; z-index: 1; }
.nabi-diff-merge-action:is(:hover, :focus-visible):not(:disabled) {
  color: var(--nabi-accent, #3b6fe0);
  background: var(--nabi-bg, #fff);
}
.nabi-diff-merge-action:focus-visible { outline: 2px solid var(--nabi-accent, #3b6fe0); outline-offset: -2px; }
.nabi-diff-merge-action:dir(rtl) svg { transform: scaleX(-1); }
.nabi-diff-merge-action[hidden] { display: none; }
.nabi-diff-line { stroke: none; }
.nabi-diff-line-removed { fill: var(--nabi-diff-line-del); }
.nabi-diff-line-added { fill: var(--nabi-diff-line-ins); }
.nabi-diff-line-moved { fill: var(--nabi-diff-line-move); }
.nabi-diff-stop-del { stop-color: var(--nabi-diff-line-del); }
.nabi-diff-stop-ins { stop-color: var(--nabi-diff-line-ins); }

.nabi-diff-mark { position: absolute; inset-inline: 0; block-size: 2px; pointer-events: none; }
.nabi-diff-mark-added { background: var(--nabi-diff-mark-ins); }
.nabi-diff-mark-removed { background: var(--nabi-diff-mark-del); }

.nabi-diff-screen {
  position: fixed; inset: 0; z-index: var(--nabi-z-diff-fullscreen, ${Z_DIFF_FULLSCREEN}); box-sizing: border-box;
  background: var(--nabi-bg, #fff); color: var(--nabi-fg, #1b1b1f);
  display: flex; flex-direction: column; gap: .5rem; padding: .75rem;
}
:where(html, body).dark .nabi-diff-screen:not([data-nabi-theme="light"]),
.nabi-diff-screen[data-nabi-theme="dark"] {
  background: var(--nabi-bg, #16161a); color: var(--nabi-fg, #e8e8ee);
  --nabi-line: #2e2e36; --nabi-soft: rgb(255 255 255 / 7%);
}
.nabi-diff-screen-host { flex: 1; min-block-size: 0; }
.nabi-diff-screen-host .nabi-diff { block-size: 100%; }
.nabi-diff-screen-host .nabi-diff-body { flex: 1; min-block-size: 0; grid-template-rows: minmax(0, 1fr); }
.nabi-diff-screen-host .nabi-diff-pane { block-size: auto; }

.nabi-diff-block { padding: .125rem 0; }
.nabi-diff-block > * { margin: 0; }
.nabi-diff-block[data-diff="removed"] { background: var(--nabi-diff-del); }
.nabi-diff-block[data-diff="added"] { background: var(--nabi-diff-ins); }
.nabi-diff-before .nabi-diff-block[data-diff="changed"] { background: var(--nabi-diff-del); }
.nabi-diff-after .nabi-diff-block[data-diff="changed"] { background: var(--nabi-diff-ins); }
.nabi-diff-block[data-diff="moved"] { background: var(--nabi-diff-move); }
.nabi-diff-block .nabi-diff-del { background: var(--nabi-diff-del-hard); }
.nabi-diff-block .nabi-diff-ins { background: var(--nabi-diff-ins-hard); }
.nabi-diff-focus { outline: 2px solid var(--nabi-accent, #3b6fe0); outline-offset: -2px; }

.nabi-diff-only .nabi-diff-doc > .nabi-diff-block.nabi-diff-cut { display: none; }
.nabi-diff-only .nabi-diff-doc > .nabi-diff-gap > * { display: none; }
.nabi-diff-only .nabi-diff-gap {
  background: var(--nabi-soft, rgb(0 0 0 / 4.5%));
  padding-block: 0;
}
.nabi-diff-only .nabi-diff-gap::before {
  content: "\\00b7 \\00b7 \\00b7";
  display: block; text-align: center;
  color: var(--nabi-muted, #6b6b76); font-size: .75rem; line-height: 1.5;
  font-family: var(--nabi-font, var(--nabi-font-fallback, sans-serif));
}
`;
