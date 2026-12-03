import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeEnv } from '../src/schema/env.js';
import { $fromJson, $toJson } from '../src/schema/json.js';
import type { ElementNode, NabiDoc, NabiNode } from '../src/schema/types.js';
import { renderEditorHtml, renderHtml, renderParagraphHtml } from '../src/html/render.js';
import { importDoc } from '../src/html/import.js';
import { fragmentOf, singleLumpOf } from '../src/html/paste.js';
import { safeUrl } from '../src/html/url.js';
import type { HtmlOptions } from '../src/html/contract.js';
import { tinyHtml } from './tiny-html.js';
import { done, eq, ok } from './net.js';

const ENV = makeEnv({
  voids: ['hr', 'img', 'youtube'],
  lumps: ['hr', 'img', 'youtube', 'table', 'ul', 'ol', 'tl', 'quote', 'details', 'code'],
  blockHolders: ['table', 'tr', 'td', 'ul', 'li', 'ol', 'oli', 'tl', 'tli', 'quote', 'details'],
  inlineHolders: ['summary', 'code'],
  boolAttrs: ['dc', 'o', 'ck'],
});

const OPT: HtmlOptions = { env: ENV };

const read = (html: string, options: Partial<HtmlOptions> = {}): NabiDoc =>
  importDoc(tinyHtml(html), { env: ENV, ...options });

const json = (doc: NabiDoc): string => JSON.stringify($toJson(doc));

const EX = [
  { w: 'p', a: { h: 1 }, ch: ['제목글'] },
  {
    w: 'p',
    a: { a: 'c', dc: 1 },
    ch: [
      '맨글자 ',
      { w: 'b', ch: ['굵게'] },
      { w: 'i', ch: ['기울임'] },
      { w: 'u', ch: ['밑줄'] },
      { w: 's', ch: ['취소선'] },
      { w: 'sub', ch: ['아래첨자'] },
      { w: 'sup', ch: ['위첨자'] },
      { w: 'hl', a: { c: 'yellow' }, ch: ['형광펜'] },
      { w: 'tc', a: { c: 'green' }, ch: ['글자색'] },
      { w: 'fs', a: { v: 'lg' }, ch: ['큰 글자'] },
      { w: 'tf', a: { v: 'serif' }, ch: ['세리프'] },
      { w: 'a', a: { href: 'https://example.com' }, ch: ['링크'] },
      { w: 'a', a: { href: '/f/x.png', file: '첨부.png' }, ch: ['첨부'] },
      { w: 'br', ch: [] },
      '둘째 라인',
    ],
  },
  { w: 'p', a: { a: 'c' }, ch: [{ w: 'img', a: { src: '/logo/x.svg', w: '40' }, ch: [] }] },
  { w: 'p', ch: [{ w: 'youtube', a: { v: '6j-gQmaZ9Zk', w: '60' }, ch: [] }] },
  { w: 'p', ch: [{ w: 'hr', ch: [] }] },
  {
    w: 'p',
    a: { a: 'c' },
    ch: [
      {
        w: 'table',
        ch: [
          {
            w: 'tr',
            ch: [{ w: 'td', a: { colspan: '2' }, ch: [{ w: 'p', ch: ['칸 글', { w: 'br', ch: [] }, '둘째 줄'] }] }],
          },
        ],
      },
    ],
  },
  { w: 'p', ch: [{ w: 'ul', ch: [{ w: 'li', ch: [{ w: 'p', ch: ['글머리 항목'] }] }] }] },
  { w: 'p', ch: [{ w: 'ol', ch: [{ w: 'oli', ch: [{ w: 'p', ch: ['번호 항목'] }] }] }] },
  { w: 'p', ch: [{ w: 'tl', ch: [{ w: 'tli', a: { ck: 1 }, ch: [{ w: 'p', ch: ['체크된 항목'] }] }] }] },
  { w: 'p', ch: [{ w: 'quote', ch: [{ w: 'p', ch: ['인용 글'] }] }] },
  {
    w: 'p',
    ch: [
      {
        w: 'details',
        a: { o: 1 },
        ch: [
          { w: 'summary', ch: ['접기 제목'] },
          { w: 'p', ch: ['접기 속 글'] },
        ],
      },
    ],
  },
  { w: 'p', ch: [{ w: 'code', a: { lang: 'ts' }, ch: ['const x = 1', { w: 'br', ch: [] }, 'const y = 2'] }] },
];

const doc = $fromJson(EX, ENV);
ok('확정 스키마의 예시가 나비트리로 읽힌다', doc !== null);
const EXAMPLE: NabiDoc = doc ?? [];

