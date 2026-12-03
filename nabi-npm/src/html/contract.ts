import type { ElementNode } from '../schema/types.js';
import type { SchemaEnv } from '../schema/env.js';

export type HtmlAttrs = Readonly<Record<string, string | undefined>>;

export interface HtmlContext {
  element(tag: string, inner: string, attrs?: HtmlAttrs): string;
  wrap(tag: string, inner: string, attrs?: HtmlAttrs): string;
  escape(text: string): string;
  url(raw: string | undefined): string | null;
  src(raw: string | undefined): string | null;
  filled(inner: string): string;
  readonly keys: boolean;
  readonly ordinal?: number;
}

export type HtmlBuilder = (node: ElementNode, children: () => string, ctx: HtmlContext) => string;

export type HtmlBuilders = Readonly<Record<string, HtmlBuilder>>;

export type HtmlAppendix = (nodes: readonly ElementNode[], ctx: HtmlContext) => string;
export type HtmlAppendices = Readonly<Record<string, HtmlAppendix>>;

export interface HtmlOptions {
  readonly env: SchemaEnv;
  readonly builders?: HtmlBuilders;
  readonly allowLocalUrls?: boolean;
  readonly appendices?: HtmlAppendices;
  readonly ordinals?: ReadonlyMap<ElementNode, number>;
}
