import { DICTIONARY, type Dictionary, type LocaleText } from './dict.js';
import { FALLBACK_LOCALE, normalizedLocale } from './normalize.js';
import { localeValue, type LocaleInput } from './state.js';

export const FALLBACK = FALLBACK_LOCALE;

export function localeOf(raw: string | undefined | null): string {
  return normalizedLocale(raw);
}

function fill(text: string, vars: Readonly<Record<string, string | number>> | undefined): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = vars[name];
    return value === undefined ? whole : String(value);
  });
}

function pick(entry: LocaleText | undefined, locale: string): string | undefined {
  if (!entry) return undefined;
  return entry[locale] ?? entry[FALLBACK];
}

export function fromRecord(entry: LocaleText | undefined, locale: string): string | undefined {
  return pick(entry, localeOf(locale));
}

export function translate(
  key: string,
  locale: string,
  dictionary: Dictionary = DICTIONARY,
  vars?: Readonly<Record<string, string | number>>,
): string {
  const text = pick(dictionary[key], localeOf(locale));
  return fill(text ?? key, vars);
}

export interface Translator {
  readonly locale: string;
  onChange?(listener: () => void): () => void;
  t(key: string, vars?: Readonly<Record<string, string | number>>): string;
  pick(entry: LocaleText | undefined, fallbackKey: string): string;
}

export function makeTranslator(rawLocale?: LocaleInput, extra?: Dictionary): Translator {
  const locale = (): string => localeOf(localeValue(rawLocale));
  const dictionary: Dictionary = extra ? { ...DICTIONARY, ...extra } : DICTIONARY;
  return {
    get locale() {
      return locale();
    },
    ...(rawLocale && typeof rawLocale === 'object'
      ? { onChange: (listener: () => void) => rawLocale.onChange(listener) }
      : {}),
    t: (key, vars) => translate(key, locale(), dictionary, vars),
    pick: (entry, fallbackKey) => fromRecord(entry, locale()) ?? translate(fallbackKey, locale(), dictionary),
  };
}
