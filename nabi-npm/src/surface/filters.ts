import { parseNodes, type ParseNode } from '../html/index.js';
import { $assertIoFilter, makeBuiltinFilters, type IoFilter, type MdEnv } from '../io/index.js';
import type { Registry } from '../wing/index.js';

export interface FilterListOptions {
  readonly registry: Registry;
  readonly extra?: readonly IoFilter[];
  readonly parse?: (html: string) => readonly ParseNode[];
  readonly allowLocalUrls?: boolean;
}

export function mdEnvOf(registry: Registry, allowLocalUrls?: boolean): MdEnv {
  return {
    has: (w) => registry.wingOf(w) !== null || registry.ownerOf(w) !== null,
    hasValue: (w, value) => registry.wingOf(w)?.currentValue?.({ w, a: { v: value }, ch: [] }) === value,
    ...(allowLocalUrls ? { allowLocalUrls: true } : {}),
  };
}

export function ioFiltersOf(options: FilterListOptions): readonly IoFilter[] {
  const { registry } = options;
  const extraCount = options.extra?.length ?? 0;
  const filters = [
    ...(options.extra ?? []),
    ...registry.ioFilters,
    ...makeBuiltinFilters({
      env: registry.env,
      ...(registry.claim ? { claim: registry.claim } : {}),
      parse: options.parse ?? parseNodes,
      md: mdEnvOf(registry, options.allowLocalUrls),
      ...(options.allowLocalUrls ? { allowLocalUrls: true } : {}),
    }),
  ];
  const reserved = new Set(['nabi', 'html', 'markdown', 'text']);
  const seen = new Set<string>();
  for (const [index, filter] of filters.entries()) {
    $assertIoFilter(filter);
    if (index < extraCount && reserved.has(filter.id)) {
      throw new Error(`IO filter id "${filter.id}" is reserved by a built-in format`);
    }
    if (seen.has(filter.id)) throw new Error(`IO filter id "${filter.id}" is duplicated`);
    seen.add(filter.id);
  }
  return filters;
}
