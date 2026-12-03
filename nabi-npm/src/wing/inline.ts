import { $isBuiltinWing } from '../schema/env.js';
import type { HtmlAppendix } from '../html/index.js';
import type { MdAppendix } from '../io/index.js';
import type { Wing } from './contract.js';

export interface InlineTerminalDecl {
  readonly appendix?: HtmlAppendix;
  readonly mdAppendix?: MdAppendix;
}

const INLINE_TERMINAL = Symbol('nabi.inlineTerminal');

export function $markInlineTerminal(wing: Wing, decl: InlineTerminalDecl = {}): void {
  Object.defineProperty(wing, INLINE_TERMINAL, {
    value: Object.freeze({ ...decl }),
    enumerable: true,
    configurable: true,
  });
}

export function $inlineTerminalOf(wing: Wing): InlineTerminalDecl | undefined {
  if (wing.place !== 'void' || !$isBuiltinWing(wing)) return undefined;
  return (wing as { readonly [INLINE_TERMINAL]?: InlineTerminalDecl })[INLINE_TERMINAL];
}
