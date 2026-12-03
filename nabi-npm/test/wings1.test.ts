import { cocoon, type ElementNode, type NabiDoc, type NabiNode } from '../src/schema/index.js';
import { positionExists, type Position } from '../src/doc/index.js';
import { caretAt, type Selection } from '../src/caret/index.js';
import { $createNabiWith, createNabiWith, makeRegistry, routeKey, simpleMark, type Wing } from '../src/wing/index.js';
import { hostOf } from '../src/editor/index.js';
import {
  FONT_SIZES,
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
  TYPEFACES,
  alignWing,
  codeWing,
  defaultWings,
  detailsWing,
  headingWing,
  highlightWing,
  linkWing,
  textColorWing,
} from '../src/wings/index.js';
import { attachFileLink } from '../src/wings/link/attach.js';
import { makeSurfaceActions } from '../src/surface/index.js';
import { reachAt, visibleAt } from '../src/ui/visible.js';
import { tinyHtml } from './tiny-html.js';
import { done, eq, ok } from './net.js';

const registry = makeRegistry(defaultWings);
const env = registry.env;

const el = (w: string, ch: readonly NabiNode[] = [], a?: Record<string, string | number>): ElementNode =>
  a ? { w, a, ch } : { w, ch };
const p = (ch: readonly NabiNode[], a?: Record<string, string | number>): ElementNode => el('p', ch, a);
const at = (path: readonly number[], offset: number): Position => ({ path, offset });
const range = (a: Position, b: Position): Selection => ({ anchor: a, focus: b });

const make = (doc: readonly unknown[]) => $createNabiWith(defaultWings, { doc, parseHtml: tinyHtml }).nabi;

function throws(name: string, fn: () => void, wants?: string): void {
  try {
    fn();
    ok(name, false, '던지지 않았다');
  } catch (error) {
    const message = (error as Error).message;
    ok(name, wants === undefined || message.includes(wants), `받은 메시지: ${message}`);
  }
}

ok('defaultWings 가 makeRegistry 를 지난다', registry.wings.length === defaultWings.length);
eq(
  '마크·값 마크·링크가 조립을 갖는다',
  ['b', 'i', 'u', 's', 'sub', 'sup', 'hl', 'tc', 'fs', 'tf', 'a'].every((w) => registry.builders[w] !== undefined),
  true,
);
eq(
  '컨테이너와 부품이 조립을 갖는다',
  ['ul', 'li', 'ol', 'oli', 'tl', 'tli', 'quote', 'details', 'summary', 'code', 'hr'].every(
    (w) => registry.builders[w] !== undefined,
  ),
  true,
);
eq(
  '문단 속성 wing 은 노드를 안 세운다(조립 없음)',
  [headingWing, alignWing].every((w) => w.toHtml === undefined),
  true,
);
eq('lumps 접힘 — 물건 전부 (병합 묶음: 표·이미지·유튜브 포함)', [...env.lumps].sort(), [
  'code',
  'details',
  'float',
  'hr',
  'img',
  'ol',
  'quote',
  'table',
  'tl',
  'ul',
  'youtube',
]);
eq('voids 접힘 — 블록 단말 셋', [...env.voids].sort(), ['hr', 'img', 'youtube']);
eq('inlineHolders 접힘 — 접기 제목과 코드', [...env.inlineHolders].sort(), ['code', 'summary']);
eq('boolAttrs 접힘 — 체크·펼침·표 제목', [...env.boolAttrs].sort(), ['ck', 'o', 'th']);
eq('escapes 접힘 — 링크도 Escape 를 선언한다', registry.escapes.get('Escape')?.includes('a'), true);
ok('ownerOf — 항목은 제 리스트 wing 의 것', registry.ownerOf('tli')?.w === 'tl' && registry.ownerOf('oli')?.w === 'ol');
ok('ownerOf — 접기 제목은 접기 wing 의 것', registry.ownerOf('summary') === detailsWing);
eq('정렬 wing 의 이름은 align, 키는 a (링크 wing 이 이름 a 를 쓴다)', [alignWing.w, alignWing.attrKey], ['align', 'a']);
throws('예약어를 얹으면 묶음째 죽는다', () => makeRegistry([...defaultWings, simpleMark({ w: 'p' })]), '예약어');
throws('같은 이름을 두 번 얹으면 죽는다', () => makeRegistry([...defaultWings, simpleMark({ w: 'b' })]), '중복');
throws(
  '이름 규칙 어긴 커맨드는 죽는다',
  () => makeRegistry([...defaultWings, { ...simpleMark({ w: 'exZ' }), commands: { paint: () => null } } as Wing]),
  '이름 규칙',
);

function roundTrip(name: string, doc: readonly unknown[]): void {
  const source = make(doc);
  const html = source.getHtml();
  const back = make([]);
  back.setHtml(html);
  eq(`왕복 — ${name}`, back.getJson(), source.getJson());
}

roundTrip('마크 여섯', [
  p([
    '맨글 ',
    el('b', ['굵게']),
    el('i', ['기울임']),
    el('u', ['밑줄']),
    el('s', ['취소선']),
    el('sub', ['아래']),
    el('sup', ['위']),
  ]),
]);
roundTrip('형광펜·글자색', [p([el('hl', ['형광'], { c: 'yellow' }), el('tc', ['글자색'], { c: 'coral' })])]);
roundTrip('크기·서체', [p([el('fs', ['크게'], { v: 'lg' }), el('tf', ['세리프'], { v: 'serif' })])]);
roundTrip('링크와 첨부', [
  p([el('a', ['링크'], { href: 'https://example.com/' }), el('a', ['첨부'], { href: '/f/x.png', file: '첨부.png' })]),
]);
roundTrip('제목·정렬·드롭캡', [p(['제목글'], { h: 2 }), p(['가운데'], { a: 'c' }), p(['드롭캡'], { dc: 1 })]);
roundTrip('작은 문단 안의 링크', [p([el('a', ['출처'], { href: 'https://example.com' })], { small: 1 })]);
roundTrip('라인', [p(['첫 줄', el('br'), '둘째 줄'])]);
roundTrip('글머리 목록', [el('ul', [el('li', [p(['하나'])]), el('li', [p(['둘'])])])]);
roundTrip('번호 목록', [el('ol', [el('oli', [p(['하나'])])])]);
roundTrip('체크 목록', [el('tl', [el('tli', [p(['한 일'])], { ck: 1 }), el('tli', [p(['안 한 일'])])])]);
roundTrip('중첩 목록', [el('ul', [el('li', [p(['위']), p([el('ul', [el('li', [p(['속'])])])])])])]);
roundTrip('인용', [el('quote', [p(['인용 글']), p(['둘째 줄'])])]);
roundTrip('접기(펼침)', [el('details', [el('summary', ['제목']), p(['속 글'])], { o: 1 })]);
roundTrip('접기(접힘)', [el('details', [el('summary', ['제목']), p(['속 글'])])]);
roundTrip('코드', [el('code', ['const x = 1', el('br'), 'const y = 2'], { lang: 'ts' })]);
roundTrip('구분선', [el('hr')]);

interface Family {
  readonly list: string;
  readonly item: string;
}
const FAMILIES: readonly Family[] = [
  { list: 'ul', item: 'li' },
  { list: 'ol', item: 'oli' },
  { list: 'tl', item: 'tli' },
];

const listDoc = (fam: Family, count: number): NabiDoc =>
  cocoon(
    [
      p(['앞']),
      el(
        fam.list,
        Array.from({ length: count }, (_, i) => el(fam.item, [p([`항목${i + 1}`])])),
      ),
    ],
    env,
  );

const press = (name: 'backspace' | 'delete' | 'tab' | 'shiftTab' | 'enter', doc: NabiDoc, sel: Selection) =>
  routeKey({ key: name }, doc, sel, env, registry);

