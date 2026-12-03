import { BR, P, type AttrValue, type Attrs, type ElementNode, type NabiNode } from '../../schema/index.js';
import { safeUrl } from '../../html/index.js';

export interface MdEnv {
  has(w: string): boolean;
  hasValue?(w: string, value: string): boolean;
  readonly allowLocalUrls?: boolean;
  readonly footnotes?: ReadonlyMap<string, string>;
}

function node(w: string, a: Record<string, AttrValue | undefined>, ch: readonly NabiNode[]): ElementNode {
  const attrs: Record<string, AttrValue> = {};
  for (const [key, value] of Object.entries(a)) {
    if (value !== undefined) attrs[key] = value;
  }
  return Object.keys(attrs).length > 0 ? { w, a: attrs as Attrs, ch } : { w, ch };
}

const PUNCT = /[\\`*_{}[\]()#+\-.!|~<>]/;

const unescape = (raw: string): string => raw.replace(/\\([\\`*_{}[\]()#+\-.!|~<>])/g, '$1');

const mono = (env: MdEnv): boolean => env.has('tf') && (env.hasValue?.('tf', 'mono') ?? true);

function ticks(text: string, at: number): number {
  let n = 0;
  while (text[at + n] === '`') n += 1;
  return n;
}

function closeAt(text: string, from: number, mark: string, word: boolean): number {
  let i = from;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '`') {
      const run = ticks(text, i);
      const close = text.indexOf('`'.repeat(run), i + run);
      i = close < 0 ? i + run : close + run;
      continue;
    }
    if (text.startsWith(mark, i)) {
      if (/\s/.test(text[i - 1] ?? ' ')) {
        i += 1;
        continue;
      }
      if (word && /\w/.test(text[i + mark.length] ?? '')) {
        i += 1;
        continue;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

interface Link {
  readonly text: string;
  readonly url: string;
  readonly next: number;
}

function linkAt(text: string, at: number): Link | null {
  let depth = 0;
  let i = at;
  for (; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  if (depth !== 0 || text[i] !== ']' || text[i + 1] !== '(') return null;
  const label = text.slice(at + 1, i);

  let round = 1;
  let j = i + 2;
  for (; j < text.length; j += 1) {
    const ch = text[j];
    if (ch === '\\') {
      j += 1;
      continue;
    }
    if (ch === '(') round += 1;
    else if (ch === ')') {
      round -= 1;
      if (round === 0) break;
    }
  }
  if (round !== 0) return null;
  const inner = text.slice(i + 2, j).trim();
  return { text: label, url: unescape(inner.split(/\s+/)[0] ?? ''), next: j + 1 };
}

interface Mark {
  readonly w: string;
  readonly inner: string;
  readonly next: number;
}

function markAt(text: string, at: number, env: MdEnv): Mark | null {
  const two = text.slice(at, at + 2);
  if (two === '**' || two === '__') {
    if (!env.has('b')) return null;
    if (two === '__' && /\w/.test(text[at - 1] ?? '')) return null;
    const close = closeAt(text, at + 2, two, two === '__');
    return close < 0 ? null : { w: 'b', inner: text.slice(at + 2, close), next: close + 2 };
  }
  if (two === '~~') {
    if (!env.has('s')) return null;
    const close = closeAt(text, at + 2, '~~', false);
    return close < 0 ? null : { w: 's', inner: text.slice(at + 2, close), next: close + 2 };
  }
  const one = text[at];
  if (one !== '*' && one !== '_') return null;
  if (!env.has('i')) return null;
  if (text[at + 1] === one || text[at - 1] === one) return null;
  if (one === '_' && /\w/.test(text[at - 1] ?? '')) return null;
  if (/\s/.test(text[at + 1] ?? ' ')) return null;
  const close = closeAt(text, at + 1, one, one === '_');
  return close < 0 ? null : { w: 'i', inner: text.slice(at + 1, close), next: close + 1 };
}

export function parseInline(text: string, env: MdEnv): NabiNode[] {
  const out: NabiNode[] = [];
  let buffer = '';
  const flush = (): void => {
    if (buffer !== '') out.push(buffer);
    buffer = '';
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;

    if (ch === '\\' && PUNCT.test(text[i + 1] ?? '')) {
      buffer += text[i + 1];
      i += 2;
      continue;
    }

    if (ch === '`') {
      const run = ticks(text, i);
      const close = text.indexOf('`'.repeat(run), i + run);
      if (close >= 0) {
        const code = text.slice(i + run, close);
        if (mono(env)) {
          flush();
          out.push(node('tf', { v: 'mono' }, code === '' ? [] : [code]));
        } else buffer += text.slice(i, close + run);
        i = close + run;
        continue;
      }
    }

    if (ch === '!' && text[i + 1] === '[' && env.has('img')) {
      const link = linkAt(text, i + 1);
      const src = link ? safeUrl(link.url, env.allowLocalUrls === true) : null;
      if (link && src !== null) {
        flush();
        out.push(node('img', { src }, []));
        i = link.next;
        continue;
      }
    }

    if (ch === '[' && text[i + 1] === '^' && env.footnotes) {
      const ref = /^\[\^([^\]\s]+)\]/.exec(text.slice(i));
      const t = ref ? env.footnotes.get(ref[1] as string) : undefined;
      if (ref && t !== undefined) {
        flush();
        out.push(node('fn', { t }, []));
        i += ref[0].length;
        continue;
      }
    }

    if (ch === '[' && env.has('a')) {
      const link = linkAt(text, i);
      const href = link ? safeUrl(link.url) : null;
      if (link && href !== null) {
        flush();
        out.push(node('a', { href }, parseInline(link.text, env)));
        i = link.next;
        continue;
      }
    }

    if (ch === '<' && env.has('a')) {
      const auto = /^<(https?:\/\/[^>\s]+)>/.exec(text.slice(i));
      const href = auto ? safeUrl(auto[1]) : null;
      if (auto && href !== null) {
        flush();
        out.push(node('a', { href }, [auto[1] as string]));
        i += auto[0].length;
        continue;
      }
    }

    const mark = markAt(text, i, env);
    if (mark) {
      flush();
      out.push(node(mark.w, {}, parseInline(mark.inner, env)));
      i = mark.next;
      continue;
    }

    if (ch === 'h' && env.has('a') && !/[\w/.]/.test(text[i - 1] ?? '')) {
      const bare = /^https?:\/\/[^\s<>]+/.exec(text.slice(i));
      const raw = bare ? (bare[0] as string).replace(/[.,;:!?)\]}'"]+$/, '') : '';
      const href = raw === '' ? null : safeUrl(raw);
      if (href !== null) {
        flush();
        out.push(node('a', { href }, [raw]));
        i += raw.length;
        continue;
      }
    }

    buffer += ch;
    i += 1;
  }
  flush();
  return out;
}

const FENCE_OPEN = /^ {0,3}(```+|~~~+)[ \t]*([\w+#.-]{1,24})?[ \t]*$/;
const FENCE_CLOSE = /^ {0,3}(```+|~~~+)[ \t]*$/;
const HR = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const QUOTE = /^ {0,3}>/;
const PIPE_ROW = /^ {0,3}\|/;
const DELIM_ROW = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const TASK_ITEM = /^([ \t]*)[-*+][ \t]+\[([ xX])\](?:[ \t]+(.*))?$/;
const BULLET_ITEM = /^([ \t]*)[-*+](?:[ \t]+(.*))?$/;
const ORDERED_ITEM = /^([ \t]*)\d{1,9}[.)](?:[ \t]+(.*))?$/;

const ITEM_OF: Readonly<Record<string, string>> = { ul: 'li', ol: 'oli', tl: 'tli' };

interface BlockCtx {
  readonly env: MdEnv;
  readonly quote: boolean;
}

interface Block {
  readonly node: ElementNode;
  readonly next: number;
}

interface Item {
  readonly indent: number;
  readonly kind: string;
  readonly checked: boolean;
  readonly text: string;
}

const widthOf = (raw: string): number => raw.replace(/\t/g, '    ').length;

function itemAt(line: string, env: MdEnv): Item | null {
  if (HR.test(line)) return null;
  const task = TASK_ITEM.exec(line);
  if (task && env.has('tl')) {
    return {
      indent: widthOf(task[1] ?? ''),
      kind: 'tl',
      checked: (task[2] ?? '').toLowerCase() === 'x',
      text: task[3] ?? '',
    };
  }
  const ordered = ORDERED_ITEM.exec(line);
  if (ordered && env.has('ol')) {
    return { indent: widthOf(ordered[1] ?? ''), kind: 'ol', checked: false, text: ordered[2] ?? '' };
  }
  const bullet = BULLET_ITEM.exec(line);
  if (bullet && env.has('ul')) {
    return { indent: widthOf(bullet[1] ?? ''), kind: 'ul', checked: false, text: bullet[2] ?? '' };
  }
  return null;
}

function foldList(items: readonly Item[], from: number, env: MdEnv): { node: ElementNode; next: number } {
  const first = items[from] as Item;
  const kind = first.kind;
  const out: ElementNode[] = [];
  let i = from;
  while (i < items.length) {
    const item = items[i] as Item;
    if (item.indent < first.indent) break;
    if (item.indent > first.indent && out.length > 0) {
      const nested = foldList(items, i, env);
      const last = out[out.length - 1] as ElementNode;
      out[out.length - 1] = { ...last, ch: [...last.ch, nested.node] };
      i = nested.next;
      continue;
    }
    if (item.kind !== kind) break;
    out.push(node(ITEM_OF[kind] as string, item.checked ? { ck: 1 } : {}, [{ w: P, ch: parseInline(item.text, env) }]));
    i += 1;
  }
  return { node: { w: kind, ch: out }, next: i };
}

function listAt(lines: readonly string[], at: number, env: MdEnv): Block | null {
  const items: Item[] = [];
  let j = at;
  while (j < lines.length) {
    const item = itemAt(lines[j] as string, env);
    if (!item) break;
    items.push(item);
    j += 1;
  }
  if (items.length === 0) return null;
  const folded = foldList(items, 0, env);
  return { node: folded.node, next: at + folded.next };
}

function cellsOf(line: string): string[] {
  let raw = line.trim();
  if (raw.startsWith('|')) raw = raw.slice(1);
  if (raw.endsWith('|') && !raw.endsWith('\\|')) raw = raw.slice(0, -1);
  const out: string[] = [];
  let buffer = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && raw[i + 1] === '|') {
      buffer += '|';
      i += 1;
      continue;
    }
    if (ch === '|') {
      out.push(buffer.trim());
      buffer = '';
      continue;
    }
    buffer += ch;
  }
  out.push(buffer.trim());
  return out;
}

