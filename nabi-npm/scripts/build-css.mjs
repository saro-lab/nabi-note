import { cpSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HEADER = '/* nabi-note — 코어 시트 + wing 시트. scripts/build-css.mjs 가 냈다. 손으로 고치지 마라. */';

export function nabiCss(sheets) {
  const seen = new Set();
  const kept = [];
  for (const sheet of sheets) {
    const text = typeof sheet === 'string' ? sheet.trim() : '';
    if (text === '' || seen.has(text)) continue;
    seen.add(text);
    kept.push(text);
  }
  return `${HEADER}\n${kept.join('\n\n')}\n`;
}

async function main() {
  const dist = new URL('../dist/', import.meta.url);
  const { CORE_CSS, collectSheets, defaultWings, makeRegistry } = await import(new URL('index.js', dist));
  const css = nabiCss(collectSheets(makeRegistry(defaultWings), CORE_CSS)).replace(
    /url\("file:[^"]*\/icons\/([^"/]+)"\)/g,
    'url("./icons/$1")',
  );
  cpSync(new URL('../src/style/icons/', import.meta.url), new URL('icons/', dist), { recursive: true });
  const out = fileURLToPath(new URL('nabi.css', dist));
  writeFileSync(out, css);
  console.log(`built ${out} (${css.length} bytes)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
