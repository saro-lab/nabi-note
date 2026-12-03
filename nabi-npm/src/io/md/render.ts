import { inlineTerminalsOf, ordinalsOf, renderParagraphHtml, type HtmlOptions } from '../../html/index.js';
import {
  BR,
  P,
  isElement,
  isWrapper,
  type ElementNode,
  type NabiDoc,
  type NabiNode,
  type SchemaEnv,
} from '../../schema/index.js';
import type { MdAppendices, MdBuilders, MdContext } from '../contract.js';

export interface MdOptions {
  readonly env: SchemaEnv;
  readonly builders?: MdBuilders;
  readonly html: HtmlOptions;
  readonly indent?: string;
  readonly appendices?: MdAppendices;
}

const ESCAPE = /[\\`*_~[\]<|]/g;

export function escapeMd(text: string): string {
  return text.replace(ESCAPE, (ch) => `\\${ch}`);
}

const LINE_MARK = /^([ \t]*)(?:([#>+-])|(\d{1,9})([.)]))/;

const guard = (text: string): string =>
  text
    .split('\n')
    .map((line) =>
      line.replace(LINE_MARK, (_m, pad: string, mark: string | undefined, num: string, dot: string) =>
        mark !== undefined ? `${pad}\\${mark}` : `${pad}${num}\\${dot}`,
      ),
    )
    .join('\n');

const indented = (text: string, indent: string): string =>
  indent === ''
    ? text
    : text
        .split('\n')
        .map((line) => (line === '' ? indent.replace(/[ \t]+$/, '') : indent + line))
        .join('\n');

interface Job {
  readonly env: SchemaEnv;
  readonly builders: MdBuilders;
  readonly html: HtmlOptions;
  readonly indent: string;
  readonly ordinals?: ReadonlyMap<ElementNode, number>;
}

const ALIGNS: ReadonlySet<string> = new Set(['l', 'c', 'r']);

function isBlockGrade(w: string, env: SchemaEnv): boolean {
  return w === P || env.lumps.has(w) || env.blockHolders.has(w) || env.inlineHolders.has(w);
}

function joined(nodes: readonly NabiNode[], job: Job, separator: string, indent: string): string {
  const blocks = nodes.some((node) => isElement(node) && isBlockGrade(node.w, job.env));
  const next: Job = indent === '' ? job : { ...job, indent: job.indent + indent };
  const parts: string[] = [];
  for (const node of nodes) {
    const text = renderNode(node, next);
    if (blocks && text === '') continue;
    parts.push(text);
  }
  return indented(parts.join(blocks ? separator : ''), indent);
}

function contextFor(node: ElementNode, job: Job): MdContext {
  return {
    children: (separator = '\n\n', indent = '') => joined(node.ch, job, separator, indent),
    escape: escapeMd,
    html: () => renderParagraphHtml(node, job.html),
    indent: job.indent,
    env: job.env,
    ...(job.ordinals?.has(node) ? { ordinal: job.ordinals.get(node) as number } : {}),
  };
}

function renderNode(node: NabiNode, job: Job): string {
  if (!isElement(node)) return escapeMd(node);
  if (node.w === P) return renderParagraph(node, job);
  if (node.w === BR) return '  \n';
  const builder = Object.prototype.hasOwnProperty.call(job.builders, node.w) ? job.builders[node.w] : undefined;
  if (!builder) return renderParagraphHtml(node, job.html);
  return builder(node, contextFor(node, job));
}

function renderParagraph(p: ElementNode, job: Job): string {
  const align = p.a?.['a'];
  if ((typeof align === 'string' && ALIGNS.has(align)) || p.a?.['dc'] === 1 || p.a?.['small'] === 1) {
    return renderParagraphHtml(p, job.html);
  }
  if (isWrapper(p, job.env)) return joined(p.ch, job, '\n\n', '');

  const inner = joined(p.ch, job, '\n\n', '');
  const h = p.a?.['h'];
  if (typeof h === 'number' && Number.isInteger(h) && h >= 1 && h <= 6) {
    const hashes = '#'.repeat(h);
    return inner === '' ? hashes : `${hashes} ${inner}`;
  }
  return guard(inner);
}

export function renderMarkdown(doc: NabiDoc, options: MdOptions): string {
  const found = inlineTerminalsOf(doc, options.env);
  const ordinals = ordinalsOf(found);
  const job: Job = {
    env: options.env,
    builders: options.builders ?? {},
    html: ordinals ? { ...options.html, ordinals } : options.html,
    indent: options.indent ?? '',
    ...(ordinals ? { ordinals } : {}),
  };
  const blocks: string[] = [];
  for (const node of doc) {
    const text = renderNode(node, job);
    if (text !== '') blocks.push(text);
  }
  const appendices = options.appendices;
  if (appendices) {
    for (const [w, nodes] of found) {
      const appendix = Object.prototype.hasOwnProperty.call(appendices, w) ? appendices[w] : undefined;
      const text = appendix ? appendix(nodes, escapeMd) : '';
      if (text !== '') blocks.push(text);
    }
  }
  return indented(blocks.join('\n\n'), job.indent);
}
