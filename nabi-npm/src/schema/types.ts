export type AttrValue = string | number;
export type Attrs = Readonly<Record<string, AttrValue>>;

export interface ElementNode {
  readonly w: string;
  readonly a?: Attrs;
  readonly ch: readonly NabiNode[];
  readonly _id?: string;
}

export type NabiNode = ElementNode | string;

export type NabiDoc = readonly ElementNode[];

export function isElement(node: NabiNode | undefined): node is ElementNode {
  return node !== undefined && typeof node !== 'string';
}

export function isText(node: NabiNode | undefined): node is string {
  return typeof node === 'string';
}