const VIEW =
  '<h1>제목글</h1>' +
  '<p data-nabi-align="c" data-nabi-dropcap="1">맨글자 <b>굵게</b><i>기울임</i><u>밑줄</u><s>취소선</s>' +
  '<sub>아래첨자</sub><sup>위첨자</sup><mark data-color="yellow">형광펜</mark>' +
  '<span data-color="green">글자색</span><span data-nabi-size="lg">큰 글자</span>' +
  '<span data-nabi-typeface="serif">세리프</span><a href="https://example.com/">링크</a>' +
  '<a href="/f/x.png" data-nabi-file="첨부.png" download>첨부</a><br/>둘째 라인</p>' +
  '<div data-nabi-p data-nabi-align="c"><img src="/logo/x.svg" alt data-nabi-width="40"/></div>' +
  '<div data-nabi-p><iframe src="https://www.youtube-nocookie.com/embed/6j-gQmaZ9Zk" title="YouTube"' +
  ' allowfullscreen loading="lazy" data-nabi-width="60"></iframe></div>' +
  '<div data-nabi-p><hr/></div>' +
  '<div data-nabi-p data-nabi-align="c"><div class="nabi-scroll"><table><tr>' +
  '<td colspan="2"><p>칸 글<br/>둘째 줄</p></td></tr></table></div></div>' +
  '<div data-nabi-p><ul><li><p>글머리 항목</p></li></ul></div>' +
  '<div data-nabi-p><ol><li><p>번호 항목</p></li></ol></div>' +
  '<div data-nabi-p><ul data-nabi-list="task"><li data-nabi-checked="true"><p>체크된 항목</p></li></ul></div>' +
  '<div data-nabi-p><blockquote><p>인용 글</p></blockquote></div>' +
  '<div data-nabi-p><details open><summary>접기 제목</summary><p>접기 속 글</p></details></div>' +
  '<div data-nabi-p><pre data-nabi-lang="ts"><code class="language-ts">const x = 1<br/>const y = 2</code></pre></div>';

const view = renderHtml(EXAMPLE, OPT);
eq('보기 HTML 은 예시 전체를 고정된 한 모양으로 낸다', view, VIEW);
ok('조립이 Node(러너)에서 실제로 돈다', view.length > 0);

const editor = renderEditorHtml(EXAMPLE, OPT);
const SEAL = ' contenteditable="false" draggable="false"';
const bare = editor
  .replace(/ data-key="[^"]*"/g, '')
  .split(SEAL)
  .join('')
  .replace(/ draggable="true"/g, '')
  .replace(/<span data-nabi-dropcap-letter>([^<]*)<\/span>/g, '$1');
ok('편집기 HTML은 화면 전용 표식을 걷으면 보기와 같다', bare === view, [bare.slice(0, 200)]);
ok(
  '편집 드롭캡은 가상 요소 대신 실제 첫 글자 상자를 가진다',
  editor.includes('<span data-nabi-dropcap-letter>맨</span>'),
);
ok(
  '첨부는 편집기에서 봉해진다 — 캐럿이 안 드는 섬',
  editor.includes('data-nabi-file="\uCCA8\uBD80.png" download' + SEAL),
);
ok('보통 링크는 안 봉한다 — 그 글자는 사람이 쓴 문장이다', editor.includes('<a href="https://example.com/">'));
ok('봉인은 보기(저장·발행)값에 안 나간다', !view.includes('contenteditable') && !view.includes('draggable'));
ok('data-key 는 문단 급 이상에만 붙는다 (마크·라인에는 없다)', !/<(b|i|mark|span|a|br)\b[^>]*data-key/.test(editor));
ok('문단에는 data-key 가 붙는다', editor.startsWith('<h1 data-key="n0"'));
ok('물건·컨테이너에도 data-key 가 붙는다 (부분 재그리기의 자리)', editor.includes('<table data-key="n5.0">'));

