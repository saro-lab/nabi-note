export interface CodeToken {
  readonly text: string;
  readonly type?: string;
}

export type CodeHighlighter = (code: string, language: string | null) => readonly CodeToken[] | null | undefined;

export const CODE_TOKEN_ATTR = 'data-nabi-token';

export const CODE_TOKEN_TYPES: readonly string[] = [
  'keyword',
  'string',
  'number',
  'comment',
  'function',
  'class',
  'variable',
  'operator',
  'punctuation',
  'tag',
  'attribute',
  'literal',
  'regexp',
  'meta',
];

const C_LIKE = new Set([
  'js',
  'jsx',
  'javascript',
  'ts',
  'tsx',
  'typescript',
  'java',
  'c',
  'cpp',
  'c++',
  'csharp',
  'cs',
  'go',
  'rust',
  'rs',
  'kotlin',
  'swift',
  'php',
  'scala',
  'dart',
]);
const KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  clike: [
    'as',
    'async',
    'await',
    'break',
    'case',
    'catch',
    'class',
    'const',
    'continue',
    'default',
    'delete',
    'do',
    'else',
    'enum',
    'export',
    'extends',
    'finally',
    'for',
    'from',
    'function',
    'if',
    'implements',
    'import',
    'in',
    'instanceof',
    'interface',
    'let',
    'new',
    'of',
    'private',
    'protected',
    'public',
    'readonly',
    'return',
    'static',
    'super',
    'switch',
    'this',
    'throw',
    'try',
    'type',
    'typeof',
    'var',
    'void',
    'while',
    'yield',
    'struct',
    'impl',
    'fn',
    'pub',
    'package',
    'func',
    'defer',
    'go',
    'match',
    'mut',
    'use',
    'namespace',
    'using',
  ],
  python: [
    'and',
    'as',
    'assert',
    'async',
    'await',
    'break',
    'class',
    'continue',
    'def',
    'del',
    'elif',
    'else',
    'except',
    'finally',
    'for',
    'from',
    'global',
    'if',
    'import',
    'in',
    'is',
    'lambda',
    'nonlocal',
    'not',
    'or',
    'pass',
    'raise',
    'return',
    'try',
    'while',
    'with',
    'yield',
  ],
  sql: [
    'select',
    'from',
    'where',
    'insert',
    'into',
    'values',
    'update',
    'set',
    'delete',
    'create',
    'table',
    'drop',
    'alter',
    'join',
    'left',
    'right',
    'inner',
    'outer',
    'on',
    'group',
    'order',
    'by',
    'having',
    'limit',
    'offset',
    'and',
    'or',
    'not',
    'null',
    'as',
    'distinct',
    'union',
  ],
  bash: [
    'if',
    'then',
    'else',
    'elif',
    'fi',
    'for',
    'while',
    'do',
    'done',
    'case',
    'esac',
    'function',
    'return',
    'export',
    'local',
    'echo',
    'cd',
    'source',
    'set',
    'unset',
  ],
};
const LITERALS = new Set(['true', 'false', 'null', 'undefined', 'None', 'True', 'False', 'nil', 'NULL']);

export type CodeDialect = 'clike' | 'python' | 'json' | 'css' | 'markup' | 'sql' | 'bash' | 'plain';

export function dialectOf(language: string | null): CodeDialect {
  const lang = (language ?? '').trim().toLowerCase();
  if (lang === '') return 'plain';
  if (C_LIKE.has(lang)) return 'clike';
  if (lang === 'python' || lang === 'py') return 'python';
  if (lang === 'json' || lang === 'jsonc') return 'json';
  if (lang === 'css' || lang === 'scss' || lang === 'less') return 'css';
  if (lang === 'html' || lang === 'xml' || lang === 'svg' || lang === 'vue') return 'markup';
  if (lang === 'sql') return 'sql';
  if (lang === 'bash' || lang === 'sh' || lang === 'shell' || lang === 'zsh') return 'bash';
  return 'plain';
}

