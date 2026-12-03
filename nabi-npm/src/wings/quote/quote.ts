import { DEFAULT_BUILDERS } from '../../html/index.js';
import { caretAt } from '../../caret/index.js';
import { toggleWrap, type OnKey, type Wing } from '../../wing/index.js';
import { blocksBoundaryEscape } from '../../wing/ops.js';
import type { LocaleText } from '../../locale/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';

const QUOTE_NAME: LocaleText = {
  ko: '인용',
  en: 'Quote',
  ja: '引用',
  zh: '引用',
  de: 'Zitat',
  fr: 'Citation',
  es: 'Cita',
  pt: 'Citação',
  ru: 'Цитата',
  ar: 'اقتباس',
  hi: 'उद्धरण',
  bn: 'উদ্ধৃতি',
  ur: 'اقتباس',
  id: 'Kutipan',
};

const QUOTE_ICON = 'quote-quote';

const QUOTE_CSS = `
.nabi-content blockquote {
  margin-inline: 0; padding-inline-start: 1em; border-inline-start: 3px solid var(--nabi-line);
  color: var(--nabi-muted);
}
`;

const onKey: OnKey = (intent, doc, sel, env, owner) => blocksBoundaryEscape(intent, doc, sel, env, owner);

export const quoteWing: Wing = {
  w: 'quote',
  place: 'container',
  basic: true,
  holds: 'blocks',
  joinOnDelete: true,
  onKey,
  toHtml: DEFAULT_BUILDERS['quote'],
  toMd: (_node, ctx) => ctx.children('\n\n', '> '),
  commands: {
    toggleQuote: (doc, sel, _args, env) => {
      const r = toggleWrap(doc, sel, 'quote', env);
      return { doc: r.doc, selection: caretAt(r.caret) };
    },
  },
  inputRules: [{ trigger: 'space', pattern: /^>$/, run: () => ({ name: 'toggleQuote' }) }],
  button: {
    group: 'container',
    icon: QUOTE_ICON,
    label: QUOTE_NAME,
    action: { kind: 'command', command: 'toggleQuote' },
  },
  styles: QUOTE_CSS,
};

$markBuiltinAttrOwner(quoteWing, ['quote']);