{
  const source: NabiDoc = [{ w: 'p', a: { a: 'r' }, ch: [{ w: 'youtube', a: { v: '6j-gQmaZ9Zk', w: '80' }, ch: [] }] }];
  const keyed = $fromJson(source, ENV) as NabiDoc;
  const editing = renderEditorHtml(keyed, OPT);
  const published = renderHtml(keyed, OPT);
  const wrapper = tinyHtml(editing)[0];
  ok('유튜브의 편집 래퍼는 드래그할 수 있다', wrapper?.kind === 'element' && wrapper.attrs['draggable'] === 'true');
  ok(
    '유튜브 편집 래퍼에는 iframe만 직접 들어 있고 별도 손잡이 콘텐츠가 없다',
    wrapper?.kind === 'element' &&
      wrapper.tag === 'div' &&
      'data-nabi-p' in wrapper.attrs &&
      wrapper.children.length === 1 &&
      wrapper.children[0]?.kind === 'element' &&
      wrapper.children[0].tag === 'iframe',
  );
  eq(
    '유튜브 저장 HTML은 드래그 표식 없이 기존 iframe 구조와 크기·정렬을 유지한다',
    published,
    '<div data-nabi-p data-nabi-align="r"><iframe src="https://www.youtube-nocookie.com/embed/6j-gQmaZ9Zk" title="YouTube" allowfullscreen loading="lazy" data-nabi-width="80"></iframe></div>',
  );
  eq('유튜브 편집 HTML 왕복은 영상 ID·크기·정렬만 보존한다', json(read(editing)), json(source));
  eq('유튜브 편집 HTML을 저장해도 드래그 표식은 남지 않는다', renderHtml(read(editing), OPT), published);
  eq('유튜브 문단 부분 렌더링도 같은 편집 구조를 쓴다', renderParagraphHtml(keyed[0], OPT, true), editing);
}

eq('빈 문단은 발행 HTML에서 빈 holder다', renderHtml([{ w: 'p', ch: [] }], OPT), '<p></p>');
eq(
  '빈 문단의 편집기 받침은 실제 줄과 구별되는 표식을 단다',
  renderEditorHtml([{ w: 'p', ch: [], _id: 'k1' }], OPT),
  '<p data-key="k1"><br data-nabi-filler/></p>',
);
{
  const line: ElementNode = { w: 'br', ch: [] };
  const tail = (ch: NabiNode[]): NabiDoc => [{ w: 'p', ch, _id: 'k1' }];
  eq('끝이 라인이면 발행값은 그대로다', renderHtml(tail(['abc', line]), OPT), '<p>abc<br/></p>');
  eq(
    '끝이 라인이면 편집기 화면에만 받침이 하나 더 선다',
    renderEditorHtml(tail(['abc', line]), OPT),
    '<p data-key="k1">abc<br/><br data-nabi-filler/></p>',
  );
  eq(
    '가운데 라인에는 안 붙는다 — 끝일 때만이다',
    renderEditorHtml(tail(['abc', line, 'def']), OPT),
    '<p data-key="k1">abc<br/>def</p>',
  );
  const inCell: NabiDoc = [
    { w: 'p', ch: [{ w: 'table', ch: [{ w: 'tr', ch: [{ w: 'td', ch: [{ w: 'p', ch: ['a', line] }] }] }] }] },
  ];
  ok('표 칸 속의 끝 라인도 받침을 받는다', renderEditorHtml(inCell, OPT).includes('a<br/><br data-nabi-filler/>'));
  ok('그 받침은 발행값에 없다', !renderHtml(inCell, OPT).includes('filler'));
  ok('칸의 받침은 문단의 것 하나뿐이다 — 이중 받침이 없다', renderEditorHtml(inCell, OPT).split('filler').length === 2);

  eq(
    '마크 속 끝 라인에도 받침이 선다 (굵게)',
    renderEditorHtml(tail([{ w: 'b', ch: ['abc', line] }]), OPT),
    '<p data-key="k1"><b>abc<br/></b><br data-nabi-filler/></p>',
  );
  eq(
    '마크 속 끝 라인에도 받침이 선다 (서체 — 신고된 그 자리)',
    renderEditorHtml(tail([{ w: 'tf', a: { v: 'serif' }, ch: ['abc', line] }]), OPT),
    '<p data-key="k1"><span data-nabi-typeface="serif">abc<br/></span><br data-nabi-filler/></p>',
  );
  eq(
    '겹마크 속 끝 라인도 본다',
    renderEditorHtml(tail([{ w: 'tf', a: { v: 'serif' }, ch: [{ w: 'b', ch: ['abc', line] }] }]), OPT),
    '<p data-key="k1"><span data-nabi-typeface="serif"><b>abc<br/></b></span><br data-nabi-filler/></p>',
  );
  ok('마크 속 끝 라인도 발행값은 그대로다', !renderHtml(tail([{ w: 'b', ch: ['abc', line] }]), OPT).includes('filler'));
  eq(
    '마크 속 가운데 라인에는 안 붙는다 — 끝일 때만이다',
    renderEditorHtml(tail([{ w: 'b', ch: ['abc', line] }, 'def']), OPT),
    '<p data-key="k1"><b>abc<br/></b>def</p>',
  );
}