interface Rules {
  readonly lineComment: readonly string[];
  readonly blockComment: readonly [string, string] | null;
  readonly quotes: readonly string[];
  readonly keywords: ReadonlySet<string>;
  readonly callIsFunction: boolean;
}

function rulesOf(dialect: CodeDialect): Rules {
  switch (dialect) {
    case 'clike':
      return {
        lineComment: ['//'],
        blockComment: ['/*', '*/'],
        quotes: ['"', "'", '`'],
        keywords: new Set(KEYWORDS['clike']),
        callIsFunction: true,
      };
    case 'python':
      return {
        lineComment: ['#'],
        blockComment: null,
        quotes: ['"', "'"],
        keywords: new Set(KEYWORDS['python']),
        callIsFunction: true,
      };
    case 'json':
      return { lineComment: [], blockComment: null, quotes: ['"'], keywords: new Set(), callIsFunction: false };
    case 'css':
      return {
        lineComment: ['//'],
        blockComment: ['/*', '*/'],
        quotes: ['"', "'"],
        keywords: new Set(),
        callIsFunction: true,
      };
    case 'sql':
      return {
        lineComment: ['--'],
        blockComment: ['/*', '*/'],
        quotes: ["'", '"'],
        keywords: new Set(KEYWORDS['sql']),
        callIsFunction: false,
      };
    case 'bash':
      return {
        lineComment: ['#'],
        blockComment: null,
        quotes: ['"', "'"],
        keywords: new Set(KEYWORDS['bash']),
        callIsFunction: false,
      };
    default:
      return {
        lineComment: ['//', '#'],
        blockComment: ['/*', '*/'],
        quotes: ['"', "'", '`'],
        keywords: new Set(),
        callIsFunction: false,
      };
  }
}