for (const fam of FAMILIES) {
  {
    const r = press('backspace', listDoc(fam, 3), caretAt(at([1, 0, 0, 0], 0)));
    ok(`${fam.list} — 첫 항목 첫머리의 백스페이스는 리스트 wing 이 받는다`, r !== null);
    eq(`${fam.list} — 첫 항목이 문단으로 풀려 나온다`, r ? (r.doc[1] as ElementNode).ch[0] : null, '항목1');
    eq(
      `${fam.list} — 나머지 둘은 리스트로 남는다`,
      r ? ((r.doc[2] as ElementNode).ch[0] as ElementNode).ch.length : 0,
      2,
    );
    ok(
      `${fam.list} — 반환 자리가 반환 문서에 실재한다`,
      r !== null && positionExists(cocoon(r.doc, env), r.selection.focus, env),
    );
  }
  {
    const r = press('backspace', listDoc(fam, 3), caretAt(at([1, 0, 1, 0], 0)));
    eq(`${fam.list} — 가운데 항목은 앞 항목과 합쳐진다 (목록이 안 쪼개진다)`, r ? r.doc.length : 0, 2);
    const list = r ? ((r.doc[1] as ElementNode).ch[0] as ElementNode) : null;
    eq(`${fam.list} — 항목이 셋에서 둘로 준다`, list ? list.ch.length : 0, 2);
    eq(
      `${fam.list} — 앞 항목의 글 끝에 이어 붙는다`,
      list ? ((list.ch[0] as ElementNode).ch[0] as ElementNode).ch : null,
      ['항목1항목2'],
    );
    eq(`${fam.list} — 캐럿은 이어 붙은 자리다`, r ? r.selection.focus.offset : -1, 3);
    ok(
      `${fam.list} — 합친 자리가 반환 문서에 실재한다`,
      r !== null && positionExists(cocoon(r.doc, env), r.selection.focus, env),
    );
  }
  {
    const doc = listDoc(fam, 3);
    const r = press('delete', doc, caretAt(at([1, 0, 0, 0], 3)));
    ok(`${fam.list} — 항목 끝의 Delete 를 리스트 wing 이 받는다`, r !== null);
    const list = r ? ((r.doc[1] as ElementNode).ch[0] as ElementNode) : null;
    eq(`${fam.list} — Delete 도 항목을 둘로 줄인다`, list ? list.ch.length : 0, 2);
    eq(
      `${fam.list} — 뒤 항목의 글이 끌려 올라온다`,
      list ? ((list.ch[0] as ElementNode).ch[0] as ElementNode).ch : null,
      ['항목1항목2'],
    );
  }
  {
    const r = press('tab', listDoc(fam, 2), caretAt(at([1, 0, 0, 0], 1)));
    ok(`${fam.list} — 첫 항목의 탭도 리스트가 삼킨다 (pass 가 아니다)`, r !== null);
    eq(`${fam.list} — 첫 항목의 탭은 문서를 안 바꾼다`, r ? r.doc : null, listDoc(fam, 2));
  }
  {
    const r = press('backspace', listDoc(fam, 1), caretAt(at([1, 0, 0, 0], 0)));
    eq(`${fam.list} — 유일 항목이 풀리면 리스트도 사라진다`, r ? r.doc.length : 0, 2);
    ok(`${fam.list} — 리스트 노드가 남지 않는다`, r !== null && !JSON.stringify(r.doc).includes(`"${fam.list}"`));
  }
  {
    const r = press('backspace', listDoc(fam, 2), caretAt(at([1, 0, 0, 0], 1)));
    ok(`${fam.list} — 항목 첫머리가 아니면 코어 몫이다(pass)`, r === null);
  }
}

{
  const doc = listDoc(FAMILIES[0] as Family, 2);
  const r = press('tab', doc, caretAt(at([1, 0, 1, 0], 0)));
  ok('tab — 리스트 wing 이 받는다', r !== null);
  const list = r ? ((r.doc[1] as ElementNode).ch[0] as ElementNode) : null;
  eq('tab — 바깥 리스트의 항목이 하나로 준다', list ? list.ch.length : 0, 1);
  const nested = list ? ((list.ch[0] as ElementNode).ch[1] as ElementNode) : null;
  eq('tab — 앞 항목 속에 같은 가족의 리스트가 선다', nested ? (nested.ch[0] as ElementNode).w : null, 'ul');
  eq('tab — 캐럿은 옮겨간 항목 안', r ? r.selection.focus.path : null, [1, 0, 0, 1, 0, 0, 0]);
  ok('tab — 반환 자리 실재', r !== null && positionExists(cocoon(r.doc, env), r.selection.focus, env));

  const first = press('tab', doc, caretAt(at([1, 0, 0, 0], 0)));
  ok('tab — 첫 항목의 탭도 리스트가 삼킨다', first !== null);
  eq('tab — 첫 항목의 탭은 문서를 안 바꾼다', first ? first.doc : null, doc);

  const back = r ? press('shiftTab', cocoon(r.doc, env), caretAt(at([1, 0, 0, 1, 0, 0, 0], 0))) : null;
  const outer = back ? ((back.doc[1] as ElementNode).ch[0] as ElementNode) : null;
  eq('shiftTab — 항목이 바깥 리스트로 돌아온다', outer ? outer.ch.length : 0, 2);
  eq('shiftTab — 되돌아온 자리가 원래 자리다', back ? back.selection.focus.path : null, [1, 0, 1, 0]);
  ok('shiftTab — 반환 자리 실재', back !== null && positionExists(cocoon(back.doc, env), back.selection.focus, env));
}

{
  const depthOf = (doc: NabiDoc, list: string): number => {
    let deep = 0;
    const walk = (node: NabiNode, at: number): void => {
      if (typeof node === 'string') return;
      const next = node.w === list ? at + 1 : at;
      deep = Math.max(deep, next);
      for (const child of node.ch) walk(child, next);
    };
    for (const block of doc) walk(block, 0);
    return deep;
  };

  for (const family of FAMILIES as readonly Family[]) {
    const doc = listDoc(family, 3);
    const span: Selection = { anchor: at([1, 0, 1, 0], 0), focus: at([1, 0, 2, 0], 1) };

    const inned = press('tab', doc, span);
    ok(`${family.list} — 범위 탭을 리스트가 받는다`, inned !== null);
    eq(`${family.list} — 잡은 둘이 함께 한 겹 들어간다`, inned ? depthOf(inned.doc, family.list) : 0, 2);
    const outer = inned ? ((inned.doc[1] as ElementNode).ch[0] as ElementNode) : null;
    eq(`${family.list} — 바깥에는 첫 항목만 남는다`, outer ? outer.ch.length : 0, 1);
    ok(
      `${family.list} — 범위 탭의 반환 자리 실재`,
      inned !== null &&
        positionExists(cocoon(inned.doc, env), inned.selection.anchor, env) &&
        positionExists(cocoon(inned.doc, env), inned.selection.focus, env),
    );

    const back = inned ? press('shiftTab', cocoon(inned.doc, env), inned.selection) : null;
    eq(`${family.list} — 도로 내어쓰면 처음과 같다`, back ? back.doc : null, doc);
  }
}

{
  const r = press('shiftTab', listDoc(FAMILIES[1] as Family, 2), caretAt(at([1, 0, 0, 0], 0)));
  eq('shiftTab — 맨 층에서는 항목이 문단으로 나온다', r ? (r.doc[1] as ElementNode).ch[0] : null, '항목1');
}