eq('제목은 속성이 태그를 정한다', renderHtml([{ w: 'p', a: { h: 3 }, ch: ['셋'] }], OPT), '<h3>셋</h3>');
eq('제목 범위 밖 값은 제목이 아니다', renderHtml([{ w: 'p', a: { h: 7 }, ch: ['일곱'] }], OPT), '<p>일곱</p>');
eq(
  '정렬은 data-nabi-align 으로 나간다',
  renderHtml([{ w: 'p', a: { a: 'r' }, ch: ['오른쪽'] }], OPT),
  '<p data-nabi-align="r">오른쪽</p>',
);
eq('목록 밖 정렬 값은 아무도 안 말한다', renderHtml([{ w: 'p', a: { a: 'center' }, ch: ['가'] }], OPT), '<p>가</p>');
eq(
  '드롭캡은 data-nabi-dropcap 으로 나간다',
  renderHtml([{ w: 'p', a: { dc: 1 }, ch: ['가'] }], OPT),
  '<p data-nabi-dropcap="1">가</p>',
);
eq(
  '편집 드롭캡만 첫 문자소를 실제 요소로 감싼다',
  renderEditorHtml([{ w: 'p', a: { dc: 1 }, ch: ['가나다'], _id: 'k1' }], OPT),
  '<p data-key="k1" data-nabi-dropcap="1"><span data-nabi-dropcap-letter>가</span>나다</p>',
);
eq(
  '첫 글자의 마크 안에서도 드롭캡 요소가 글자를 직접 감싼다',
  renderEditorHtml([{ w: 'p', a: { dc: 1 }, ch: [{ w: 'b', ch: ['가나다'] }], _id: 'k1' }], OPT),
  '<p data-key="k1" data-nabi-dropcap="1"><b><span data-nabi-dropcap-letter>가</span>나다</b></p>',
);
eq(
  '앞 문장부호는 첫 문자소와 한 드롭캡 상자에 든다',
  renderEditorHtml([{ w: 'p', a: { dc: 1 }, ch: ['“Drop'], _id: 'k1' }], OPT),
  '<p data-key="k1" data-nabi-dropcap="1"><span data-nabi-dropcap-letter>“D</span>rop</p>',
);
eq(
  '이모지 묶음은 한 문자소인 채 드롭캡이 된다',
  renderEditorHtml([{ w: 'p', a: { dc: 1 }, ch: ['👨‍👩‍👧‍👦abc'], _id: 'k1' }], OPT),
  '<p data-key="k1" data-nabi-dropcap="1"><span data-nabi-dropcap-letter>👨‍👩‍👧‍👦</span>abc</p>',
);
eq(
  '래퍼문단은 div 다 — p 는 표·리스트를 못 품는다',
  renderHtml([{ w: 'p', a: { a: 'c', dc: 1, h: 2 }, ch: [{ w: 'hr', ch: [] }] }], OPT),
  '<div data-nabi-p data-nabi-align="c"><hr/></div>',
);
eq('라인은 br 하나다', renderHtml([{ w: 'p', ch: ['앞', { w: 'br', ch: [] }, '뒤'] }], OPT), '<p>앞<br/>뒤</p>');
eq(
  '빈 칸·빈 항목은 발행 HTML에서 빈 holder다',
  renderHtml([{ w: 'p', ch: [{ w: 'table', ch: [{ w: 'tr', ch: [{ w: 'td', ch: [] }] }] }] }], OPT),
  '<div data-nabi-p><div class="nabi-scroll"><table><tr><td></td></tr></table></div></div>',
);
eq(
  '접기는 보기에서 글쓴이가 고른 대로, 편집기에서는 늘 펼쳐진다',
  renderHtml([{ w: 'p', ch: [{ w: 'details', ch: [{ w: 'summary', ch: ['제목'] }] }] }], OPT),
  '<div data-nabi-p><details><summary>제목</summary></details></div>',
);
eq(
  '편집기의 접기도 저장값 그대로다 (닫혀 있으면 닫혀 그린다)',
  renderEditorHtml([{ w: 'p', ch: [{ w: 'details', ch: [{ w: 'summary', ch: ['제목'] }] }] }], OPT),
  '<div data-nabi-p><details><summary>제목</summary></details></div>',
);
eq(
  '편집기의 접기 — 펼쳐 저장이면 펼쳐 그린다',
  renderEditorHtml([{ w: 'p', ch: [{ w: 'details', a: { o: 1 }, ch: [{ w: 'summary', ch: ['제목'] }] }] }], OPT),
  '<div data-nabi-p><details open><summary>제목</summary></details></div>',
);
eq(
  '조립을 아는 이가 없는 타입은 껍데기를 벗는다',
  renderHtml([{ w: 'p', ch: [{ w: 'blink', ch: ['속만'] }] }], OPT),
  '<p>속만</p>',
);
eq(
  '조립 맵은 인자로 갈아 끼운다 (07 이 wing 의 toHtml 로 잇는 자리)',
  renderHtml([{ w: 'p', ch: [{ w: 'b', ch: ['굵게'] }] }], {
    env: ENV,
    builders: { b: (_node, children, ctx) => ctx.element('strong', children()) },
  }),
  '<p><strong>굵게</strong></p>',
);