function tableAt(lines: readonly string[], at: number, env: MdEnv): Block {
  const head = cellsOf(lines[at] as string);
  const row = (cells: readonly string[], th: boolean): ElementNode => ({
    w: 'tr',
    ch: cells.map((cell) => node('td', th ? { th: 1 } : {}, [{ w: P, ch: parseInline(cell, env) }])),
  });
  const rows: ElementNode[] = [row(head, true)];
  let j = at + 2;
  while (j < lines.length && PIPE_ROW.test(lines[j] as string)) {
    const cells = cellsOf(lines[j] as string);
    while (cells.length < head.length) cells.push('');
    rows.push(row(cells, false));
    j += 1;
  }
  return { node: { w: 'table', ch: rows }, next: j };
}

function blockAt(lines: readonly string[], at: number, cx: BlockCtx): Block | null {
  const line = lines[at] as string;
  const env = cx.env;

  const fence = FENCE_OPEN.exec(line);
  if (fence && env.has('code')) {
    const open = fence[1] as string;
    const body: string[] = [];
    let j = at + 1;
    while (j < lines.length) {
      const close = FENCE_CLOSE.exec(lines[j] as string);
      if (close && (close[1] as string)[0] === open[0] && (close[1] as string).length >= open.length) {
        j += 1;
        break;
      }
      body.push(lines[j] as string);
      j += 1;
    }
    const ch: NabiNode[] = [];
    body.forEach((text, index) => {
      if (index > 0) ch.push({ w: BR, ch: [] });
      if (text !== '') ch.push(text);
    });
    return { node: node('code', { lang: fence[2] }, ch), next: j };
  }

  if (env.has('hr') && HR.test(line)) return { node: { w: 'hr', ch: [] }, next: at + 1 };

  const heading = HEADING.exec(line);
  if (heading && env.has('h')) {
    const level = (heading[1] as string).length;
    const text = (heading[2] ?? '').replace(/[ \t]+#+[ \t]*$/, '').trim();
    return { node: { w: P, a: { h: level }, ch: parseInline(text, env) }, next: at + 1 };
  }

  if (!cx.quote && env.has('quote') && QUOTE.test(line)) {
    const body: string[] = [];
    let j = at;
    while (j < lines.length && QUOTE.test(lines[j] as string)) {
      body.push((lines[j] as string).replace(/^ {0,3}> ?/, ''));
      j += 1;
    }
    return { node: { w: 'quote', ch: parseBlocks(body, { env, quote: true }) }, next: j };
  }

  if (env.has('table') && PIPE_ROW.test(line) && at + 1 < lines.length && DELIM_ROW.test(lines[at + 1] as string)) {
    return tableAt(lines, at, env);
  }

  return listAt(lines, at, env);
}

function paragraphOf(lines: readonly string[], env: MdEnv): ElementNode {
  const pieces: string[] = [];
  let current = '';
  for (const raw of lines) {
    let text = raw;
    let hard = false;
    if (/ {2,}$/.test(text)) hard = true;
    text = text.replace(/\s+$/, '');
    if (!hard && text.endsWith('\\')) {
      hard = true;
      text = text.slice(0, -1);
    }
    const piece = text.replace(/^\s+/, '');
    current = current === '' ? piece : `${current} ${piece}`;
    if (hard) {
      pieces.push(current);
      current = '';
    }
  }
  if (current !== '' || pieces.length === 0) pieces.push(current);

  const ch: NabiNode[] = [];
  pieces.forEach((piece, index) => {
    if (index > 0) ch.push({ w: BR, ch: [] });
    ch.push(...parseInline(piece, env));
  });
  return { w: P, ch };
}

function parseBlocks(lines: readonly string[], cx: BlockCtx): ElementNode[] {
  const out: ElementNode[] = [];
  let i = 0;
  while (i < lines.length) {
    if ((lines[i] as string).trim() === '') {
      i += 1;
      continue;
    }
    const block = blockAt(lines, i, cx);
    if (block) {
      out.push(block.node);
      i = block.next;
      continue;
    }
    const buffer: string[] = [];
    while (i < lines.length && (lines[i] as string).trim() !== '' && blockAt(lines, i, cx) === null) {
      buffer.push(lines[i] as string);
      i += 1;
    }
    out.push(paragraphOf(buffer, cx.env));
  }
  return out;
}

const FOOTNOTE_DEF = /^ {0,3}\[\^([^\]\s]+)\]:[ \t]*(.*)$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

