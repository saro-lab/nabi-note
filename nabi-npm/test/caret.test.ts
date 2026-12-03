import { makeEnv, type ElementNode, type NabiDoc, type NabiNode } from '../src/schema/index.js';
import { deleteRange, positionExists, type EditEnv, type Position } from '../src/doc/index.js';
import {
  caretAt,
  docEnd,
  docStart,
  isCollapsed,
  isObjectSelection,
  makeArmed,
  marksAt,
  ordered,
  samePosition,
  sameSelection,
  selectObject,
  selectionExists,
  stepBackward,
  stepForward,
} from '../src/caret/index.js';
import { done, eq, ok } from './net.js';

const ENV: EditEnv = {
  ...makeEnv({
    voids: ['hr', 'img', 'youtube'],
    lumps: ['hr', 'img', 'youtube', 'table', 'ul', 'ol', 'tl', 'quote', 'details', 'code'],
    blockHolders: ['table', 'tr', 'td', 'ul', 'li', 'ol', 'oli', 'tl', 'tli', 'quote', 'details'],
    inlineHolders: ['summary', 'code'],
    boolAttrs: ['dc', 'o', 'ck'],
  }),
  singleParagraph: new Set(['td']),
};

const p = (ch: readonly NabiNode[], a?: Record<string, string | number>): ElementNode =>
  a ? { w: 'p', a, ch } : { w: 'p', ch };
const el = (w: string, ch: readonly NabiNode[] = [], a?: Record<string, string | number>): ElementNode =>
  a ? { w, a, ch } : { w, ch };
const b = (ch: readonly NabiNode[]): ElementNode => el('b', ch);
const br = (): ElementNode => el('br');
const img = (): ElementNode => el('img', [], { src: '/x.png' });
const wrap = (lump: ElementNode): ElementNode => ({ w: 'p', ch: [lump] });
const at = (path: readonly number[], offset: number): Position => ({ path, offset });
const markNames = (marks: readonly ElementNode[]): string[] => marks.map((m) => m.w);

{
  const d1: NabiDoc = [p([b(['aaa'])])];
  eq('정규화: 마크 앞 문단 처음 = 무마크', markNames(marksAt(d1, at([0], 0), ENV)), []);

  eq('정규화: 마크 끝 = 마크 안', markNames(marksAt(d1, at([0], 3), ENV)), ['b']);

  const d2: NabiDoc = [p(['123', b(['45', br(), '6']), '789'])];
  eq('정규화: 라인 뒤 = 앞 글자의 마크', markNames(marksAt(d2, at([0], 6), ENV)), ['b']);

  const d3: NabiDoc = [p(['abc'])];
  eq('정규화: 문단 처음 = 무마크', markNames(marksAt(d3, at([0], 0), ENV)), []);

  const d4: NabiDoc = [p(['ab', b(['cd'])])];
  eq('정규화: 마크 시작 경계 = 바깥', markNames(marksAt(d4, at([0], 2), ENV)), []);

  const d5: NabiDoc = [p([b(['a']), el('i', ['z'])])];
  eq('정규화: 마크 사이 = 앞 마크', markNames(marksAt(d5, at([0], 1), ENV)), ['b']);

  const d6: NabiDoc = [p([b([el('i', ['x'])])])];
  eq('정규화: 중첩 마크 더미', markNames(marksAt(d6, at([0], 1), ENV)), ['b', 'i']);

  const d7: NabiDoc = [wrap(img())];
  eq('정규화: 래퍼 0 = 무마크', markNames(marksAt(d7, at([0], 0), ENV)), []);
  eq('정규화: 래퍼 1 = 무마크', markNames(marksAt(d7, at([0], 1), ENV)), []);
}

function walkAll(doc: NabiDoc): Position[] {
  const seen: Position[] = [];
  let pos = docStart(doc, ENV);
  ok('걸음: 시작 자리 있음', pos !== null);
  if (!pos) return seen;
  seen.push(pos);
  for (let i = 0; i < 200; i += 1) {
    const next = stepForward(doc, pos as Position, ENV);
    if (samePosition(next, pos as Position)) break;
    seen.push(next);
    pos = next;
  }
  return seen;
}

{
  const cell = el('td', [p(['ab'])]);
  const table = el('table', [el('tr', [cell])]);
  const doc: NabiDoc = [wrap(img()), wrap(img()), wrap(table)];
  const path = walkAll(doc);
  eq('걸음: 물건·표 나열', path, [
    at([0], 0),
    at([0], 1),
    at([1], 0),
    at([1], 1),
    at([2], 0),
    at([2, 0, 0, 0, 0], 0),
    at([2, 0, 0, 0, 0], 1),
    at([2, 0, 0, 0, 0], 2),
    at([2], 1),
  ]);
  const backs: Position[] = [];
  let pos = docEnd(doc, ENV) as Position;
  backs.push(pos);
  for (let i = 0; i < 200; i += 1) {
    const prev = stepBackward(doc, pos, ENV);
    if (samePosition(prev, pos)) break;
    backs.push(prev);
    pos = prev;
  }
  eq('걸음: 뒤로 = 앞으로의 역순', backs, [...path].reverse());
}

{
  const doc: NabiDoc = [p(['ab']), p(['cd'])];
  eq('걸음: 문단 끝 → 다음 문단 처음', stepForward(doc, at([0], 2), ENV), at([1], 0));
  eq('걸음: 문단 처음 → 앞 문단 끝', stepBackward(doc, at([1], 0), ENV), at([0], 2));
  eq('걸음: 문서 처음은 제자리', stepBackward(doc, at([0], 0), ENV), at([0], 0));
  eq('걸음: 문서 끝은 제자리', stepForward(doc, at([1], 2), ENV), at([1], 2));
}