eq(
  '글자는 이스케이프된다 — 스크립트가 태그로 서지 않는다',
  renderHtml([{ w: 'p', ch: ['<script>alert(1)</script>'] }], OPT),
  '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
);
eq(
  '이어진 공백은 화면에서도 접히지 않게 교대로 보호한다',
  renderHtml([{ w: 'p', ch: ['abc   def'] }], OPT),
  '<p>abc&nbsp; &nbsp;def</p>',
);
eq(
  '문단 끝 공백은 마지막 한 칸까지 접히지 않는다',
  renderHtml([{ w: 'p', ch: ['abc    '] }], OPT),
  '<p>abc&nbsp; &nbsp;&nbsp;</p>',
);
for (const [name, source, expected] of [
  ['문단 시작 한 칸', [{ w: 'p', ch: [' abc'] }], '<p>&nbsp;abc</p>'],
  ['문단 시작 여러 칸', [{ w: 'p', ch: ['   abc'] }], '<p>&nbsp; &nbsp;abc</p>'],
  ['공백뿐인 문단', [{ w: 'p', ch: [' '] }], '<p>&nbsp;</p>'],
  [
    '겹마크 안의 시작',
    [{ w: 'p', ch: [{ w: 'b', ch: [{ w: 'i', ch: [' abc'] }] }] }],
    '<p><b><i>&nbsp;abc</i></b></p>',
  ],
  ['마크 앞의 한 칸', [{ w: 'p', ch: [' ', { w: 'b', ch: ['abc'] }] }], '<p>&nbsp;<b>abc</b></p>'],
  ['제목 시작', [{ w: 'p', a: { h: 2 }, ch: [' abc'] }], '<h2>&nbsp;abc</h2>'],
  [
    '인용 속 문단',
    [{ w: 'p', ch: [{ w: 'quote', ch: [{ w: 'p', ch: [' abc'] }] }] }],
    '<div data-nabi-p><blockquote><p>&nbsp;abc</p></blockquote></div>',
  ],
] as const) {
  eq(`${name}: 저장 HTML이 앞 공백을 보호한다`, renderHtml(source, OPT), expected);
  eq(`${name}: 편집 HTML도 앞 공백을 보호한다`, renderEditorHtml(source, OPT), expected);
  eq(
    `${name}: 저장하고 다시 불러와도 공백 수를 유지한다`,
    json(read(renderHtml(source, OPT))).replace(/\u00a0/g, ' '),
    json(source),
  );
}
eq(
  '드롭캡 앞 공백도 편집 HTML에서 보호한다',
  renderEditorHtml([{ w: 'p', a: { dc: 1 }, ch: [' abc'] }], OPT),
  '<p data-nabi-dropcap="1">&nbsp;<span data-nabi-dropcap-letter>a</span>bc</p>',
);
eq(
  '문단 중간 마크의 앞 공백은 일반 줄바꿈 자리를 유지한다',
  renderHtml([{ w: 'p', ch: ['abc', { w: 'b', ch: [' def'] }] }], OPT),
  '<p>abc<b> def</b></p>',
);
eq('문단 끝 공백 하나도 접히지 않는다', renderHtml([{ w: 'p', ch: ['abc '] }], OPT), '<p>abc&nbsp;</p>');
eq('공백 하나는 손대지 않는다', renderHtml([{ w: 'p', ch: ['abc def'] }], OPT), '<p>abc def</p>');
eq(
  '인라인 경계 앞 공백 하나는 줄바꿈 자리를 막지 않는다',
  renderHtml([{ w: 'p', ch: ['abc ', { w: 'b', ch: ['def'] }] }], OPT),
  '<p>abc <b>def</b></p>',
);
eq(
  '마크 안에서 문단 끝까지 이어진 공백도 접히지 않는다',
  renderHtml([{ w: 'p', ch: ['abc', { w: 'b', ch: ['  '] }] }], OPT),
  '<p>abc<b>&nbsp;&nbsp;</b></p>',
);
eq(
  'wing이 ctx.escape로 낸 글자도 이어진 공백을 보존한다',
  renderHtml([{ w: 'p', ch: [{ w: 'x', a: { v: 'a  b' }, ch: [] }] }], {
    env: ENV,
    builders: {
      x: (node, _children, ctx) =>
        ctx.element('span', ctx.escape(String(node.a?.['v'] ?? '')), {
          'data-value': String(node.a?.['v'] ?? ''),
        }),
    },
  }),
  '<p><span data-value="a  b">a&nbsp; b</span></p>',
);
eq(
  '속성 값의 따옴표 탈출은 막힌다',
  renderHtml([{ w: 'p', ch: [{ w: 'a', a: { href: '/x.png', file: '" onerror="alert(1)' }, ch: ['글'] }] }], OPT),
  '<p><a href="/x.png" data-nabi-file="&quot; onerror=&quot;alert(1)" download>글</a></p>',
);
eq(
  '닫힌 태그 탈출 시도도 값일 뿐이다',
  renderHtml([{ w: 'p', ch: [{ w: 'a', a: { href: '/x.png', file: '"><script>x</script>' }, ch: ['글'] }] }], OPT),
  '<p><a href="/x.png" data-nabi-file="&quot;&gt;&lt;script&gt;x&lt;/script&gt;" download>글</a></p>',
);
eq(
  '그림은 언제나 빈 alt 를 단다',
  renderHtml([{ w: 'p', ch: [{ w: 'img', a: { src: '/x.png' }, ch: [] }] }], OPT),
  '<div data-nabi-p><img src="/x.png" alt/></div>',
);
eq(
  '들여올 때 옛 문서의 대체 글은 안 들인다',
  json(read('<p><img src="/x.png" alt="옛 설명"/></p>')),
  '[{"w":"p","ch":[{"w":"img","a":{"src":"/x.png"},"ch":[]}]}]',
);
eq(
  'javascript: 링크는 링크가 아니라 평문이다',
  renderHtml([{ w: 'p', ch: [{ w: 'a', a: { href: 'javascript:alert(1)' }, ch: ['눌러'] }] }], OPT),
  '<p>눌러</p>',
);
eq(
  'javascript: 그림은 없는 것으로 친다 (빈 래퍼문단만 남는다)',
  renderHtml([{ w: 'p', ch: [{ w: 'img', a: { src: 'javascript:alert(1)' }, ch: [] }] }], OPT),
  '<div data-nabi-p></div>',
);
eq(
  '낯선 wing 이 낸 태그 이름도 문법을 못 깬다',
  renderHtml([{ w: 'p', ch: [{ w: 'x', ch: ['속'] }] }], {
    env: ENV,
    builders: { x: (_node, children, ctx) => ctx.element('p onload=alert(1)', children()) },
  }),
  '<p>속</p>',
);
ok('safeUrl — http(s) 절대 주소는 받는다', safeUrl('https://example.com/a') === 'https://example.com/a');
ok('safeUrl — 상대 경로는 그대로 둔다', safeUrl('/f/x.png') === '/f/x.png');
ok('safeUrl — 상대 경로에 스킴 흉내가 섞이면 거절한다', safeUrl('./a:b') === null);
ok('safeUrl — javascript: 는 거절한다', safeUrl('javascript:alert(1)') === null);
ok('safeUrl — data:text/html 은 allowLocal 이어도 거절한다', safeUrl('data:text/html,<b>x', true) === null);
ok(
  'safeUrl — data:image 는 allowLocal 일 때만 받는다',
  safeUrl('data:image/png;base64,AA', true) !== null && safeUrl('data:image/png;base64,AA') === null,
);
ok('safeUrl — 프로토콜 상대 주소(//)는 거절한다', safeUrl('//evil.com/x') === null);
ok('safeUrl — allowLocal 이어도 // 는 거절한다', safeUrl('//evil.com/x', true) === null);
ok('safeUrl — 앞뒤 공백을 털고도 // 는 거절한다', safeUrl('  //evil.com/x  ') === null);
ok('safeUrl — data:image/svg+xml 은 allowLocal 이어도 거절한다', safeUrl('data:image/svg+xml,<svg/>', true) === null);
ok(
  'safeUrl — blob: 은 allowLocal 일 때만 받는다',
  safeUrl('blob:https://x/1', true) !== null && safeUrl('blob:https://x/1') === null,
);
for (const bad of [
  'JavaScript:alert(1)',
  ' javascript:alert(1)',
  'vbscript:msgbox(1)',
  'data:text/html;base64,PHNjcmlwdD4=',
]) {
  ok(`safeUrl — 거절: ${bad}`, safeUrl(bad, true) === null);
}

