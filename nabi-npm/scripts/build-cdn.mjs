import { cpSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'cdn', 'dist');

export function sampleScript(sample) {
  return [
    '// 생성물 — `demo/sample.ts` 에서 나왔다. 손으로 고치지 마라 (scripts/build-cdn.mjs).',
    '// 데모 페이지와 이 예문이 같은 문서를 쓰게 하는 자리다.',
    `window.NABI_SAMPLE = ${JSON.stringify(sample, null, 2)};`,
    '',
  ].join('\n');
}

function need(path, what) {
  try {
    return readFileSync(path);
  } catch {
    throw new Error(`build:cdn — ${what} 가 없다 (${path}). \`npm run build\` 를 먼저 돌려라.`);
  }
}

async function main() {
  const { makeSample } = await import('../demo/sample.ts');

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  const bundle = join(root, 'dist', 'browser', 'nabi-note.min.js');
  const sheet = join(root, 'dist', 'nabi.css');
  need(bundle, 'CDN 묶음');
  need(sheet, '발행 시트');

  copyFileSync(join(root, 'cdn', 'index.html'), join(out, 'index.html'));
  copyFileSync(join(root, 'cdn', 'cdn.css'), join(out, 'cdn.css'));
  copyFileSync(bundle, join(out, 'nabi-note.min.js'));
  copyFileSync(sheet, join(out, 'nabi.css'));
  cpSync(join(root, 'dist', 'icons'), join(out, 'icons'), { recursive: true });
  writeFileSync(join(out, 'sample.js'), sampleScript(makeSample('나비 노트')));

  const size = (name) => `${(readFileSync(join(out, name)).length / 1024).toFixed(1)}KB`;
  console.log(
    `cdn/dist — nabi-note.min.js ${size('nabi-note.min.js')} · nabi.css ${size('nabi.css')} · ` +
      `sample.js ${size('sample.js')} · index.html ${size('index.html')}`,
  );
}

if (process.argv[1] && process.argv[1].endsWith('build-cdn.mjs')) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