{
  const r = press('enter', listDoc(FAMILIES[0] as Family, 1), caretAt(at([1, 0, 0, 0], 2)));
  const list = r ? ((r.doc[1] as ElementNode).ch[0] as ElementNode) : null;
  eq('엔터 — 항목이 둘로 갈라진다', list ? list.ch.length : 0, 2);
  eq('엔터 — 앞 항목은 캐럿 앞 글자', list ? ((list.ch[0] as ElementNode).ch[0] as ElementNode).ch[0] : null, '항목');
  eq('엔터 — 새 항목은 캐럿 뒤 글자', list ? ((list.ch[1] as ElementNode).ch[0] as ElementNode).ch[0] : null, '1');
  eq('엔터 — 캐럿은 새 항목의 처음', r ? r.selection.focus : null, at([1, 0, 1, 0], 0));
  ok('엔터 — 반환 자리 실재', r !== null && positionExists(cocoon(r.doc, env), r.selection.focus, env));
}

{
  const doc = cocoon([p(['앞']), el('ul', [el('li', [p(['항목1'])]), el('li', [p([])])])], env);
  const r = press('enter', doc, caretAt(at([1, 0, 1, 0], 0)));
  eq('엔터 — 빈 항목은 리스트 밖 문단이 된다', r ? r.doc.length : 0, 3);
  eq('엔터 — 남은 리스트는 항목 하나', r ? ((r.doc[1] as ElementNode).ch[0] as ElementNode).ch.length : 0, 1);
  eq('엔터 — 탈출한 문단이 비어 있다', r ? (r.doc[2] as ElementNode).ch.length : -1, 0);
  ok('엔터 — 반환 자리 실재', r !== null && positionExists(cocoon(r.doc, env), r.selection.focus, env));
}

{
  const doc = cocoon([el('tl', [el('tli', [p(['한 일'])], { ck: 1 })])], env);
  const r = press('enter', doc, caretAt(at([0, 0, 0, 0], 2)));
  const list = r ? ((r.doc[0] as ElementNode).ch[0] as ElementNode) : null;
  eq('엔터 — 앞 항목의 체크는 남는다', list ? (list.ch[0] as ElementNode).a?.['ck'] : null, 1);
  eq('엔터 — 새 항목은 안 한 일이다', list ? (list.ch[1] as ElementNode).a : 'x', undefined);
}

{
  const n = make([p(['하나']), p(['둘'])]);
  n.select(range(at([0], 0), at([1], 1)));
  ok('toggleBulletList 가 돈다', n.applyCommand('toggleBulletList'));
  eq('문단 둘이 항목 둘이 된다', n.getJson(), [
    {
      w: 'p',
      ch: [
        {
          w: 'ul',
          ch: [
            { w: 'li', ch: [{ w: 'p', ch: ['하나'] }] },
            { w: 'li', ch: [{ w: 'p', ch: ['둘'] }] },
          ],
        },
      ],
    },
  ]);
  ok('선택이 범위로 살아남는다', n.getSelection().anchor.path.join('.') !== n.getSelection().focus.path.join('.'));
  ok('다시 누르면 리스트가 풀린다', n.applyCommand('toggleBulletList'));
  eq('풀린 문단이 제자리', n.getJson(), [
    { w: 'p', ch: ['하나'] },
    { w: 'p', ch: ['둘'] },
  ]);
}
{
  const n = make([el('ul', [el('li', [p(['하나'])])])]);
  n.select(caretAt(at([0, 0, 0, 0], 0)));
  ok('toggleOrderedList 가 돈다', n.applyCommand('toggleOrderedList'));
  eq('글머리가 번호로 갈아입는다', n.getJson(), [
    { w: 'p', ch: [{ w: 'ol', ch: [{ w: 'oli', ch: [{ w: 'p', ch: ['하나'] }] }] }] },
  ]);
}
{
  const n = make([p(['할 일'])]);
  n.select(caretAt(at([0], 0)));
  ok('toggleTaskList 가 체크 인자를 받는다', n.applyCommand('toggleTaskList', { ck: 1 }));
  eq('체크된 항목으로 선다', n.getJson(), [
    { w: 'p', ch: [{ w: 'tl', ch: [{ w: 'tli', a: { ck: 1 }, ch: [{ w: 'p', ch: ['할 일'] }] }] }] },
  ]);
}

{
  const n = make([p(['가나다'])]);
  const all = (): boolean => n.select(range(at([0], 0), at([0], 3)));
  all();
  ok('목록 밖 색은 커맨드가 거절한다', n.applyCommand('setHighlight', { c: 'teal' }) === false);
  eq('거절은 문서를 안 건드린다', n.getJson(), [{ w: 'p', ch: ['가나다'] }]);
  ok('목록 안 색은 걸린다', n.applyCommand('setHighlight', { c: 'yellow' }));
  eq('형광펜이 걸렸다', n.getJson(), [{ w: 'p', ch: [{ w: 'hl', a: { c: 'yellow' }, ch: ['가나다'] }] }]);
  ok('다른 값은 교체다', n.applyCommand('setHighlight', { c: 'cyan' }));
  eq('색이 갈렸다', n.getJson(), [{ w: 'p', ch: [{ w: 'hl', a: { c: 'cyan' }, ch: ['가나다'] }] }]);
  ok('같은 값 다시는 토글(벗기)이다', n.applyCommand('setHighlight', { c: 'cyan' }));
  eq('형광펜이 벗겨졌다', n.getJson(), [{ w: 'p', ch: ['가나다'] }]);

  ok('글자색도 자기 목록만 받는다', n.applyCommand('setTextColor', { c: 'yellow' }) === false);
  ok('글자색 목록 안 값은 걸린다', n.applyCommand('setTextColor', { c: 'coral' }));
  ok('크기는 xs·sm·lg·xl 뿐이다', n.applyCommand('setFontSize', { v: 'md' }) === false);
  ok('크기 lg 는 걸린다', n.applyCommand('setFontSize', { v: 'lg' }));
  ok('서체 목록 밖은 거절', n.applyCommand('setTypeface', { v: 'comic' }) === false);
  ok('서체 serif 는 걸린다', n.applyCommand('setTypeface', { v: 'serif' }));
  eq(
    '값 목록은 old 에서 번역해 온 그대로다',
    [HIGHLIGHT_COLORS.length, TEXT_COLORS.length, FONT_SIZES, TYPEFACES],
    [6, 5, ['xs', 'sm', 'lg', 'xl'], ['sans', 'serif', 'mono', 'cursive']],
  );
}
{
  const buttonAction = (wing: Wing): Extract<NonNullable<Wing['button']>['action'], { kind: 'command' }> => {
    const action = wing.button?.action;
    if (action?.kind !== 'command') throw new Error(`${wing.w} 버튼이 command가 아니다`);
    return action;
  };
  const textColor = buttonAction(textColorWing);
  const highlight = buttonAction(highlightWing);

  const colored = make([p([el('tc', ['호박'], { c: 'amber' })])]);
  colored.select(caretAt(at([0], 1)));
  ok('상단 글자색 버튼 — 호박색 안에서는 현재 효과를 벗긴다', colored.applyCommand(textColor.command, textColor.args));
  eq('상단 글자색 버튼 — 첫 색으로 바꾸지 않고 맨몸 글자가 된다', colored.getJson(), [p(['호박'])]);

  const marked = make([p([el('hl', ['주황'], { c: 'orange' })])]);
  marked.select(caretAt(at([0], 1)));
  ok('상단 형광펜 버튼 — 주황색 안에서는 현재 효과를 벗긴다', marked.applyCommand(highlight.command, highlight.args));
  eq('상단 형광펜 버튼 — 첫 색으로 바꾸지 않고 맨몸 글자가 된다', marked.getJson(), [p(['주황'])]);

  const plain = make([p(['글'])]);
  plain.select(caretAt(at([0], 1)));
  ok('상단 글자색 버튼 — 효과가 없으면 기본색을 예약한다', plain.applyCommand(textColor.command, textColor.args));
  plain.applyCommand('insertText', { text: '자' });
  eq('상단 글자색 버튼 — 새 글자에는 첫 색이 걸린다', plain.getJson(), [p(['글', el('tc', ['자'], { c: 'green' })])]);

  const choice = make([p([el('tc', ['호박'], { c: 'amber' })])]);
  choice.select(caretAt(at([0], 1)));
  ok('상황 줄과 같은 일반 색 선택 — 다른 색으로 교체한다', choice.applyCommand('setTextColor', { c: 'green' }));
  eq('일반 색 선택은 상단 버튼의 해제 뜻을 물려받지 않는다', choice.getJson(), [
    p([el('tc', ['호박'], { c: 'green' })]),
  ]);

  const selected = make([p([el('tc', ['호박'], { c: 'amber' })])]);
  selected.select(range(at([0], 0), at([0], 2)));
  ok(
    '상단 글자색 버튼 — 선택 범위의 기존 값 교체 규칙은 유지한다',
    selected.applyCommand(textColor.command, textColor.args),
  );
  eq('선택 범위는 버튼 기본색으로 바뀐다', selected.getJson(), [p([el('tc', ['호박'], { c: 'green' })])]);
}
{
  const said: string[] = [];
  const n = createNabiWith(defaultWings, {
    doc: [p(['가나']), p([])],
    toast: (level, message) => said.push(level),
  }).nabi;

  n.select(caretAt(at([0], 2)));
  ok('포인터 접힘 값 마크 — 거절', n.applyCommand('setHighlight', { c: 'yellow' }, 'pointer') === false);
  ok('포인터 접힘 값 마크 — 예약 없음', hostOf(n).armed.isEmpty());
  eq('포인터 접힘 값 마크 — toast(info)', said, ['info']);
  n.applyCommand('insertText', { text: 'X' });
  eq('이어 친 글자는 맨몸이다', n.getJson()[0], { w: 'p', ch: ['가나X'] });
  n.undo();

  n.select(caretAt(at([0], 1)));
  ok('포인터 접힘 크기 — 문단이 대상이라 돈다', n.applyCommand('setFontSize', { v: 'lg' }, 'pointer'));
  eq('문단 전체가 커졌다', n.getJson()[0], { w: 'p', ch: [{ w: 'fs', a: { v: 'lg' }, ch: ['가나'] }] });
  n.undo();

  n.select(caretAt(at([1], 0)));
  ok('키보드 빈 문단 크기 — 예약', n.applyCommand('setFontSize', { v: 'lg' }, 'keyboard'));
  ok('예약이 섰다', hostOf(n).armed.isArmed('fs'));
  n.select(caretAt(at([1], 0)));
  hostOf(n).armed.clear();
  ok('포인터 빈 문단 크기 — 거절', n.applyCommand('setFontSize', { v: 'lg' }, 'pointer') === false);
  ok('포인터 빈 문단 크기 — 예약 없음', hostOf(n).armed.isEmpty());
  eq('toast 는 두 번 — 포인터 거절만 말한다', said, ['info', 'info']);

  n.select(range(at([0], 0), at([0], 2)));
  ok('포인터 범위 형광펜 — 돈다', n.applyCommand('setHighlight', { c: 'yellow' }, 'pointer'));
  eq('범위가 칠해졌다', n.getJson()[0], { w: 'p', ch: [{ w: 'hl', a: { c: 'yellow' }, ch: ['가나'] }] });
  eq('범위 몸짓 — toast 없음', said.length, 2);
}

