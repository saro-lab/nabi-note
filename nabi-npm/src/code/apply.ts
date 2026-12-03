import { CODE_TOKEN_ATTR, type CodeToken } from './tokens.js';

const FILLER_ATTR = 'data-nabi-filler';

export function codeSourceOf(el: Element): string {
  let out = '';
  for (const node of el.childNodes) {
    if (node.nodeName === 'BR') {
      if (!(node as Element).hasAttribute?.(FILLER_ATTR)) out += '\n';
      continue;
    }
    out += node.textContent ?? '';
  }
  return out;
}

export interface ApplyOptions {
  readonly filler?: boolean;
}

export function applyTokens(el: Element, tokens: readonly CodeToken[], options: ApplyOptions = {}): void {
  const owner = el.ownerDocument;
  const fragment = owner.createDocumentFragment();
  for (const token of tokens) {
    if (token.text === '') continue;
    const lines = token.text.split('\n');
    lines.forEach((line, i) => {
      if (i > 0) fragment.append(owner.createElement('br'));
      if (line === '') return;
      if (token.type === undefined) {
        fragment.append(owner.createTextNode(line));
        return;
      }
      const span = owner.createElement('span');
      span.setAttribute(CODE_TOKEN_ATTR, token.type);
      span.textContent = line;
      fragment.append(span);
    });
  }
  if (
    options.filler !== false &&
    (fragment.childNodes.length === 0 || fragment.lastChild?.nodeName === 'BR' || tokens.at(-1)?.text.endsWith('\n'))
  ) {
    const filler = owner.createElement('br');
    filler.setAttribute(FILLER_ATTR, '');
    fragment.append(filler);
  }
  el.replaceChildren(fragment);
}