{
  const doc: NabiDoc = [p(['a', br(), 'b'])];
  eq('걸음: 라인 나열', walkAll(doc), [at([0], 0), at([0], 1), at([0], 2), at([0], 3)]);
}

{
  const doc: NabiDoc = [p(['a😀b'])];
  eq('걸음: 서로게이트 앞으로', stepForward(doc, at([0], 1), ENV), at([0], 3));
  eq('걸음: 서로게이트 뒤로', stepBackward(doc, at([0], 3), ENV), at([0], 1));
}

{
  const details = el('details', [el('summary', ['ab']), p(['c'])], { o: 1 });
  const doc: NabiDoc = [wrap(details)];
  eq('걸음: 접기 출입', walkAll(doc), [
    at([0], 0),
    at([0, 0, 0], 0),
    at([0, 0, 0], 1),
    at([0, 0, 0], 2),
    at([0, 0, 1], 0),
    at([0, 0, 1], 1),
    at([0], 1),
  ]);
}

{
  const doc: NabiDoc = [p([]), p([]), p(['a'])];
  eq('걸음: 빈 문단 나열', walkAll(doc), [at([0], 0), at([1], 0), at([2], 0), at([2], 1)]);
}

{
  const doc: NabiDoc = [p(['ab']), wrap(img()), p(['cd'])];

  const objSel = selectObject([1]);
  ok('선택: 물건 골라짐 판별', isObjectSelection(doc, objSel, ENV));
  ok('선택: 물건 선택도 실재', selectionExists(doc, objSel, ENV));
  ok('선택: 접힌 래퍼 0 은 물건 골라짐 아님', !isObjectSelection(doc, caretAt(at([1], 0)), ENV));
  ok('선택: 글 문단 0~1 은 물건 골라짐 아님', !isObjectSelection(doc, { anchor: at([0], 0), focus: at([0], 1) }, ENV));
  ok('선택: 거꾸로 잡아도(1→0) 물건 골라짐', isObjectSelection(doc, { anchor: at([1], 1), focus: at([1], 0) }, ENV));

  const [start, end] = ordered({ anchor: at([2], 1), focus: at([0], 1) });
  eq('선택: ordered 시작', start, at([0], 1));
  eq('선택: ordered 끝', end, at([2], 1));

  const cut = deleteRange(doc, { anchor: at([0], 1), focus: at([2], 1) }, ENV);
  eq('042: 물건 덮은 범위 삭제에 물건도 사라짐', cut.doc, [p(['ad'])]);
  ok('042: 삭제 뒤 캐럿 실재', positionExists(cut.doc, cut.caret, ENV));

  ok('선택: 접힘 판별', isCollapsed(caretAt(at([0], 0))));
  ok('선택: sameSelection', sameSelection(objSel, selectObject([1])));
  ok('선택: sameSelection 다름', !sameSelection(objSel, caretAt(at([1], 0))));
}

{
  let signals = 0;
  const armed = makeArmed(() => {
    signals += 1;
  });
  const bold: ElementNode = { w: 'b', ch: [] };
  const hlY: ElementNode = { w: 'hl', a: { c: 'yellow' }, ch: [] };
  const hlG: ElementNode = { w: 'hl', a: { c: 'green' }, ch: [] };

  ok('예약: 처음은 비어 있다', armed.isEmpty());

  armed.arm(bold);
  ok('예약: b 예약됨', armed.isArmed('b'));
  eq('예약: 신호 1회', signals, 1);

  armed.arm(bold);
  ok('예약: 같은 값 재예약 = 해제', armed.isEmpty());

  armed.arm(hlY);
  armed.arm(hlG);
  eq('예약: 값 교체', armed.peek().plus, [hlG]);

  armed.clear();
  ok('예약: 이동으로 해제', armed.isEmpty());

  armed.arm(bold);
  const applied = armed.takeForInsert([]);
  eq('예약: 입력에 적용', markNames(applied), ['b']);
  ok('예약: 입력 뒤 해제', armed.isEmpty());

  armed.arm(hlG);
  eq(
    '예약: 같은 이름 교체 적용',
    armed.takeForInsert([hlY, bold]).map((m) => JSON.stringify(m.a ?? {})),
    ['{}', JSON.stringify({ c: 'green' })],
  );

  armed.escape('a');
  const escaped = armed.takeForInsert([{ w: 'a', a: { href: 'https://x' }, ch: [] }, bold]);
  eq('예약: escape 로 마크 벗김', markNames(escaped), ['b']);
  ok('예약: escape 소비 뒤 해제', armed.isEmpty());

  armed.escape('b');
  armed.arm(bold);
  eq('예약: 양수가 음수를 지움', armed.peek().minus, []);
  ok('예약: 양수는 남음', armed.isArmed('b'));
  armed.escape('b');
  ok('예약: 음수가 양수를 지움', !armed.isArmed('b'));
  eq('예약: 음수 남음', armed.peek().minus, ['b']);

  armed.clear();
  const after = signals;
  armed.clear();
  eq('예약: 빈 clear 무신호', signals, after);

  eq('예약: 빈 상태 입력 = 기본 그대로', markNames(armed.takeForInsert([bold])), ['b']);
}

done('caret');