{
  const n = make([]);
  n.setHtml('<p><mark data-color="teal">글</mark></p>');
  eq('목록 밖 형광펜은 들여올 때 벗겨진다', n.getJson(), [{ w: 'p', ch: ['글'] }]);
  n.setHtml('<p><mark data-color="pink">글</mark></p>');
  eq('목록 안 형광펜은 들어온다', n.getJson(), [{ w: 'p', ch: [{ w: 'hl', a: { c: 'pink' }, ch: ['글'] }] }]);
  n.setHtml('<p><span data-nabi-size="md">글</span></p>');
  eq('목록 밖 크기도 벗겨진다', n.getJson(), [{ w: 'p', ch: ['글'] }]);
}

{
  const two = (): unknown[] => [p([el('tc', ['초록초록'], { c: 'green' }), el('tc', ['코랄코랄'], { c: 'coral' })])];
  const n = make(two());
  n.select(caretAt(at([0], 4)));
  ok('경계 몸짓 — 앞 조각을 뒤 조각의 색으로', n.applyCommand('setTextColor', { c: 'coral' }, 'pointer'));
  eq('같은 색은 저장값에서 하나로 붙는다', n.getJson(), [
    { w: 'p', ch: [{ w: 'tc', a: { c: 'coral' }, ch: ['초록초록코랄코랄'] }] },
  ]);
  eq('붙은 뒤에는 바꾼 조각이 범위로 남는다', [n.getSelection().anchor.offset, n.getSelection().focus.offset], [0, 4]);
  ok('이어서 다른 색을 고른다', n.applyCommand('setTextColor', { c: 'blue' }, 'pointer'));
  eq('이웃은 안 물든다 — 바꾼 그 조각만 갈아입는다', n.getJson(), [
    {
      w: 'p',
      ch: [
        { w: 'tc', a: { c: 'blue' }, ch: ['초록초록'] },
        { w: 'tc', a: { c: 'coral' }, ch: ['코랄코랄'] },
      ],
    },
  ]);
  ok('되돌리기 한 걸음 ①', n.undo());
  eq('첫 걸음 — 붙었던 코랄로', n.getJson(), [
    { w: 'p', ch: [{ w: 'tc', a: { c: 'coral' }, ch: ['초록초록코랄코랄'] }] },
  ]);
  ok('되돌리기 한 걸음 ②', n.undo());
  eq('둘째 걸음 — 처음 그대로', n.getJson(), two());
}
{
  const n = make([p([el('hl', ['노랑노랑'], { c: 'yellow' }), el('hl', ['분홍분홍'], { c: 'pink' })])]);
  n.select(caretAt(at([0], 2)));
  ok('형광펜 — 앞 조각을 뒤 조각의 색으로', n.applyCommand('setHighlight', { c: 'pink' }, 'pointer'));
  ok('형광펜 — 이어서 다른 색', n.applyCommand('setHighlight', { c: 'cyan' }, 'pointer'));
  eq('형광펜 — 이웃은 안 물든다', n.getJson(), [
    {
      w: 'p',
      ch: [
        { w: 'hl', a: { c: 'cyan' }, ch: ['노랑노랑'] },
        { w: 'hl', a: { c: 'pink' }, ch: ['분홍분홍'] },
      ],
    },
  ]);
}
{
  const n = make([p([el('tc', ['초록초록'], { c: 'green' }), el('tc', ['코랄코랄'], { c: 'coral' })])]);
  n.select(caretAt(at([0], 2)));
  ok('가운데 캐럿 — 이웃과 다른 색으로', n.applyCommand('setTextColor', { c: 'blue' }, 'pointer'));
  eq('그 조각만 갈아입는다', n.getJson(), [
    {
      w: 'p',
      ch: [
        { w: 'tc', a: { c: 'blue' }, ch: ['초록초록'] },
        { w: 'tc', a: { c: 'coral' }, ch: ['코랄코랄'] },
      ],
    },
  ]);
  eq(
    '안 붙었으니 캐럿은 있던 자리 그대로다',
    [n.getSelection().anchor, n.getSelection().focus],
    [at([0], 2), at([0], 2)],
  );
}
{
  const n = make([
    p([el('tc', ['초록'], { c: 'green' }), el('tc', ['코랄'], { c: 'coral' }), el('tc', ['초록'], { c: 'green' })]),
  ]);
  n.select(caretAt(at([0], 1)));
  ok('끊긴 같은 색 — 첫 조각 안에서 색을 바꾼다', n.applyCommand('setTextColor', { c: 'blue' }, 'pointer'));
  eq('건너편 같은 색도, 사이의 코랄도 그대로다', n.getJson(), [
    {
      w: 'p',
      ch: [
        { w: 'tc', a: { c: 'blue' }, ch: ['초록'] },
        { w: 'tc', a: { c: 'coral' }, ch: ['코랄'] },
        { w: 'tc', a: { c: 'green' }, ch: ['초록'] },
      ],
    },
  ]);
}
{
  const n = make([p([el('hl', ['형', el('b', ['광']), '펜'], { c: 'yellow' })])]);
  n.select(caretAt(at([0], 2)));
  ok('굵게 낀 형광펜 — 가운데 캐럿에서 색을 바꾼다', n.applyCommand('setHighlight', { c: 'pink' }, 'pointer'));
  eq('마크가 덮은 글 전체가 갈아입는다', n.getJson(), [
    {
      w: 'p',
      ch: [
        { w: 'hl', a: { c: 'pink' }, ch: ['형'] },
        { w: 'b', ch: [{ w: 'hl', a: { c: 'pink' }, ch: ['광'] }] },
        { w: 'hl', a: { c: 'pink' }, ch: ['펜'] },
      ],
    },
  ]);
}

