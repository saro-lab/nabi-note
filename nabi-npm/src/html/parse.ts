import type { NabiDoc } from '../schema/types.js';
import { importDoc, type ImportOptions, type ParseNode } from './import.js';

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

function adopt(source: globalThis.Node): ParseNode | null {
  if (source.nodeType === TEXT_NODE) return { kind: 'text', text: source.textContent ?? '' };
  if (source.nodeType !== ELEMENT_NODE) return null;
  const el = source as Element;
  const attrs: Record<string, string> = {};
  for (const attr of el.attributes) attrs[attr.name.toLowerCase()] = attr.value;
  const children: ParseNode[] = [];
  for (const child of el.childNodes) {
    const kid = adopt(child);
    if (kid !== null) children.push(kid);
  }
  return { kind: 'element', tag: el.tagName.toLowerCase(), attrs, children };
}

export function parseNodes(html: string): ParseNode[] {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const roots: ParseNode[] = [];
  for (const child of parsed.body.childNodes) {
    const kid = adopt(child);
    if (kid !== null) roots.push(kid);
  }
  return roots;
}

export function parseHtml(html: string, options: ImportOptions): NabiDoc {
  return importDoc(parseNodes(html), options);
}
