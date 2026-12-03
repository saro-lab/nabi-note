#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = resolve(web, '..', 'nabi-npm');

// npm.cmd를 shell 없이 spawn하면 Windows에서 EINVAL이 난다(CVE-2024-27980 대응 이후) — js 진입점을 직접 실행해 피한다.
// Spawning npm.cmd without a shell throws EINVAL on Windows (post CVE-2024-27980); running its js entry directly avoids it.
const npmCli = process.platform === 'win32'
  ? join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  : null;
const run = (args, cwd, capture = false) =>
  execFileSync(npmCli ? process.execPath : 'npm', npmCli ? [npmCli, ...args] : args, {
    cwd,
    encoding: 'utf8',
    stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
  });

const log = (message) => console.log(`[pack-note] ${message}`);

log('nabi-note 빌드');
run(['run', 'build'], pkgDir);

for (const name of readdirSync(web)) {
  if (/^nabi-note-.*\.tgz$/.test(name)) {
    rmSync(resolve(web, name));
    log(`옛 압축 패키지 삭제: ${name}`);
  }
}

log('nabi-note 압축 패키지 생성');
const tarball = run(['pack', '--pack-destination', web], pkgDir, true).trim().split('\n').pop().trim();
if (!tarball || !existsSync(resolve(web, tarball))) {
  console.error('[pack-note] npm pack 이 만든 파일을 찾지 못했습니다.');
  process.exit(1);
}
log(`생성됨: ${tarball}`);

rmSync(resolve(web, 'node_modules/nabi-note'), { recursive: true, force: true });

log('nabi-web 에 설치');
run(['install', `nabi-note@file:./${tarball}`], web);
log('완료');