{
  const n = make([p(['가나다'])]);
  n.select(range(at([0], 0), at([0], 3)));
  ok('스킴 화이트리스트 밖 주소는 거절', n.applyCommand('setLink', { href: 'javascript:alert(1)' }) === false);
  ok('상대 경로는 받는다', n.applyCommand('setLink', { href: '/f/x.png', file: 'x.png' }));
  eq('첨부 이름이 함께 실린다', n.getJson(), [
    { w: 'p', ch: [{ w: 'a', a: { href: '/f/x.png', file: 'x.png' }, ch: ['가나다'] }] },
  ]);
  ok('주소 null 은 링크를 벗긴다', n.applyCommand('setLink', { href: null }));
  eq('링크가 벗겨졌다', n.getJson(), [{ w: 'p', ch: ['가나다'] }]);
  eq('링크는 Escape 로 예약의 음수 방향을 연다', linkWing.escapeKeys, ['Escape']);
}

{
  const n = make([p([el('a', ['가나다'], { href: '/f/x.png', file: 'x.png' })])]);
  n.select(caretAt(at([0], 1)));
  ok('캐럿이 링크 안이면 표시 이름을 바꾼다', n.applyCommand('renameLink', { text: '라마바' }));
  eq('글자가 갈렸다', n.getJson(), [
    { w: 'p', ch: [{ w: 'a', a: { href: '/f/x.png', file: 'x.png' }, ch: ['라마바'] }] },
  ]);

  n.select(range(at([0], 0), at([0], 3)));
  ok(
    '범위가 마크를 꼭 맞게 덮어도(첨부를 통째로 고른 모양) 표시 이름을 바꾼다',
    n.applyCommand('renameLink', { text: '사아자' }),
  );
  eq('통째로 고른 채로도 이름이 갈린다', n.getJson(), [
    { w: 'p', ch: [{ w: 'a', a: { href: '/f/x.png', file: 'x.png' }, ch: ['사아자'] }] },
  ]);
}

{
  const n = make([{ w: 'p', ch: ['앞', { w: 'a', a: { href: '/f/x.txt', file: 'txt' }, ch: ['첨부파일'] }, '뒤'] }]);
  const root = {
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  } as unknown as HTMLElement;
  const stop = attachFileLink({
    root,
    nabi: n,
    doc: hostOf(n).doc,
    env: hostOf(n).env,
    pathOfKey: () => null,
    onDispose: () => undefined,
  });

  const caret = (offset: number): void => void n.select(caretAt(at([0], offset)));
  const span = (): [number, number] => [n.getSelection().anchor.offset, n.getSelection().focus.offset];

  caret(1);
  eq('첨부 앞 경계에는 캐럿이 선다 (이어서 쓸 수 있어야 한다)', span(), [1, 1]);
  caret(5);
  eq('첨부 뒤 경계에도 캐럿이 선다', span(), [5, 5]);
  for (const inside of [2, 3, 4]) {
    caret(inside);
    eq(`첨부 속(${inside})은 통째로 골라진다`, span(), [1, 5]);
  }
  n.select(range(at([0], 0), at([0], 2)));
  eq('스치기만 한 범위도 첨부 끝까지 넓어진다', span(), [0, 5]);

  const actions = makeSurfaceActions({ nabi: n, registry });

  caret(5);
  actions.backspace();
  eq('첨부 뒤 백스페이스는 먼저 통째로 겨눈다', span(), [1, 5]);
  caret(1);
  actions.deleteForward();
  eq('첨부 앞 Delete 도 먼저 통째로 겨눈다', span(), [1, 5]);
  eq('겨누기는 첨부 내용을 바꾸지 않는다', n.getJson(), [
    { w: 'p', ch: ['앞', { w: 'a', a: { href: '/f/x.txt', file: 'txt' }, ch: ['첨부파일'] }, '뒤'] },
  ]);

  actions.backspace();
  eq('겨눈 뒤 한 번 더 누르면 첨부가 통째로 사라진다', n.getJson(), [{ w: 'p', ch: ['앞뒤'] }]);
  stop();
}

{
  const n = make([p(['제목'], { h: 1, a: 'c' }), p(['본문'], { a: 'r' })]);
  eq('제목의 기존 정렬은 정규화에서 제거한다', n.getJson()[0], p(['제목'], { h: 1 }));
  n.select(caretAt(at([0], 0)));
  ok('제목 정렬 명령은 거절한다', !n.applyCommand('setAlign', { value: 'c' }));
  ok('제목에서는 정렬 도구를 숨긴다', !visibleAt(reachAt(hostOf(n).doc(), at([0], 0), registry, env), alignWing));
  n.select(range(at([0], 0), at([1], 2)));
  ok('혼합 선택의 본문은 정렬한다', n.applyCommand('setAlign', { value: 'c' }));
  eq('혼합 선택에서도 제목 정렬은 제외한다', n.getJson(), [p(['제목'], { h: 1 }), p(['본문'], { a: 'c' })]);
  n.select(caretAt(at([1], 0)));
  n.applyCommand('setHeading', { value: 2 });
  eq('본문을 제목으로 바꾸면 정렬을 제거한다', n.getJson()[1], p(['본문'], { h: 2 }));
  n.undo();
  eq('실행 취소는 본문의 정렬을 복원한다', n.getJson()[1], p(['본문'], { a: 'c' }));
  n.setHtml('<h3 data-nabi-align="r"><b>붙여넣기</b></h3>');
  eq('HTML 제목도 정렬을 제거하고 다른 서식을 유지한다', n.getHtml(), '<h3><b>붙여넣기</b></h3>');
}