eq(
  '스크립트는 속까지 버린다 — 껍데기만 벗기면 본문이 글자로 되살아난다',
  json(read('<p>앞<script>alert(1)</script>뒤</p>')),
  json(read('<p>앞뒤</p>')),
);
eq('낯선 속성(onerror)은 들어오지 않는다', json(read('<p onclick="x()">글</p>')), '[{"w":"p","ch":["글"]}]');
const linkedTable = '<table><tr><td>칸</td></tr></table>';
eq(
  '링크 안의 표는 별도 문단이 되고 양옆 글에는 링크가 남는다',
  json(read(`<a href="/x">앞${linkedTable}뒤</a>`)),
  json(read(`<p><a href="/x">앞</a></p>${linkedTable}<p><a href="/x">뒤</a></p>`)),
);
eq(
  '서식 있는 문단 안의 이미지는 글 서식을 분리하고 문단 정렬을 유지한다',
  json(read('<p data-nabi-align="r" data-nabi-typeface="serif"><b>앞<img src="/x.png">뒤</b></p>')),
  json(
    read(
      '<p data-nabi-align="r" data-nabi-typeface="serif"><b>앞</b></p>' +
        '<div data-nabi-p data-nabi-align="r"><img src="/x.png"></div>' +
        '<p data-nabi-align="r" data-nabi-typeface="serif"><b>뒤</b></p>',
    ),
  ),
);

