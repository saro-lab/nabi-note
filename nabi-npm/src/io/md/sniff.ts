const SIGNALS: readonly RegExp[] = [
  /^ {0,3}#{1,6}[ \t]/m,
  /^ {0,3}>[ \t]/m,
  /^ {0,3}[-*+][ \t]/m,
  /^ {0,3}\d{1,9}[.)][ \t]/m,
  /^ {0,3}(?:```|~~~)/m,
  /^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/m,
  /^ {0,3}\|.*\n {0,3}\|?[ \t]*:?-+/m,
  /!\[[^\]\n]*\]\([^()\s]+\)/,
  /\[[^\]\n]+\]\([^()\s]+\)/,
  /\*\*[^*\n]+\*\*/,
  /~~[^~\n]+~~/,
];

export function smellsMarkdown(text: string): boolean {
  return SIGNALS.some((signal) => signal.test(text));
}