{
  const n = make([p(['제목글'])]);
  n.select(caretAt(at([0], 0)));
  ok('목록 밖 단계는 거절(1~6)', n.applyCommand('setHeading', { value: 9 }) === false);
  ok('제목 3 이 얹힌다', n.applyCommand('setHeading', { value: 3 }));
  eq('문단 속성으로 실린다', n.getJson(), [{ w: 'p', a: { h: 3 }, ch: ['제목글'] }]);
  eq('currentValue 가 지금 단계를 답한다', headingWing.currentValue?.({ w: 'p', a: { h: 3 }, ch: [] }), '3');
  eq('currentValue — 목록 밖 값은 없는 값', headingWing.currentValue?.({ w: 'p', a: { h: 9 }, ch: [] }), undefined);
  ok('같은 단계 다시는 해제다', n.applyCommand('setHeading', { value: 3 }));
  eq('제목이 걷혔다', n.getJson(), [{ w: 'p', ch: ['제목글'] }]);
  ok(
    '제목 출력은 태그가 된다',
    (() => {
      n.applyCommand('setHeading', { value: 1 });
      return n.getHtml().startsWith('<h1>');
    })(),
  );
}
{
  const n = make([p(['글']), el('hr')]);
  n.select(caretAt(at([1], 0)));
  ok('정렬은 래퍼문단에도 얹힌다', n.applyCommand('setAlign', { value: 'c' }));
  eq('래퍼문단이 정렬을 든다', n.getJson(), [
    { w: 'p', ch: ['글'] },
    { w: 'p', a: { a: 'c' }, ch: [{ w: 'hr', ch: [] }] },
  ]);
  ok('제목은 래퍼문단에 안 얹힌다(무변화 침묵)', n.applyCommand('setHeading', { value: 2 }) === false);
  ok('드롭캡도 래퍼문단에 안 얹힌다', n.applyCommand('toggleDropCap') === false);
  ok('같은 정렬 다시는 해제', n.applyCommand('setAlign', { value: 'c' }));
  eq('정렬이 걷혔다', n.getJson(), [
    { w: 'p', ch: ['글'] },
    { w: 'p', ch: [{ w: 'hr', ch: [] }] },
  ]);
}
{
  const three = (): unknown[] => [p(['첫째']), p(['둘째']), p(['셋째'])];
  const span = { anchor: { path: [0], offset: 0 }, focus: { path: [2], offset: 2 } };

  for (const [name, cmd, args, key, value] of [
    ['정렬', 'setAlign', { value: 'c' }, 'a', 'c'],
    ['제목', 'setHeading', { value: 2 }, 'h', 2],
    ['작은 문단', 'toggleSmallParagraph', {}, 'small', 1],
    ['드롭캡', 'toggleDropCap', {}, 'dc', 1],
  ] as const) {
    const n = make(three());
    n.select(span);
    ok(`${name} — 여러 문단에 한 번에 걸린다 (실행)`, n.applyCommand(cmd, args));
    eq(`${name} — 잡은 문단 전부가 든다`, n.getJson(), [
      { w: 'p', a: { [key]: value }, ch: ['첫째'] },
      { w: 'p', a: { [key]: value }, ch: ['둘째'] },
      { w: 'p', a: { [key]: value }, ch: ['셋째'] },
    ]);
    n.select(span);
    ok(`${name} — 전부 같은 값이면 다시 눌러 해제`, n.applyCommand(cmd, args));
    eq(`${name} — 셋이 함께 걷힌다`, n.getJson(), three());
  }

  const mixed = make([{ w: 'p', a: { a: 'c' }, ch: ['이미'] }, p(['맨글']), p(['맨글'])]);
  mixed.select(span);
  ok('섞인 선택 — 거는 쪽으로 답한다 (실행)', mixed.applyCommand('setAlign', { value: 'c' }));
  eq('섞인 선택 — 전부 그 값이 된다', mixed.getJson(), [
    { w: 'p', a: { a: 'c' }, ch: ['이미'] },
    { w: 'p', a: { a: 'c' }, ch: ['맨글'] },
    { w: 'p', a: { a: 'c' }, ch: ['맨글'] },
  ]);

  const withObject = (): unknown[] => [p(['글']), p([el('hr')]), p(['뒤'])];
  const overObject = { anchor: { path: [0], offset: 0 }, focus: { path: [2], offset: 1 } };

  const aligned = make(withObject());
  aligned.select(overObject);
  aligned.applyCommand('setAlign', { value: 'c' });
  eq('물건이 섞여도 정렬은 셋 다 든다', aligned.getJson(), [
    { w: 'p', a: { a: 'c' }, ch: ['글'] },
    { w: 'p', a: { a: 'c' }, ch: [{ w: 'hr', ch: [] }] },
    { w: 'p', a: { a: 'c' }, ch: ['뒤'] },
  ]);

  const headed = make(withObject());
  headed.select(overObject);
  headed.applyCommand('setHeading', { value: 1 });
  eq('제목은 래퍼문단만 건너뛴다', headed.getJson(), [
    { w: 'p', a: { h: 1 }, ch: ['글'] },
    { w: 'p', ch: [{ w: 'hr', ch: [] }] },
    { w: 'p', a: { h: 1 }, ch: ['뒤'] },
  ]);
}
{
  const n = make([p(['드롭캡 글'])]);
  n.select(caretAt(at([0], 2)));
  ok('드롭캡이 걸린다', n.applyCommand('toggleDropCap'));
  eq('불리언 1 로 실린다', n.getJson(), [{ w: 'p', a: { dc: 1 }, ch: ['드롭캡 글'] }]);
  ok('분할이 돈다', n.applyCommand('splitParagraph'));
  eq('드롭캡은 첫 글자 쪽만 갖는다', n.getJson(), [
    { w: 'p', a: { dc: 1 }, ch: ['드롭'] },
    { w: 'p', ch: ['캡 글'] },
  ]);
}

{
  const n = make([p(['하나']), p(['둘'])]);
  n.select(range(at([0], 0), at([1], 1)));
  ok('toggleQuote 가 돈다', n.applyCommand('toggleQuote'));
  eq('인용이 래퍼문단을 입고 선다', n.getJson(), [
    {
      w: 'p',
      ch: [
        {
          w: 'quote',
          ch: [
            { w: 'p', ch: ['하나'] },
            { w: 'p', ch: ['둘'] },
          ],
        },
      ],
    },
  ]);
  ok('다시 누르면 풀린다', n.applyCommand('toggleQuote'));
  eq('푼 문단이 제자리', n.getJson(), [
    { w: 'p', ch: ['하나'] },
    { w: 'p', ch: ['둘'] },
  ]);
}
{
  const n = make([p(['속 글'])]);
  n.select(caretAt(at([0], 0)));
  ok('toggleDetails 가 돈다', n.applyCommand('toggleDetails'));
  eq('접기는 제목 하나 + 문단 배열이다', n.getJson(), [
    {
      w: 'p',
      ch: [
        {
          w: 'details',
          a: { o: 1 },
          ch: [
            { w: 'summary', ch: [] },
            { w: 'p', ch: ['속 글'] },
          ],
        },
      ],
    },
  ]);
  eq('캐럿은 제목에 선다', n.getSelection().focus, at([0, 0, 0], 0));
  ok('다시 누르면 풀리고 제목은 문단이 된다', n.applyCommand('toggleDetails'));
  eq('제목 글도 안 사라진다', n.getJson(), [
    { w: 'p', ch: [] },
    { w: 'p', ch: ['속 글'] },
  ]);
}
{
  const n = make([el('details', [p(['속 글'])])]);
  eq('접기 repair — 제목이 없으면 빈 제목이 선다', n.getJson(), [
    {
      w: 'p',
      ch: [
        {
          w: 'details',
          ch: [
            { w: 'summary', ch: [] },
            { w: 'p', ch: ['속 글'] },
          ],
        },
      ],
    },
  ]);
  const two = make([el('details', [el('summary', ['첫 제목']), el('summary', ['둘째 제목'])])]);
  eq('접기 repair — 제목이 둘이면 뒤엣것은 문단이다', two.getJson(), [
    {
      w: 'p',
      ch: [
        {
          w: 'details',
          ch: [
            { w: 'summary', ch: ['첫 제목'] },
            { w: 'p', ch: ['둘째 제목'] },
          ],
        },
      ],
    },
  ]);
}
{
  const n = make([p(['const x = 1']), p(['const y = 2'])]);
  n.select(range(at([0], 0), at([1], 11)));
  ok('toggleCode 가 돈다', n.applyCommand('toggleCode', { lang: 'ts' }));
  eq('블록 하나가 줄 하나가 된다', n.getJson(), [
    { w: 'p', ch: [{ w: 'code', a: { lang: 'ts' }, ch: ['const x = 1', { w: 'br', ch: [] }, 'const y = 2'] }] },
  ]);
  eq('캐럿은 코드 상자 안', n.getSelection().focus.path, [0, 0]);
  ok('다시 누르면 줄마다 문단이 된다', n.applyCommand('toggleCode'));
  eq('두 줄이 두 문단으로', n.getJson(), [
    { w: 'p', ch: ['const x = 1'] },
    { w: 'p', ch: ['const y = 2'] },
  ]);
}
{
  const n = make([el('code', [el('b', ['굵은 코드']), '와 평문'], { lang: '깨진 값' })]);
  eq('코드 repair — 마크는 벗겨지고 글자만 남는다', n.getJson(), [
    { w: 'p', ch: [{ w: 'code', ch: ['굵은 코드와 평문'] }] },
  ]);
  eq('코드 wing 의 currentValue — 언어', codeWing.currentValue?.({ w: 'code', a: { lang: 'ts' }, ch: [] }), 'ts');
}

