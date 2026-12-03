export interface EditRun {
  readonly op: 'eq' | 'del' | 'ins';
  readonly a: number;
  readonly b: number;
  readonly n: number;
}

const MAX_D = 1024;

function runsOf(ops: readonly ('eq' | 'del' | 'ins')[]): EditRun[] {
  const out: EditRun[] = [];
  let a = 0;
  let b = 0;
  let i = 0;
  while (i < ops.length) {
    const op = ops[i] as 'eq' | 'del' | 'ins';
    let n = 0;
    while (i < ops.length && ops[i] === op) {
      n += 1;
      i += 1;
    }
    out.push({ op, a, b, n });
    if (op !== 'ins') a += n;
    if (op !== 'del') b += n;
  }
  return out;
}

export function diffSeq<T>(
  rawA: readonly T[],
  rawB: readonly T[],
  same: (x: T, y: T) => boolean = (x, y) => x === y,
): readonly EditRun[] {
  let head = 0;
  while (head < rawA.length && head < rawB.length && same(rawA[head] as T, rawB[head] as T)) head += 1;
  let tail = 0;
  while (
    tail < rawA.length - head &&
    tail < rawB.length - head &&
    same(rawA[rawA.length - 1 - tail] as T, rawB[rawB.length - 1 - tail] as T)
  ) {
    tail += 1;
  }
  const a = rawA.slice(head, rawA.length - tail);
  const b = rawB.slice(head, rawB.length - tail);
  const n = a.length;
  const m = b.length;

  const ops: ('eq' | 'del' | 'ins')[] = [];
  for (let i = 0; i < head; i += 1) ops.push('eq');

  if (n + m > 0) {
    for (const op of middleOps(a, b, same)) ops.push(op);
  }

  for (let i = 0; i < tail; i += 1) ops.push('eq');
  return runsOf(ops);
}

function middleOps<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): ('eq' | 'del' | 'ins')[] {
  const n = a.length;
  const m = b.length;
  if (n === 0) return new Array<'ins'>(m).fill('ins');
  if (m === 0) return new Array<'del'>(n).fill('del');

  const max = Math.min(n + m, MAX_D);
  const offset = n + m;
  const v = new Int32Array(2 * (n + m) + 1);
  const trace: Int32Array[] = [];
  let found = -1;

  for (let d = 0; d <= max && found < 0; d += 1) {
    trace.push(v.slice(Math.max(0, offset - d - 1), offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x: number;
      if (k === -d || (k !== d && (v[offset + k - 1] as number) < (v[offset + k + 1] as number))) {
        x = v[offset + k + 1] as number;
      } else {
        x = (v[offset + k - 1] as number) + 1;
      }
      let y = x - k;
      while (x < n && y < m && same(a[x] as T, b[y] as T)) {
        x += 1;
        y += 1;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
  }

  if (found < 0) {
    return [...new Array<'del'>(n).fill('del'), ...new Array<'ins'>(m).fill('ins')];
  }

  const reversed: ('eq' | 'del' | 'ins')[] = [];
  let x = n;
  let y = m;
  for (let d = found; d >= 1; d -= 1) {
    const snap = trace[d] as Int32Array;
    const base = Math.max(0, offset - d - 1);
    const at = (k: number): number => snap[offset + k - base] as number;
    const k = x - y;
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const prevK = down ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    const stepX = down ? prevX : prevX + 1;
    while (x > stepX) {
      reversed.push('eq');
      x -= 1;
      y -= 1;
    }
    reversed.push(down ? 'ins' : 'del');
    x = prevX;
    y = prevY;
  }
  while (x > 0) {
    reversed.push('eq');
    x -= 1;
    y -= 1;
  }
  return reversed.reverse();
}
