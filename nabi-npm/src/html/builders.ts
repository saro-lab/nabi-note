import type { HtmlBuilder, HtmlBuilders } from './contract.js';
import { embedSrc, videoId } from './url.js';
import { language, name, span, text, width } from './values.js';

export const FILLER_ATTR = 'data-nabi-filler';

export const TERMINAL_ATTR = 'data-nabi-terminal';

function mark(tag: string): HtmlBuilder {
  return (_node, children, ctx) => ctx.element(tag, children());
}

function valueMark(tag: string, attr: string, key: string): HtmlBuilder {
  return (node, children, ctx) => ctx.element(tag, children(), { [attr]: name(node.a?.[key]) });
}

export const DEFAULT_BUILDERS: HtmlBuilders = {
  b: mark('b'),
  i: mark('i'),
  u: mark('u'),
  s: mark('s'),
  sub: mark('sub'),
  sup: mark('sup'),

  hl: valueMark('mark', 'data-color', 'c'),
  tc: valueMark('span', 'data-color', 'c'),
  fs: valueMark('span', 'data-nabi-size', 'v'),
  tf: valueMark('span', 'data-nabi-typeface', 'v'),

  a: (node, children, ctx) => {
    const href = ctx.url(text(node.a?.['href']));
    if (href === null) return children();
    const file = text(node.a?.['file']);
    const lump = file !== undefined && file !== '';
    return ctx.element('a', children(), {
      href,
      'data-nabi-file': file,
      ...(file === undefined ? {} : { download: '' }),
      ...(lump && ctx.keys ? { contenteditable: 'false', draggable: 'false' } : {}),
    });
  },

  img: (node, _children, ctx) => {
    const src = ctx.src(text(node.a?.['src']));
    if (src === null) return '';
    return ctx.element('img', '', {
      src,
      alt: '',
      'data-nabi-width': width(node.a?.['w']),
    });
  },
  youtube: (node, _children, ctx) => {
    const id = videoId(text(node.a?.['v']));
    if (id === null) return '';
    return ctx.element('iframe', '', {
      src: embedSrc(id),
      title: 'YouTube',
      allowfullscreen: '',
      loading: 'lazy',
      'data-nabi-width': width(node.a?.['w']),
    });
  },
  hr: (_node, _children, ctx) => ctx.element('hr', ''),

  table: (_node, children, ctx) => ctx.wrap('div', ctx.element('table', children()), { class: 'nabi-scroll' }),
  tr: (_node, children, ctx) => ctx.element('tr', children()),
  td: (node, children, ctx) =>
    ctx.element('td', ctx.filled(children()), {
      colspan: span(node.a?.['colspan']),
      rowspan: span(node.a?.['rowspan']),
    }),

  ul: (_node, children, ctx) => ctx.element('ul', children()),
  li: (_node, children, ctx) => ctx.element('li', ctx.filled(children())),
  ol: (_node, children, ctx) => ctx.element('ol', children()),
  oli: (_node, children, ctx) => ctx.element('li', ctx.filled(children())),
  tl: (_node, children, ctx) => ctx.element('ul', children(), { 'data-nabi-list': 'task' }),
  tli: (node, children, ctx) =>
    ctx.element('li', ctx.filled(children()), { 'data-nabi-checked': node.a?.['ck'] === 1 ? 'true' : 'false' }),

  quote: (_node, children, ctx) => ctx.element('blockquote', children()),
  details: (node, children, ctx) => ctx.element('details', children(), { open: node.a?.['o'] === 1 ? '' : undefined }),
  summary: (_node, children, ctx) => ctx.element('summary', ctx.filled(children())),

  code: (node, children, ctx) => {
    const lang = language(node.a?.['lang']);
    return ctx.element(
      'pre',
      ctx.wrap('code', ctx.filled(children().replaceAll('&nbsp;', ' ')), { class: lang && `language-${lang}` }),
      {
        'data-nabi-lang': lang,
      },
    );
  },
};