{
  const n = make([el('quote', [p(['하나']), p(['둘'])])]);
  const doc = hostOf(n).doc();
  const arrow = (dir: 'up' | 'down', sel: Selection) => routeKey({ key: 'arrow', dir }, doc, sel, env, registry);

  eq('인용 첫 문단 맨 앞에서 ↑ 는 앞 문단으로 나간다', arrow('up', caretAt(at([0, 0, 0], 0)))?.selection.focus, {
    path: [0],
    offset: 0,
  });
  eq('인용 마지막 문단 맨 끝에서 ↓ 는 뒤 문단으로 나간다', arrow('down', caretAt(at([0, 0, 1], 1)))?.selection.focus, {
    path: [1],
    offset: 0,
  });
  eq('첫 문단 안쪽(맨 앞이 아니면)의 ↑ 는 pass — 코어의 글자 걸음', arrow('up', caretAt(at([0, 0, 0], 1))), null);
  eq('마지막 아닌 문단의 ↓ 는 pass — 문단 사이 이동은 코어 몫', arrow('down', caretAt(at([0, 0, 0], 0))), null);
}
{
  const n = make([el('details', [el('summary', ['제목']), p(['속글'])], { o: 1 })]);
  const doc = hostOf(n).doc();
  const arrow = (dir: 'up' | 'down', sel: Selection) => routeKey({ key: 'arrow', dir }, doc, sel, env, registry);

  eq('접기 제목 맨 앞에서 ↑ 는 앞 문단으로 나간다', arrow('up', caretAt(at([0, 0, 0], 0)))?.selection.focus, {
    path: [0],
    offset: 0,
  });
  eq(
    '접기 속 마지막 문단 맨 끝에서 ↓ 는 뒤 문단으로 나간다',
    arrow('down', caretAt(at([0, 0, 1], 2)))?.selection.focus,
    {
      path: [1],
      offset: 0,
    },
  );
  eq('제목 안쪽의 ↑ 는 pass', arrow('up', caretAt(at([0, 0, 0], 1))), null);
}
{
  const n = make([el('code', ['ab', el('br'), 'cd', el('br'), 'ef'], { lang: 'ts' })]);
  const doc = hostOf(n).doc();
  const arrow = (dir: 'up' | 'down', sel: Selection) => routeKey({ key: 'arrow', dir }, doc, sel, env, registry);

  eq('첫 줄 맨 앞에서 ↑ 는 앞 문단으로 나간다', arrow('up', caretAt(at([0, 0], 0)))?.selection.focus, {
    path: [0],
    offset: 0,
  });
  eq('첫 줄 한가운데서도 ↑ 는 탈출 — 줄 안 위치는 안 본다', arrow('up', caretAt(at([0, 0], 1)))?.selection.focus, {
    path: [0],
    offset: 0,
  });
  eq('마지막 줄 맨 끝에서 ↓ 는 뒤 문단으로 나간다', arrow('down', caretAt(at([0, 0], 8)))?.selection.focus, {
    path: [1],
    offset: 0,
  });
  eq('마지막 줄 시작에서도 ↓ 는 탈출', arrow('down', caretAt(at([0, 0], 6)))?.selection.focus, {
    path: [1],
    offset: 0,
  });
  eq(
    '가운데 줄에서는 ↑/↓ 둘 다 pass — 코어의 글자 걸음',
    [arrow('up', caretAt(at([0, 0], 4))), arrow('down', caretAt(at([0, 0], 4)))],
    [null, null],
  );
}

{
  eq('noAlign 접힘 — 플로트와 코드', [...(env.noAlign ?? [])], ['float', 'code']);
  eq('다른 물건은 안 든다 — 표는 여전히 정렬을 받는다', env.noAlign?.has('table') ?? false, false);
}
{
  const n = make([p(['글']), el('code', ['const x = 1'], { lang: 'ts' })]);
  n.select(range(at([1], 0), at([1], 1)));
  ok('코드 상자를 골라도 정렬은 안 선다 (무변화 침묵)', n.applyCommand('setAlign', { value: 'c' }) === false);
  eq('코드 래퍼문단에 정렬이 안 실린다', n.getJson(), [
    { w: 'p', ch: ['글'] },
    { w: 'p', ch: [{ w: 'code', a: { lang: 'ts' }, ch: ['const x = 1'] }] },
  ]);

  n.select(caretAt(at([1, 0], 3)));
  ok('코드 속 캐럿에서도 정렬이 안 선다', n.applyCommand('setAlign', { value: 'r' }) === false);

  const d = make([el('hr')]);
  d.select(range(at([0], 0), at([0], 1)));
  ok('구분선 래퍼는 여전히 정렬을 받는다', d.applyCommand('setAlign', { value: 'c' }));
}
{
  const mixed = make([p(['앞']), el('code', ['x'], { lang: 'ts' }), p(['뒤'])]);
  mixed.select(range(at([0], 0), at([2], 1)));
  ok('코드가 섞인 선택 — 정렬은 그대로 돈다', mixed.applyCommand('setAlign', { value: 'c' }));
  eq('코드 래퍼만 건너뛴다', mixed.getJson(), [
    { w: 'p', a: { a: 'c' }, ch: ['앞'] },
    { w: 'p', ch: [{ w: 'code', a: { lang: 'ts' }, ch: ['x'] }] },
    { w: 'p', a: { a: 'c' }, ch: ['뒤'] },
  ]);
}
{
  const old = make([{ w: 'p', a: { a: 'c' }, ch: [el('code', ['x'])] }]);
  eq('옛 저장본의 코드 정렬은 고치가 걷는다', old.getJson(), [{ w: 'p', ch: [{ w: 'code', ch: ['x'] }] }]);
  const kept = make([{ w: 'p', a: { a: 'c' }, ch: [el('hr')] }]);
  eq('구분선 래퍼의 정렬은 그대로 남는다', kept.getJson(), [{ w: 'p', a: { a: 'c' }, ch: [{ w: 'hr', ch: [] }] }]);
  const split = make([{ w: 'p', a: { a: 'c' }, ch: ['앞', el('code', ['x']), '뒤'] }]);
  eq('쪼개진 자리에서도 코드 래퍼만 정렬을 안 받는다', split.getJson(), [
    { w: 'p', a: { a: 'c' }, ch: ['앞'] },
    { w: 'p', ch: [{ w: 'code', ch: ['x'] }] },
    { w: 'p', a: { a: 'c' }, ch: ['뒤'] },
  ]);
}
{
  const doc = cocoon([p(['글']), el('code', ['x']), p([el('hr')])], env);
  const reach = (path: readonly number[], offset: number) => reachAt(doc, { path, offset }, registry, env);
  ok('노출: 코드 상자를 고른 자리에서 정렬이 숨는다', !visibleAt(reach([1], 1), alignWing));
  ok('노출: 코드 속 캐럿에서도 정렬이 숨는다', !visibleAt(reach([1, 0], 0), alignWing));
  ok('노출: 코드 래퍼에서는 제목·드롭캡도 그대로 숨는다', !visibleAt(reach([1], 1), headingWing));
  ok('노출: 다른 물건의 래퍼문단에서는 정렬이 보인다', visibleAt(reach([2], 1), alignWing));
  ok('노출: 글 문단에서는 정렬이 보인다', visibleAt(reach([0], 0), alignWing));
}
throws(
  'noAlign 은 물건만 든다 — 마크가 들면 묶음째 죽는다',
  () => makeRegistry([...defaultWings, { ...simpleMark({ w: 'exZ' }), noAlign: true } as Wing]),
  'noAlign',
);
{
  const n = make([p([])]);
  n.select(caretAt(at([0], 0)));
  ok('insertDivider 가 돈다', n.applyCommand('insertDivider'));
  eq('빈 문단이 래퍼문단으로 교체된다', n.getJson(), [{ w: 'p', ch: [{ w: 'hr', ch: [] }] }]);
  eq('구분선 출력', n.getHtml(), '<div data-nabi-p><hr/></div>');
  const dirty = make([el('hr', [], { a: 'c', src: 'x' })]);
  eq('hr repair — 어떤 속성도 안 붙는다', dirty.getJson(), [{ w: 'p', ch: [{ w: 'hr', ch: [] }] }]);
}

