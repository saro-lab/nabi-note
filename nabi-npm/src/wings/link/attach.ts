import { runsOf } from '../../schema/index.js';
import { nodeAt, terminalOf, type EditEnv } from '../../doc/index.js';
import { ordered, type Selection } from '../../caret/index.js';
import type { NabiDoc } from '../../schema/index.js';
import type { Attach } from '../../wing/index.js';
import { $bindDeleteSelection } from '../../wing/delete-selection.js';

const PICKED_ATTR = 'data-nabi-picked';

interface Span {
  from: number;
  to: number;
  readonly href: unknown;
  readonly file: unknown;
}

function fileSpans(doc: NabiDoc, path: readonly number[], env: EditEnv): Span[] {
  const holder = nodeAt(doc, path);
  if (!holder) return [];
  const out: Span[] = [];
  let offset = 0;
  for (const run of runsOf(holder, terminalOf(env))) {
    const size = run.kind === 'text' ? run.text.length : 1;
    const link = run.marks.find((m) => m.w === 'a');
    const file = link?.a?.['file'];
    if (typeof file === 'string' && file !== '') {
      const href = link?.a?.['href'];
      const last = out[out.length - 1];
      if (last && last.to === offset && last.href === href && last.file === file) last.to = offset + size;
      else out.push({ from: offset, to: offset + size, href, file });
    }
    offset += size;
  }
  return out;
}

function widen(doc: NabiDoc, sel: Selection, env: EditEnv): Selection | null {
  const [start, end] = ordered(sel);
  if (start.path.length !== end.path.length || start.path.some((v, i) => v !== end.path[i])) return null;
  const spans = fileSpans(doc, start.path, env);
  if (spans.length === 0) return null;

  const collapsed = start.offset === end.offset;
  let from = start.offset;
  let to = end.offset;
  for (const span of spans) {
    const touches = collapsed
      ? start.offset > span.from && start.offset < span.to
      : start.offset < span.to && end.offset > span.from;
    if (!touches) continue;
    from = Math.min(from, span.from);
    to = Math.max(to, span.to);
  }
  if (from === start.offset && to === end.offset) return null;
  return { anchor: { path: start.path, offset: from }, focus: { path: start.path, offset: to } };
}

function fileAnchorGroups(holderEl: Element): Element[][] {
  const groups: Element[][] = [];
  let prev: Element | null = null;
  for (const el of Array.from(holderEl.querySelectorAll('a[data-nabi-file]'))) {
    const last = groups[groups.length - 1];
    const joined =
      prev !== null &&
      last !== undefined &&
      el.previousSibling === prev &&
      el.getAttribute('href') === prev.getAttribute('href') &&
      el.getAttribute('data-nabi-file') === prev.getAttribute('data-nabi-file');
    if (joined && last) last.push(el);
    else groups.push([el]);
    prev = el;
  }
  return groups;
}

const escapeId = (id: string): string => id.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

export const attachFileLink: Attach = ({ root, nabi, doc, env, pathOfKey }) => {
  let fixing = false;
  let picked: Element[] = [];

  const clearPicked = (): void => {
    for (const el of picked) el.removeAttribute(PICKED_ATTR);
    picked = [];
  };

  const refreshPicked = (): void => {
    if (typeof root.querySelector !== 'function') return;
    const sel = nabi.getSelection();
    const [start, end] = ordered(sel);
    const current = doc();
    let group: Element[] | null = null;
    if (
      start.offset !== end.offset &&
      start.path.length === end.path.length &&
      start.path.every((v, i) => v === end.path[i])
    ) {
      const spans = fileSpans(current, start.path, env);
      const index = spans.findIndex((span) => span.from === start.offset && span.to === end.offset);
      if (index >= 0) {
        const holder = nodeAt(current, start.path);
        const id = holder && typeof holder._id === 'string' ? holder._id : null;
        const holderEl = id !== null ? root.querySelector(`[data-key="${escapeId(id)}"]`) : null;
        group = holderEl ? (fileAnchorGroups(holderEl)[index] ?? null) : null;
      }
    }
    clearPicked();
    if (!group) return;
    for (const el of group) el.setAttribute(PICKED_ATTR, '');
    picked = group;
  };

  const fix = (): void => {
    if (fixing) return;
    const wanted = widen(doc(), nabi.getSelection(), env);
    if (wanted) {
      fixing = true;
      try {
        nabi.select(wanted);
      } finally {
        fixing = false;
      }
    }
    refreshPicked();
  };

  let took = false;

  const onMouseDown = (event: MouseEvent): void => {
    took = false;
    if (event.button > 0 || event.shiftKey) return;
    const el = event.target as Element | null;
    if (!el || typeof el.closest !== 'function') return;
    const anchor = el.closest('a[data-nabi-file]');
    if (!anchor || !root.contains(anchor)) return;
    const keyed = anchor.closest('[data-key]');
    const id = keyed?.getAttribute('data-key') ?? '';
    const path = id !== '' ? pathOfKey(id) : null;
    if (!keyed || !path) return;
    const index = fileAnchorGroups(keyed).findIndex((g) => g.includes(anchor));
    const span = index >= 0 ? fileSpans(doc(), path, env)[index] : undefined;
    if (!span) return;
    took = true;
    event.preventDefault();
    if (typeof root.focus === 'function') root.focus({ preventScroll: true });
    nabi.select({ anchor: { path, offset: span.from }, focus: { path, offset: span.to } });
  };

  const onSwallow = (event: MouseEvent): void => {
    if (!took) return;
    if (event.type === 'click') took = false;
    event.preventDefault();
  };

  const stop = nabi.onChange(fix);
  root.addEventListener('mousedown', onMouseDown);
  root.addEventListener('mouseup', onSwallow);
  root.addEventListener('click', onSwallow);
  fix();

  return () => {
    stop();
    clearPicked();
    root.removeEventListener('click', onSwallow);
    root.removeEventListener('mouseup', onSwallow);
    root.removeEventListener('mousedown', onMouseDown);
  };
};

$bindDeleteSelection(attachFileLink, (doc, selection, env, forward) => {
  const at = selection.focus;
  const hit = fileSpans(doc, at.path, env).find((span) => at.offset === (forward ? span.from : span.to));
  return hit ? { anchor: { path: at.path, offset: hit.from }, focus: { path: at.path, offset: hit.to } } : null;
});