eq(
  '블록의 서체는 속 전체를 덮는 마크가 된다',
  json(read('<p data-nabi-typeface="serif">글</p>')),
  '[{"w":"p","ch":[{"w":"tf","a":{"v":"serif"},"ch":["글"]}]}]',
);
eq(
  '블록의 글자 크기도 같은 길이다',
  json(read('<p data-nabi-size="lg">글</p>')),
  '[{"w":"p","ch":[{"w":"fs","a":{"v":"lg"},"ch":["글"]}]}]',
);
eq(
  '제목은 정렬을 제거하고 서체 마크를 덧입는다',
  json(read('<h2 data-nabi-typeface="mono" data-nabi-align="c">글</h2>')),
  '[{"w":"p","a":{"h":2},"ch":[{"w":"tf","a":{"v":"mono"},"ch":["글"]}]}]',
);
eq(
  '속의 마크는 그대로 살아 그 안에 든다',
  json(read('<p data-nabi-typeface="serif">앞 <b>굵게</b> 뒤</p>')),
  '[{"w":"p","ch":[{"w":"tf","a":{"v":"serif"},"ch":["앞 ",{"w":"b","ch":["굵게"]}," 뒤"]}]}]',
);
eq(
  '들여오기는 값을 안 가린다 — 마크로 옮기기만 한다',
  json(read('<p data-nabi-typeface="nonsense">글</p>')),
  '[{"w":"p","ch":[{"w":"tf","a":{"v":"nonsense"},"ch":["글"]}]}]',
);
eq(
  'javascript: 주소는 들여올 때도 평문이 된다',
  json(read('<p><a href="javascript:alert(1)">눌러</a></p>')),
  '[{"w":"p","ch":["눌러"]}]',
);
eq(
  '<p> 와 <div data-nabi-p> 는 둘 다 문단이다',
  json(read('<p>글</p><div data-nabi-p><hr/></div>')),
  '[{"w":"p","ch":["글"]},{"w":"p","ch":[{"w":"hr","ch":[]}]}]',
);
eq(
  '문단을 품은 껍데기는 문단이 아니라 묶음이다',
  json(read('<div><p>가</p><p>나</p></div>')),
  '[{"w":"p","ch":["가"]},{"w":"p","ch":["나"]}]',
);
eq('표식 없는 sole br은 실제 줄로 보존된다', json(read('<p><br></p>')), '[{"w":"p","ch":[{"w":"br","ch":[]}]}]');
eq('표식 있는 편집기 받침만 빈 문단으로 돌아온다', json(read('<p><br data-nabi-filler></p>')), '[{"w":"p","ch":[]}]');
for (const [name, source] of [
  ['empty holder', [{ w: 'p', ch: [] }]],
  ['sole real br', [{ w: 'p', ch: [{ w: 'br', ch: [] }] }]],
  ['trailing real br', [{ w: 'p', ch: ['x', { w: 'br', ch: [] }] }]],
] as const) {
  eq(`${name} published HTML roundtrip`, json(read(renderHtml(source, OPT))), json(source));
  eq(`${name} editor HTML roundtrip`, json(read(renderEditorHtml(source, OPT))), json(source));
}
eq(
  '제목·드롭캡은 되읽고 제목 정렬은 제거한다',
  json(read('<h2 data-nabi-align="c" data-nabi-dropcap="1">제목</h2>')),
  '[{"w":"p","a":{"h":2,"dc":1},"ch":["제목"]}]',
);
eq(
  '표의 횡스크롤 겉옷과 tbody 는 벗겨진다',
  json(read('<div class="nabi-scroll"><table><tbody><tr><td>칸</td></tr></tbody></table></div>')),
  '[{"w":"p","ch":[{"w":"table","ch":[{"w":"tr","ch":[{"w":"td","ch":[{"w":"p","ch":["칸"]}]}]}]}]}]',
);
eq(
  '블록 자리의 들여쓰기 공백은 문단이 되지 않는다',
  json(read('<ul>\n  <li>\n    <p>항목</p>\n  </li>\n</ul>')),
  '[{"w":"p","ch":[{"w":"ul","ch":[{"w":"li","ch":[{"w":"p","ch":["항목"]}]}]}]}]',
);
for (const spaces of ['\u00a0', ' \u00a0 ', '\u3000']) {
  eq('보호된 공백뿐인 HTML 조각도 남는다', json(read(spaces)), JSON.stringify([{ w: 'p', ch: [spaces] }]));
}
eq(
  '출력 관례의 체크박스도 체크로 읽는다',
  json(read('<ul data-nabi-list="task"><li><input type="checkbox" checked><p>한</p></li></ul>')),
  '[{"w":"p","ch":[{"w":"tl","ch":[{"w":"tli","a":{"ck":1},"ch":[{"w":"p","ch":["한"]}]}]}]}]',
);
eq(
  '바깥 관례(pre > code.language-*)의 언어도 따라온다',
  json(read('<pre><code class="language-js">a<br>b</code></pre>')),
  '[{"w":"p","ch":[{"w":"code","a":{"lang":"js"},"ch":["a",{"w":"br","ch":[]},"b"]}]}]',
);