{
  const divider = p([el('hr')]);
  const source = p([el('b', ['ABCD'])], { a: 'c' });
  for (const [offset, expected] of [
    [0, [divider, source]],
    [2, [p([el('b', ['AB'])], { a: 'c' }), divider, p([el('b', ['CD'])], { a: 'c' })]],
    [4, [source, divider]],
  ] as const) {
    const n = make([source]);
    const selected = range(at([0], 4), at([0], offset));
    n.select(selected);
    ok('선택 시작에 구분선 삽입', n.applyCommand('insertDivider'));
    eq('구분선 양옆 글과 서식 보존', n.getJson(), expected);
    eq('삽입 직후 구분선 뒤에 캐럿', n.getSelection(), caretAt(at([offset ? 1 : 0], 1)));
    n.undo();
    eq('실행 취소로 원문 복원', n.getJson(), [source]);
    eq('실행 취소로 선택 복원', n.getSelection(), selected);
  }
  const nested = (blocks: readonly ElementNode[]) => [
    p([el('details', [el('summary', ['title']), p([el('quote', blocks)])], { o: 1 })]),
  ];
  const n = make(nested([p(['ABCD'])]));
  n.select(caretAt(at([0, 0, 1, 0, 0], 2)));
  ok('접기 안 인용에 구분선 삽입', n.applyCommand('insertDivider'));
  eq('인용 문단만 분할', n.getJson(), nested([p(['AB']), divider, p(['CD'])]));
}

{
  const n = make([el('code', ['ab'], { lang: 'ts' })]);
  n.select(caretAt(at([0, 0], 1)));
  ok('코드 속 엔터가 돈다', n.applyCommand('splitParagraph'));
  eq('코드 속 엔터는 라인이다 (문단이 안 갈린다)', n.getJson(), [
    { w: 'p', ch: [{ w: 'code', a: { lang: 'ts' }, ch: ['a', { w: 'br', ch: [] }, 'b'] }] },
  ]);

  const d = make([el('details', [el('summary', ['제목']), p(['속'])])]);
  d.select(caretAt(at([0, 0, 0], 1)));
  ok('접기 제목 속 엔터가 돈다', d.applyCommand('splitParagraph'));
  eq('접기 제목 속 엔터도 라인이다', d.getJson(), [
    {
      w: 'p',
      ch: [
        {
          w: 'details',
          ch: [
            { w: 'summary', ch: ['제', { w: 'br', ch: [] }, '목'] },
            { w: 'p', ch: ['속'] },
          ],
        },
      ],
    },
  ]);
}

{
  const settled = cocoon(
    [
      el('details', [el('summary', ['제목']), p(['속 글'])], { o: 1 }),
      el('code', ['const x = 1'], { lang: 'ts' }),
      el('ul', [el('li', [p(['하나'])])]),
      el('hr'),
    ],
    env,
  );
  ok('repair — 안 바뀐 문서는 새로 안 짓는다 (구조 공유)', cocoon(settled, env) === settled);
  const n = make(settled);
  n.select(caretAt(at([0, 0, 0], 0)));
  ok('무변화 커맨드는 침묵한다 (무변화면 침묵)', n.applyCommand('setHeading', { value: 2 }) === false);
}

function hits(text: string, trigger: 'space' | 'enter'): string[] {
  return registry.inputRules
    .filter((rule) => rule.trigger === trigger && rule.pattern.test(text))
    .map((rule) => {
      const call = rule.run(rule.pattern.exec(text) as RegExpMatchArray);
      return call.args === undefined ? `${rule.w}:${call.name}` : `${rule.w}:${call.name}:${JSON.stringify(call.args)}`;
    });
}

eq('오토포맷 — # 하나는 제목 1', hits('#', 'space'), ['h:setHeading:{"value":1}']);
eq('오토포맷 — ### 은 제목 3', hits('###', 'space'), ['h:setHeading:{"value":3}']);
eq('오토포맷 — ###### 은 제목 6', hits('######', 'space'), ['h:setHeading:{"value":6}']);
eq('오토포맷 — ####### 7개는 안 잡힌다', hits('#######', 'space'), []);
eq('오토포맷 — # 은 엔터로는 안 뜬다', hits('#', 'enter'), []);
eq('오토포맷 — > 는 인용', hits('>', 'space'), ['quote:toggleQuote']);
eq('오토포맷 — - 는 글머리', hits('-', 'space'), ['ul:toggleBulletList']);
eq('오토포맷 — -abc 는 안 잡힌다', hits('-abc', 'space'), []);
eq('오토포맷 — 1. 은 번호', hits('1.', 'space'), ['ol:toggleOrderedList']);
eq('오토포맷 — 42. 도 번호(시작 번호는 안 본다)', hits('42.', 'space'), ['ol:toggleOrderedList']);
eq('오토포맷 — 1.2 는 안 잡힌다', hits('1.2', 'space'), []);
eq('오토포맷 — [x] 는 체크된 항목', hits('[x]', 'space'), ['tl:toggleTaskList:{"ck":1}']);
eq('오토포맷 — [X] 도 체크', hits('[X]', 'space'), ['tl:toggleTaskList:{"ck":1}']);
eq('오토포맷 — [ ] 는 안 한 항목', hits('[ ]', 'space'), ['tl:toggleTaskList:{}']);
eq('오토포맷 — [y] 는 안 잡힌다', hits('[y]', 'space'), []);
eq('오토포맷 — ``` 는 코드(언어 없음)', hits('```', 'space'), ['code:toggleCode']);
eq('오토포맷 — ```ts 는 엔터로도 뜬다', hits('```ts', 'enter'), ['code:toggleCode:{"lang":"ts"}']);
eq('오토포맷 — --- 엔터는 구분선', hits('---', 'enter'), ['hr:insertDivider']);
eq('오토포맷 — ---- 도 구분선', hits('----', 'enter'), ['hr:insertDivider']);
eq('오토포맷 — -- 는 안 잡힌다', hits('--', 'enter'), []);
eq('오토포맷 — --- 는 스페이스로는 안 뜬다', hits('---', 'space'), []);
eq('오토포맷 — 맨 URL 은 링크', hits('https://a.com/x?y=1&z#f', 'space'), [
  'a:setLink:{"href":"https://a.com/x?y=1&z#f"}',
]);
eq('오토포맷 — ftp 는 안 잡힌다', hits('ftp://x', 'space'), []);
eq(
  '오토포맷 — 링크 규칙만 낱말 단위(scope word)다',
  registry.inputRules.filter((r) => r.scope === 'word').map((r) => r.w),
  ['a', 'a'],
);

done('wings1');
