let passed = 0;
let failed = 0;

export function ok(name: string, condition: boolean, detail?: string | string[]): void {
  if (condition) {
    passed += 1;
    return;
  }
  failed += 1;
  console.error(`  x ${name}`);
  const lines = detail === undefined ? [] : typeof detail === 'string' ? [detail] : detail;
  for (const line of lines) console.error(`      ${line}`);
}

export function eq(name: string, actual: unknown, expected: unknown): void {
  const got = JSON.stringify(actual);
  const want = JSON.stringify(expected);
  ok(name, got === want, got === want ? undefined : [`받은 것: ${got}`, `바란 것: ${want}`]);
}

export function done(net: string): void {
  console.log(`${net}: ${passed} 통과, ${failed} 실패`);
  if (failed > 0) process.exit(1);
}
