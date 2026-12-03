import { isElement, type AttrValue, type Attrs, type ElementNode } from '../schema/index.js';
import { DEFAULT_BUILDERS, type HtmlBuilder } from '../html/index.js';
import type { InputRule, OnKey, StructureDecl, Wing, WingButton } from './contract.js';

function builderOf(w: string, given?: HtmlBuilder): HtmlBuilder {
  if (given) return given;
  const base = DEFAULT_BUILDERS[w];
  if (base) return base;
  return (_node, children, ctx) => ctx.element('span', children(), { [`data-nabi-${w}`]: '' });
}

export interface SimpleMarkSpec {
  readonly w: string;
  readonly clearable?: boolean;
  readonly toHtml?: HtmlBuilder;
  readonly escapeKeys?: readonly string[];
  readonly button?: WingButton;
  readonly styles?: string;
  readonly inputRules?: readonly InputRule[];
}

export function simpleMark(spec: SimpleMarkSpec): Wing {
  return {
    w: spec.w,
    place: 'mark',
    toHtml: builderOf(spec.w, spec.toHtml),
    attrs: [],
    ...(spec.clearable === true ? { clearable: true } : {}),
    escapeKeys: spec.escapeKeys ?? ['Escape'],
    ...(spec.button ? { button: spec.button } : {}),
    ...(spec.styles ? { styles: spec.styles } : {}),
    ...(spec.inputRules ? { inputRules: spec.inputRules } : {}),
  };
}

export interface ValueMarkSpec {
  readonly w: string;
  readonly key: string;
  readonly values: readonly string[];
  readonly toHtml?: HtmlBuilder;
  readonly escapeKeys?: readonly string[];
  readonly button?: WingButton;
  readonly styles?: string;
  readonly clearable?: boolean;
}

export function valueMark(spec: ValueMarkSpec): Wing {
  const allowed = new Set(spec.values);
  const valueOf = (node: ElementNode): string | undefined => {
    const value = node.a?.[spec.key];
    return typeof value === 'string' && allowed.has(value) ? value : undefined;
  };
  return {
    w: spec.w,
    place: 'mark',
    toHtml: builderOf(spec.w, spec.toHtml),
    attrs: [spec.key],
    ...(spec.clearable === true ? { clearable: true } : {}),
    escapeKeys: spec.escapeKeys ?? ['Escape'],
    currentValue: valueOf,
    repair: (node) => {
      const value = valueOf(node);
      if (value === undefined) return null;
      const same = node.a !== undefined && Object.keys(node.a).length === 1 && node.a[spec.key] === value;
      return same
        ? node
        : { w: node.w, a: { [spec.key]: value }, ch: node.ch, ...(node._id !== undefined ? { _id: node._id } : {}) };
    },
    ...(spec.button ? { button: spec.button } : {}),
    ...(spec.styles ? { styles: spec.styles } : {}),
  };
}

export interface BoxObjectSpec {
  readonly w: string;
  readonly attrs?: Readonly<Record<string, (value: AttrValue) => AttrValue | null>>;
  readonly requires?: readonly string[];
  readonly toHtml?: HtmlBuilder;
  readonly button?: WingButton;
  readonly styles?: string;
  readonly claim?: Wing['claim'];
}

export function boxObject(spec: BoxObjectSpec): Wing {
  const validators = spec.attrs ?? {};
  const needed = spec.requires ?? [];
  const repair = (node: ElementNode): ElementNode | null => {
    if (!node.a) return needed.length === 0 ? node : null;
    const out: Record<string, AttrValue> = {};
    let changed = false;
    for (const [key, value] of Object.entries(node.a)) {
      const validate = validators[key];
      if (!validate) {
        changed = true;
        continue;
      }
      const valid = validate(value);
      if (valid === null) {
        changed = true;
        continue;
      }
      if (valid !== value) changed = true;
      out[key] = valid;
    }
    for (const key of needed) {
      if (out[key] === undefined) return null;
    }
    if (!changed) return node;
    const a: Attrs | undefined = Object.keys(out).length > 0 ? out : undefined;
    return {
      w: node.w,
      ch: node.ch,
      ...(a ? { a } : {}),
      ...(node._id !== undefined ? { _id: node._id } : {}),
    };
  };
  return {
    w: spec.w,
    place: 'void',
    toHtml: builderOf(spec.w, spec.toHtml),
    attrs: Object.keys(validators),
    repair,
    ...(spec.button ? { button: spec.button } : {}),
    ...(spec.styles ? { styles: spec.styles } : {}),
    ...(spec.claim ? { claim: spec.claim } : {}),
  };
}

export interface ListFamilySpec {
  readonly w: string;
  readonly item: string;
  readonly itemDecl?: Partial<StructureDecl>;
  readonly toHtml?: HtmlBuilder;
  readonly itemHtml?: HtmlBuilder;
  readonly repairItem?: (node: ElementNode) => ElementNode;
  readonly onKey?: OnKey;
  readonly button?: WingButton;
  readonly styles?: string;
  readonly inputRules?: readonly InputRule[];
}

export function listFamily(spec: ListFamilySpec): Wing {
  const repair = (node: ElementNode): ElementNode => {
    let changed = false;
    const ch = node.ch.map((child) => {
      if (isElement(child) && child.w === spec.item) return child;
      changed = true;
      return { w: spec.item, ch: [child] } as ElementNode;
    });
    if (!changed) return node;
    return {
      w: node.w,
      ch,
      ...(node.a ? { a: node.a } : {}),
      ...(node._id !== undefined ? { _id: node._id } : {}),
    };
  };

  const itemDecl: StructureDecl = {
    holds: 'blocks',
    attrs: [],
    ...(spec.itemDecl ?? {}),
  };

  return {
    w: spec.w,
    place: 'container',
    holds: 'blocks',
    joinOnDelete: true,
    attrs: [],
    parts: { [spec.item]: itemDecl },
    toHtml: builderOf(spec.w, spec.toHtml),
    partHtml: { [spec.item]: builderOf(spec.item, spec.itemHtml) },
    repair,
    ...(spec.repairItem ? { partRepair: { [spec.item]: spec.repairItem } } : {}),
    ...(spec.onKey ? { onKey: spec.onKey } : {}),
    ...(spec.button ? { button: spec.button } : {}),
    ...(spec.styles ? { styles: spec.styles } : {}),
    ...(spec.inputRules ? { inputRules: spec.inputRules } : {}),
  };
}