const NAME_START = /[A-Za-z_$]/;
const NAME_PART = /[A-Za-z0-9_$]/;
const DIGIT = /[0-9]/;
const SPACE = /\s/;
const PUNCTUATION = /[{}[\]();,.:]/;
const OPERATOR = /[+\-*/%=<>!&|^~?@#]/;

function tokenizeMarkup(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  const push = (text: string, type?: string): void => {
    if (text === '') return;
    const last = out[out.length - 1];
    if (last && last.type === type) out[out.length - 1] = { text: last.text + text, ...(type ? { type } : {}) };
    else out.push(type ? { text, type } : { text });
  };
  let i = 0;
  while (i < code.length) {
    if (code.startsWith('<!--', i)) {
      const end = code.indexOf('-->', i + 4);
      const stop = end === -1 ? code.length : end + 3;
      push(code.slice(i, stop), 'comment');
      i = stop;
      continue;
    }
    if (code[i] === '<') {
      const end = code.indexOf('>', i);
      const stop = end === -1 ? code.length : end + 1;
      const tag = code.slice(i, stop);
      const opening = /^<\/?[A-Za-z][\w:-]*/.exec(tag);
      if (opening) {
        push(opening[0], 'tag');
        let rest = tag.slice(opening[0].length);
        const attr = /([A-Za-z_:][\w:.-]*)(\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)?/g;
        let at = 0;
        for (const match of rest.matchAll(attr)) {
          const index = match.index ?? 0;
          push(rest.slice(at, index));
          push(match[1] as string, 'attribute');
          push(match[2] as string, 'operator');
          if (match[3] !== undefined) push(match[3], 'string');
          at = index + match[0].length;
        }
        rest = rest.slice(at);
        const close = /[/]?>$/.exec(rest);
        if (close) {
          push(rest.slice(0, rest.length - close[0].length));
          push(close[0], 'tag');
        } else push(rest);
      } else push(tag, 'tag');
      i = stop;
      continue;
    }
    const next = code.indexOf('<', i);
    const stop = next === -1 ? code.length : next;
    push(code.slice(i, stop));
    i = stop;
  }
  return out;
}

export function tokenize(code: string, language: string | null = null): CodeToken[] {
  if (code === '') return [];
  const dialect = dialectOf(language);
  if (dialect === 'markup') return tokenizeMarkup(code);
  const rules = rulesOf(dialect);
  const out: CodeToken[] = [];
  const push = (text: string, type?: string): void => {
    if (text === '') return;
    const last = out[out.length - 1];
    if (last && last.type === type) out[out.length - 1] = { text: last.text + text, ...(type ? { type } : {}) };
    else out.push(type ? { text, type } : { text });
  };

  let i = 0;
  while (i < code.length) {
    const ch = code[i] as string;

    const line = rules.lineComment.find((mark) => code.startsWith(mark, i));
    if (line !== undefined) {
      const end = code.indexOf('\n', i);
      const stop = end === -1 ? code.length : end;
      push(code.slice(i, stop), 'comment');
      i = stop;
      continue;
    }
    if (rules.blockComment && code.startsWith(rules.blockComment[0], i)) {
      const end = code.indexOf(rules.blockComment[1], i + rules.blockComment[0].length);
      const stop = end === -1 ? code.length : end + rules.blockComment[1].length;
      push(code.slice(i, stop), 'comment');
      i = stop;
      continue;
    }

    if (rules.quotes.includes(ch)) {
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      push(code.slice(i, Math.min(j, code.length)), 'string');
      i = Math.min(j, code.length);
      continue;
    }

    if (SPACE.test(ch)) {
      let j = i;
      while (j < code.length && SPACE.test(code[j] as string)) j += 1;
      push(code.slice(i, j));
      i = j;
      continue;
    }

    if (DIGIT.test(ch) || (ch === '.' && DIGIT.test(code[i + 1] ?? ''))) {
      let j = i;
      while (j < code.length && /[0-9a-fA-FxXoObB._+-]/.test(code[j] as string)) {
        const c = code[j] as string;
        if ((c === '+' || c === '-') && !/[eE]/.test(code[j - 1] ?? '')) break;
        if (c === '.' && !DIGIT.test(code[j + 1] ?? '')) break;
        j += 1;
      }
      push(code.slice(i, j), 'number');
      i = j;
      continue;
    }

    if (NAME_START.test(ch)) {
      let j = i;
      while (j < code.length && NAME_PART.test(code[j] as string)) j += 1;
      const word = code.slice(i, j);
      let type = 'variable';
      if (rules.keywords.has(word) || rules.keywords.has(word.toLowerCase())) type = 'keyword';
      else if (LITERALS.has(word)) type = 'literal';
      else if (/^[A-Z]/.test(word)) type = 'class';
      else if (rules.callIsFunction && /^\s*\(/.test(code.slice(j))) type = 'function';
      push(word, dialect === 'json' && type === 'variable' ? undefined : type);
      i = j;
      continue;
    }

    if (PUNCTUATION.test(ch)) {
      push(ch, 'punctuation');
      i += 1;
      continue;
    }
    if (OPERATOR.test(ch)) {
      let j = i;
      while (j < code.length && OPERATOR.test(code[j] as string)) j += 1;
      push(code.slice(i, j), 'operator');
      i = j;
      continue;
    }
    push(ch);
    i += 1;
  }
  return out;
}

export function tokensFor(source: string, language: string | null, highlight?: CodeHighlighter): CodeToken[] {
  let answer: readonly CodeToken[] | null | undefined;
  try {
    answer = highlight?.(source, language);
  } catch {
    answer = null;
  }
  return usableTokens(answer ?? tokenize(source, language), source);
}

export function usableTokens(answer: readonly CodeToken[] | null | undefined, source: string): CodeToken[] {
  if (!answer || answer.length === 0) return [{ text: source }];
  const joined = answer.reduce((sum, token) => sum + token.text, '');
  if (joined !== source) return [{ text: source }];
  return answer.map((token) =>
    token.type !== undefined && CODE_TOKEN_TYPES.includes(token.type) ? token : { text: token.text },
  );
}
