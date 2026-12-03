const CODES = [
  'en', 'ko', 'ja', 'zh', 'de', 'fr', 'es', 'pt', 'ru', 'ar', 'hi', 'bn', 'ur', 'id',
  'fa', 'mr', 'vi', 'te', 'ha', 'tr', 'sw', 'ta', 'th', 'it',
] as const

export type LocaleCode = (typeof CODES)[number]

export const localeCodes: LocaleCode[] = [...CODES]

export const DEFAULT_LOCALE: LocaleCode = 'en'
