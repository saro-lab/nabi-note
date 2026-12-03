import type { EditRun } from './myers.js';

export interface CharRange {
  readonly start: number;
  readonly end: number;
}

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function tokenAt(source: string, i: number): { readonly src: string; readonly text: string } {
  if (source[i] === '&') {
    const m = /^&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/.exec(source.slice(i, i + 12));
    if (m) {
      const body = m[1] as string;
      if (body.startsWith('#')) {
        const hex = body[1] === 'x' || body[1] === 'X';
        const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          return { src: m[0], text: String.fromCodePoint(code) };
        }
      } else if (NAMED[body] !== undefined) {
        return { src: m[0], text: NAMED[body] as string };
      }
    }
  }
  const cp = source.codePointAt(i) as number;
  const src = String.fromCodePoint(cp);
  return { src, text: src };
}

function walk(html: string, onTag: (src: string) => void, onToken: (src: string, text: string) => void): void {
  let i = 0;
  while (i < html.length) {
    if (html[i] === '<') {
      const end = html.indexOf('>', i);
      if (end < 0) {
        onTag(html.slice(i));
        return;
      }
      const tag = html.slice(i, end + 1);
      if (/^<br(?:\s[^>]*)?\s*\/?\s*>$/i.test(tag)) onToken(tag, '\n');
      else onTag(tag);
      i = end + 1;
      continue;
    }
    const token = tokenAt(html, i);
    onToken(token.src, token.text);
    i += token.src.length;
  }
}

export function htmlText(html: string): string {
  let out = '';
  walk(
    html,
    () => {},
    (_src, text) => {
      out += text;
    },
  );
  return out;
}

export function htmlTextFormats(html: string): readonly string[] {
  const formats: string[] = [];
  const stack: string[] = [];
  let format = '';
  const refresh = (): void => {
    format = stack.length > 1 ? stack.slice(1).join('\u001f') : '';
  };
  walk(
    html,
    (src) => {
      if (/^<\/[a-z][a-z0-9]*>$/.test(src)) {
        stack.pop();
        refresh();
        return;
      }
      if (!/^<[a-z][a-z0-9]*(?:\s|>|\/)/.test(src) || src.endsWith('/>')) return;
      stack.push(src);
      refresh();
    },
    (_src, text) => {
      for (const _codePoint of text) formats.push(format);
    },
  );
  return formats;
}

export function paintHtml(html: string, ranges: readonly CharRange[], className: string): string {
  if (ranges.length === 0) return html;
  const open = `<span class="${className}">`;
  const close = '</span>';
  let out = '';
  let pos = 0;
  let r = 0;
  let painting = false;

  const inside = (): boolean => {
    while (r < ranges.length && pos >= (ranges[r] as CharRange).end) r += 1;
    const range = ranges[r];
    return range !== undefined && pos >= range.start && pos < range.end;
  };
  const setPainting = (want: boolean): void => {
    if (want === painting) return;
    out += want ? open : close;
    painting = want;
  };

  walk(
    html,
    (src) => {
      setPainting(false);
      out += src;
    },
    (src, text) => {
      setPainting(inside());
      out += src;
      pos += [...text].length;
    },
  );
  setPainting(false);
  return out;
}

export function changedRanges(runs: readonly EditRun[]): { readonly del: CharRange[]; readonly ins: CharRange[] } {
  const del: CharRange[] = [];
  const ins: CharRange[] = [];
  for (const run of runs) {
    if (run.op === 'del') del.push({ start: run.a, end: run.a + run.n });
    if (run.op === 'ins') ins.push({ start: run.b, end: run.b + run.n });
  }
  return { del, ins };
}
