import { attachCodeCopy } from '../code/controls.js';
import { localeValue, type LocaleInput } from '../locale/index.js';
import { applyTokens, codeSourceOf, tokensFor, type CodeHighlighter } from '../code/index.js';

export const CODE_LANG_ATTR = 'data-nabi-lang';

export function codeLanguageOf(code: Element): string | null {
  const marked = code.parentElement?.getAttribute(CODE_LANG_ATTR);
  if (marked !== null && marked !== undefined && marked !== '') return marked;
  const named = /(?:^|\s)language-([\w+#.-]+)/.exec(code.className);
  return named?.[1] ?? null;
}

export interface CodePaintOptions {
  readonly locale?: LocaleInput;
  readonly highlight?: CodeHighlighter;
}

export function attachCodePaint(root: HTMLElement, options: CodePaintOptions = {}): () => void {
  const selector = 'pre > code';
  const boxes = [...(root.matches(selector) ? [root as Element] : []), ...root.querySelectorAll(selector)];

  const undo: (() => void)[] = [];
  try {
    for (const code of boxes) {
      const pre = code.parentElement!;
      const langBefore = pre.getAttribute(CODE_LANG_ATTR);
      const lang = codeLanguageOf(code);
      if (langBefore === null && lang) {
        pre.setAttribute(CODE_LANG_ATTR, lang);
        undo.push(() => {
          if (pre.getAttribute(CODE_LANG_ATTR) === lang) pre.removeAttribute(CODE_LANG_ATTR);
        });
      }
      const control = attachCodeCopy(
        pre,
        () => codeSourceOf(code),
        () => localeValue(options.locale ?? root.closest('[lang]')?.getAttribute('lang') ?? undefined),
      );
      undo.push(() => control.dispose());
      if (options.locale && typeof options.locale === 'object') undo.push(options.locale.onChange(control.refresh));
      const source = codeSourceOf(code);
      if (source.trim() === '') continue;
      const before = [...code.childNodes];
      const beforeHtml = code.innerHTML;
      const tokens = tokensFor(source, codeLanguageOf(code), options.highlight);
      const current = [...code.childNodes];
      if (
        code.innerHTML !== beforeHtml ||
        current.length !== before.length ||
        current.some((node, at) => node !== before[at])
      )
        continue;
      applyTokens(code, tokens, { filler: false });
      const painted = [...code.childNodes];
      const paintedHtml = code.innerHTML;
      undo.push(() => {
        const current = [...code.childNodes];
        if (
          code.innerHTML !== paintedHtml ||
          current.length !== painted.length ||
          current.some((node, at) => node !== painted[at])
        )
          return;
        code.replaceChildren(...before);
      });
    }
  } catch (error) {
    for (const back of undo.reverse()) {
      try {
        back();
      } catch {}
    }
    throw error;
  }

  return () => {
    for (const back of undo) back();
  };
}
