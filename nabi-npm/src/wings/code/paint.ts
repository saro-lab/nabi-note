import { attachCodeCopy } from '../../code/controls.js';
import { hostOf } from '../../editor/index.js';
import { isObjectSelection, sameSelection } from '../../caret/index.js';
import { nodeAt } from '../../doc/index.js';
import { isElement, type ElementNode, type NabiNode } from '../../schema/index.js';
import type { Attach } from '../../wing/index.js';
import { applyTokens, tokensFor, type CodeHighlighter } from '../../code/index.js';

const ZERO_WIDTH = '\u200b';

const samePath = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

function codeBoxes(nodes: readonly NabiNode[], out: ElementNode[] = []): ElementNode[] {
  for (const node of nodes) {
    if (!isElement(node)) continue;
    if (node.w === 'code') out.push(node);
    else codeBoxes(node.ch, out);
  }
  return out;
}

function sourceOf(box: ElementNode): string {
  let out = '';
  for (const child of box.ch) {
    if (typeof child === 'string') out += child;
    else if (child.w === 'br') out += '\n';
  }
  return out;
}

function restoreCaretIn(el: Element, caret: { start: number; end: number }): void {
  const owner = el.ownerDocument;
  const selection = owner.getSelection?.() ?? owner.defaultView?.getSelection() ?? null;
  if (!selection) return;

  const positionAt = (target: number): { node: Node; offset: number } | null => {
    let acc = 0;
    let last: { node: Node; offset: number } | null = null;
    const walker = owner.createTreeWalker(el, 0x01 | 0x04);
    while (walker.nextNode()) {
      const cur = walker.currentNode;
      if (cur.nodeType === 3) {
        const length = (cur.textContent ?? '').length;
        if (target <= acc + length) return { node: cur, offset: target - acc };
        acc += length;
        last = { node: cur, offset: length };
        continue;
      }
      if ((cur as Element).tagName !== 'BR') continue;
      const parent = cur.parentNode;
      if (!parent) continue;
      const index = Array.prototype.indexOf.call(parent.childNodes, cur);
      if (target <= acc) return { node: parent, offset: index };
      acc += 1;
      last = { node: parent, offset: index + 1 };
    }
    return last ?? { node: el, offset: 0 };
  };

  const start = positionAt(caret.start);
  const end = caret.start === caret.end ? start : positionAt(caret.end);
  if (!start || !end) return;
  try {
    selection.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
  } catch {}
}

export interface PaintOptions {
  readonly highlight?: CodeHighlighter;
  readonly version?: () => string | number;
}

export function makeCodeAttach(options: PaintOptions = {}): Attach {
  return ({ root, nabi, doc, env, pathOfKey, onDispose }) => {
    const view = root.ownerDocument.defaultView;
    let frame = 0;
    let composing = false;
    let painted = new WeakMap<Element, string>();
    const controls = new Map<Element, ReturnType<typeof attachCodeCopy>>();
    const clearControls = (): void => {
      for (const control of controls.values()) control.dispose();
      controls.clear();
    };
    onDispose(clearControls);

    const sweep = (): void => {
      frame = 0;
      if (composing) return;
      const selection = nabi.getSelection();
      const selectedHolder = isObjectSelection(doc(), selection, env) ? nodeAt(doc(), selection.anchor.path) : null;
      const selectedWrapper = selectedHolder?._id
        ? root.querySelector(`[data-key="${selectedHolder._id.replace(/["\\]/g, '\\$&')}"]`)
        : null;
      const domSelection = root.ownerDocument.getSelection();
      const active = root.ownerDocument.activeElement;
      const ownsSelection =
        (active === root || root.contains(active)) &&
        domSelection !== null &&
        selectedWrapper?.contains(domSelection.anchorNode) &&
        selectedWrapper.contains(domSelection.focusNode);
      let repainted = false;
      for (const [el, control] of controls) {
        if (!root.contains(el) || !el.querySelector(':scope > .nabi-code-copy')) {
          control.dispose();
          controls.delete(el);
        }
      }
      for (const box of codeBoxes(doc())) {
        if (typeof box._id !== 'string') continue;
        const el = root.querySelector(`[data-key="${box._id.replace(/["\\]/g, '\\$&')}"]`);
        if (!el) continue;
        const source = sourceOf(box);
        if (source === '' && (el.textContent ?? '').includes(ZERO_WIDTH)) continue;
        let code = el.querySelector(':scope > code');
        if (!code) {
          code = root.ownerDocument.createElement('code');
          while (el.firstChild) code.append(el.firstChild);
          el.append(code);
        }
        if (!controls.has(el)) {
          const key = box._id;
          controls.set(
            el,
            attachCodeCopy(
              el,
              () => {
                const current = codeBoxes(doc()).find((node) => node._id === key);
                return current ? sourceOf(current) : '';
              },
              () => hostOf(nabi).locale(),
            ),
          );
        }
        controls.get(el)?.refresh();
        const lang = typeof box.a?.['lang'] === 'string' ? (box.a['lang'] as string) : null;
        const signature = `${options.version?.() ?? ''}\u0000${lang ?? ''}\u0000${source}`;
        if (painted.get(el) === signature) continue;

        const tokens = tokensFor(source, lang, options.highlight);
        const sel = nabi.getSelection();
        const path = pathOfKey(box._id);
        const inBox = path !== null && samePath(sel.focus.path, path) && samePath(sel.anchor.path, path);
        applyTokens(code, tokens);
        repainted = true;
        if (inBox) restoreCaretIn(code, { start: sel.anchor.offset, end: sel.focus.offset });
        painted.set(el, signature);
      }
      if (repainted && ownsSelection && selectedWrapper?.isConnected && sameSelection(selection, nabi.getSelection())) {
        try {
          domSelection.setBaseAndExtent(
            selectedWrapper,
            selection.anchor.offset === 0 ? 0 : selectedWrapper.childNodes.length,
            selectedWrapper,
            selection.focus.offset === 0 ? 0 : selectedWrapper.childNodes.length,
          );
        } catch {}
      }
    };

    const schedule = (): void => {
      if (composing || frame !== 0) return;
      frame = view?.requestAnimationFrame ? view.requestAnimationFrame(sweep) : 0;
      if (frame === 0) sweep();
    };

    const onCompositionStart = (): void => {
      composing = true;
    };
    const onCompositionEnd = (): void => {
      composing = false;
      schedule();
    };
    const onBlur = (): void => {
      if (!composing) return;
      composing = false;
      schedule();
    };

    root.addEventListener('compositionstart', onCompositionStart);
    root.addEventListener('compositionend', onCompositionEnd);
    root.addEventListener('blur', onBlur);
    const stop = nabi.onChange((change) => {
      if (change.doc) painted = new WeakMap<Element, string>();
      schedule();
    });
    sweep();

    return () => {
      stop();
      clearControls();
      root.removeEventListener('compositionstart', onCompositionStart);
      root.removeEventListener('compositionend', onCompositionEnd);
      root.removeEventListener('blur', onBlur);
      if (frame !== 0) view?.cancelAnimationFrame?.(frame);
    };
  };
}

export const codeAttach: Attach = makeCodeAttach();
