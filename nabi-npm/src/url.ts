const SAFE_SCHEME = /^https?:$/i;

const LOCAL_URL = /^(?:blob:|data:image\/(?!svg)[a-z0-9.+-]+[;,])/i;

const PROTOCOL_RELATIVE = /^\/\//;

const URL_CONTROL = /[\u0000-\u001f\u007f]/;
const HTML_REFERENCE = /&(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);/i;

function encodedScheme(value: string): boolean {
  const end = value.search(/[/?#]/);
  return HTML_REFERENCE.test(end < 0 ? value : value.slice(0, end));
}

export function safeUrl(raw: string | undefined, allowLocal = false): string | null {
  const source = raw ?? '';
  if (URL_CONTROL.test(source) || source.includes('\\')) return null;
  const value = source.trim();
  if (value === '') return null;
  if (PROTOCOL_RELATIVE.test(value)) return null;
  if (encodedScheme(value)) return null;

  if (/^[./]/.test(value)) return value.includes(':') ? null : value;

  try {
    const url = new URL(value);
    if (SAFE_SCHEME.test(url.protocol)) return url.href;
    return allowLocal && LOCAL_URL.test(value) ? value : null;
  } catch {
    return null;
  }
}

export interface TextLinkPart {
  readonly text: string;
  readonly href?: string;
}

const CLOSING_BRACKETS: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };
const TRAILING_PUNCTUATION = /[.,!?;:'\u2026\u3002\u3001\uff0c\uff01\uff1f\uff1b\uff1a]/;

export function textLinkParts(text: string): TextLinkPart[] {
  const parts: TextLinkPart[] = [];
  let end = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    const start = match.index;
    if (start > 0 && !/[\s([{"'<]/.test(text[start - 1]!)) continue;
    const balance: Record<string, number> = { '(': 0, '[': 0, '{': 0 };
    for (const char of match[0]) {
      if (char in balance) balance[char]! += 1;
      const open = CLOSING_BRACKETS[char];
      if (open) balance[open]! -= 1;
    }
    let length = match[0].length;
    while (length > 0) {
      const last = match[0][length - 1]!;
      if (TRAILING_PUNCTUATION.test(last)) {
        length -= 1;
        continue;
      }
      const open = CLOSING_BRACKETS[last];
      if (!open || balance[open]! >= 0) break;
      balance[open]! += 1;
      length -= 1;
    }
    const label = match[0].slice(0, length);
    const href = safeUrl(label);
    if (href === null) continue;
    if (start > end) parts.push({ text: text.slice(end, start) });
    parts.push({ text: label, href });
    end = start + label.length;
  }
  if (end < text.length) parts.push({ text: text.slice(end) });
  return parts;
}