function liftFootnotes(lines: readonly string[]): { lines: string[]; footnotes: Map<string, string> } {
  const footnotes = new Map<string, string>();
  const kept: string[] = [];
  let fence: string | null = null;
  for (const line of lines) {
    const opener = FENCE.exec(line)?.[1];
    if (fence !== null) {
      if (opener !== undefined && opener[0] === fence[0] && opener.length >= fence.length) fence = null;
      kept.push(line);
      continue;
    }
    if (opener !== undefined) {
      fence = opener;
      kept.push(line);
      continue;
    }
    const def = FOOTNOTE_DEF.exec(line);
    if (!def) {
      kept.push(line);
      continue;
    }
    const label = def[1] as string;
    const t = unescape(def[2] as string).trim();
    if (t !== '' && !footnotes.has(label)) footnotes.set(label, t);
  }
  return { lines: kept, footnotes };
}

export function parseMarkdown(text: string, env: MdEnv): readonly ElementNode[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (!env.has('fn')) return parseBlocks(lines, { env, quote: false });
  const lifted = liftFootnotes(lines);
  const withNotes: MdEnv = lifted.footnotes.size > 0 ? { ...env, footnotes: lifted.footnotes } : env;
  return parseBlocks(lifted.lines, { env: withNotes, quote: false });
}