const back = read(view);
eq('왕복 — render → parse → cocoon → render 가 같은 글자열이다 (멱등)', renderHtml(back, OPT), view);
eq(
  '왕복 — 트리도 그대로다 (주소는 URL 표준형으로 한 번 다듬어진다)',
  json(back),
  JSON.stringify($toJson(EXAMPLE)).replace('https://example.com', 'https://example.com/'),
);
eq('왕복 — 두 번째 걸음은 아무것도 안 바꾼다 f(f(x)) = f(x)', json(read(renderHtml(back, OPT))), json(back));
eq('왕복 — 편집기 HTML 도 같은 트리로 되읽힌다', json(read(renderEditorHtml(EXAMPLE, OPT))), json(back));

{
  const chars = $fromJson([{ w: 'p', ch: ['A\u00a0B\u200bC'] }], ENV) as NabiDoc;
  eq('NBSP·ZWSP는 보기 HTML 왕복에서 그대로 남는다', json(read(renderHtml(chars, OPT))), json(chars));
  eq('편집기 HTML 왕복도 NBSP·ZWSP를 보존한다', json(read(renderEditorHtml(chars, OPT))), json(chars));
}

eq('빈 조각에는 빈 문단이 딸려 오지 않는다', fragmentOf(read('')), []);
const lumpFragment = read('<div data-nabi-p><hr/></div>');
eq(
  '단일 물건 조각은 그 물건을 내준다 — 빈 문단은 자식만 갈면 래퍼문단이 된다',
  singleLumpOf(fragmentOf(lumpFragment), ENV)?.w,
  'hr',
);
ok('글 조각은 단일 물건이 아니다', singleLumpOf(fragmentOf(read('<p>글</p>')), ENV) === null);
ok('물건 둘은 단일 물건이 아니다', singleLumpOf(fragmentOf(read('<hr/><hr/>')), ENV) === null);

const index = readFileSync(fileURLToPath(new URL('../src/html/index.ts', import.meta.url)), 'utf8');
ok('이스케이프 함수는 층 밖으로 안 나간다 (06 규칙)', !/\bescape/i.test(index), [index]);

const first = EXAMPLE[0] as ElementNode;
eq('문단 하나 조립은 전체 조립의 한 걸음과 같다', renderParagraphHtml(first, OPT), '<h1>제목글</h1>');
eq(
  '문단 하나 조립도 편집기 갈래를 갖는다 (hydrate 조각)',
  renderParagraphHtml(first, OPT, true),
  '<h1 data-key="n0">제목글</h1>',
);

done('html');
