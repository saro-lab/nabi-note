import { P, isElement, isWrapper, type ElementNode, type NabiNode } from '../../schema/index.js';
import { $markBuiltinAttrOwner } from '../../schema/env.js';
import { DEFAULT_BUILDERS } from '../../html/index.js';
import { caretAt, isCollapsed, ordered } from '../../caret/index.js';
import type { Command } from '../../editor/index.js';
import { holderLength, nodeAt, replaceAt } from '../../doc/index.js';
import { $setParagraphTargetFilter } from '../../wing/paragraph-target.js';
import { blockOwnerAt, blocksBoundaryEscape, exitWrapper } from '../../wing/ops.js';
import { type OnKey, type Wing } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';
import { attachDetailsOpen } from './attach.js';

const SUMMARY = 'summary';

const DETAILS_NAME: LocaleText = {
  ko: '접기',
  en: 'Details',
  ja: '折りたたみ',
  zh: '折叠块',
  de: 'Klappbox',
  fr: 'Bloc dépliant',
  es: 'Bloque plegable',
  pt: 'Bloco recolhível',
  ru: 'Спойлер',
  ar: 'كتلة قابلة للطي',
  hi: 'फ़ोल्ड ब्लॉक',
  bn: 'ভাঁজযোগ্য ব্লক',
  ur: 'قابلِ تہہ بلاک',
  id: 'Blok lipat',
};

const DETAILS_ICON = 'details-details';

const DETAILS_CSS = `
.nabi-content details {
  border: 1px solid var(--nabi-line); border-radius: var(--nabi-radius, 6px); padding:.4em.8em;
  font-family: var(--nabi-font, var(--nabi-font-fallback)); font-size: calc(1em - .25rem);
}
.nabi-content :is(table, details) details { font-size: inherit; }
.nabi-content details > summary { cursor: pointer; font-weight: 600; }
`;

function repairDetails(node: ElementNode): ElementNode {
  let head: ElementNode | null = null;
  const body: NabiNode[] = [];
  for (const child of node.ch.map(withoutHeading)) {
    if (isElement(child) && child.w === SUMMARY) {
      if (head === null) head = child;
      else body.push({ w: P, ch: child.ch });
      continue;
    }
    body.push(child);
  }
  if (body.length === 0) body.push({ w: P, ch: [] });
  const ch: NabiNode[] = [head ?? { w: SUMMARY, ch: [] }, ...body];
  const same = ch.length === node.ch.length && ch.every((child, i) => child === node.ch[i]);
  if (same) return node;
  return {
    w: node.w,
    ...(node.a ? { a: node.a } : {}),
    ch,
    ...(node._id !== undefined ? { _id: node._id } : {}),
  };
}

function withoutHeading(node: NabiNode): NabiNode {
  if (!isElement(node)) return node;
  const ch = node.ch.map(withoutHeading);
  const strip = node.w === P && node.a?.['h'] !== undefined;
  if (!strip && ch.every((child, index) => child === node.ch[index])) return node;
  const { a: attrs, ...rest } = node;
  const a = { ...attrs };
  if (strip) delete a['h'];
  return { ...rest, ch, ...(Object.keys(a).length ? { a } : {}) };
}

const toggleDetails: Command = (doc, sel, _args, env) => {
  const [start, end] = ordered(sel);
  const a = (start.path[0] ?? 0) as number;
  const b = (end.path[0] ?? a) as number;
  const covered = doc.slice(a, b + 1);
  if (covered.length === 0) return null;

  const boxIn = (block: ElementNode): ElementNode | null => {
    if (!isWrapper(block, env)) return null;
    const inner = block.ch[0];
    return isElement(inner) && inner.w === 'details' ? inner : null;
  };

  if (covered.every((block) => boxIn(block) !== null)) {
    const blocks: ElementNode[] = [];
    for (const block of covered) {
      const box = boxIn(block) as ElementNode;
      for (const child of box.ch) {
        if (!isElement(child)) continue;
        blocks.push(child.w === SUMMARY ? { w: P, ch: child.ch } : child);
      }
    }
    const freed = blocks.length > 0 ? blocks : [{ w: P, ch: [] } as ElementNode];
    const next = [...doc.slice(0, a), ...freed, ...doc.slice(b + 1)];
    return { doc: next, selection: caretAt({ path: [a], offset: 0 }) };
  }

  const box: ElementNode = { w: 'details', a: { o: 1 }, ch: [{ w: SUMMARY, ch: [] }, ...covered] };
  const next = [...doc.slice(0, a), { w: P, ch: [box] } as ElementNode, ...doc.slice(b + 1)];
  return { doc: next, selection: caretAt({ path: [a, 0, 0], offset: 0 }) };
};

const setDetailsOpen: Command = (doc, sel, args) => {
  const [start] = ordered(sel);
  const owner = blockOwnerAt(doc, start.path, 'details');
  const box = owner?.node;
  if (!owner || !box) return null;
  const raw = args['open'];
  const now = box.a?.['o'] === 1;
  const want = raw === undefined ? !now : raw === 1 || raw === '1' || raw === true;
  if (want === now) return null;
  const a = { ...(box.a ?? {}) };
  if (!want) delete a['o'];
  else a['o'] = 1;
  const next: ElementNode = {
    w: 'details',
    ...(Object.keys(a).length > 0 ? { a } : {}),
    ch: box.ch,
    ...(box._id !== undefined ? { _id: box._id } : {}),
  };
  return { doc: replaceAt(doc, owner.path, [next]), selection: sel };
};

const onKey: OnKey = (intent, doc, sel, env, owner) => {
  if (owner.node.w !== SUMMARY) return blocksBoundaryEscape(intent, doc, sel, env, owner);
  if (intent.key !== 'arrow' || !isCollapsed(sel)) return null;
  const dir = intent.dir;
  if (dir !== 'up' && dir !== 'down') return null;
  const path = owner.path.slice(0, -1);
  if (dir === 'down' && nodeAt(doc, path)?.a?.['o'] === 1) return null;
  const offset = dir === 'up' ? 0 : holderLength(owner.node, env);
  return (intent.atVisualEdge ?? sel.focus.offset === offset) ? exitWrapper(doc, path, dir, env) : null;
};

export const detailsWing: Wing = {
  w: 'details',
  place: 'container',
  basic: true,
  holds: 'blocks',
  boolAttrs: ['o'],
  parts: { [SUMMARY]: { holds: 'inline' } },
  toHtml: DEFAULT_BUILDERS['details'],
  partHtml: { [SUMMARY]: DEFAULT_BUILDERS[SUMMARY] },
  repair: repairDetails,
  onKey,
  currentValue: (node) => (node.w === 'details' ? (node.a?.['o'] === 1 ? 'open' : 'shut') : undefined),
  commands: { toggleDetails, setDetailsOpen },
  attach: attachDetailsOpen,
  button: {
    group: 'container',
    shortcut: 'D',
    icon: DETAILS_ICON,
    label: DETAILS_NAME,
    action: { kind: 'command', command: 'toggleDetails' },
  },
  styles: DETAILS_CSS,
};

$markBuiltinAttrOwner(detailsWing, ['details', 'summary']);
$setParagraphTargetFilter(detailsWing, (doc, target, key) => {
  if (key !== 'h') return true;
  for (let depth = 1; depth < target.path.length; depth += 1) {
    if (nodeAt(doc, target.path.slice(0, depth))?.w === 'details') return false;
  }
  return true;
});
