import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dir = join(root, 'test');
const files = readdirSync(dir)
  .filter((name) => name.endsWith('.test.ts'))
  .sort();

// Windows의 `npx.cmd`를 shell 없이 spawn하면 EINVAL이 난다(Node CVE-2024-27980 대응 이후) — tsx loader를 node의 `--import`로 직접 걸어 npx·.cmd를 아예 거치지 않는다.
// Spawning Windows's `npx.cmd` without a shell throws EINVAL (since Node's CVE-2024-27980 fix) — loading the tsx loader directly via node's `--import` sidesteps npx/.cmd entirely.
const tsxLoader = createRequire(import.meta.url).resolve('tsx');

let failed = 0;
for (const name of files) {
  const result = spawnSync(process.execPath, ['--import', tsxLoader, join(dir, name)], { stdio: 'inherit', cwd: root });
  if (result.status !== 0) failed += 1;
}

console.log(`\n그물 ${files.length - failed}/${files.length} 통과`);
process.exit(failed === 0 ? 0 : 1);
