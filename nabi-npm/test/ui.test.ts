import { $fromJson, type ElementNode } from '../src/schema/index.js';
import { hostOf } from '../src/editor/index.js';
import { caretAt, makeArmed, type Selection } from '../src/caret/index.js';
import { attachFileLink } from '../src/wings/link/attach.js';
import { tinyHtml } from './tiny-html.js';
import { mountSticky } from '../src/ui/sticky.js';
import { $createNabiWith, createNabiWith, makeRegistry, type Registry, type WingField } from '../src/wing/index.js';
import { defaultWings, wings } from '../src/wings/index.js';
import { toolbarSlots } from '../src/wing/toolbar-html.js';
import { makeImageWing } from '../src/wings/img/img.js';
import { safeUrl } from '../src/html/index.js';
import { videoId, youtubeId } from '../src/html/url.js';
import { DICTIONARY, LOCALES, localeDirection, localeOf, makeTranslator, translate } from '../src/locale/index.js';
import { HTML_LABEL, MARKDOWN_LABEL, NABI_LABEL, TEXT_LABEL } from '../src/io/index.js';
import {
  BAND_MARGIN,
  CORE_CSS,
  PANEL_EDGE,
  PANEL_GAP,
  KEYBOARD_STEPS,
  REVEAL_STEPS,
  actionReaches,
  admits,
  bandFix,
  bandOf,
  collectSheets,
  contextGroupsAt,
  edgeShift,
  hasToken,
  isIos,
  ownedAncestor,
  panelShift,
  ownedAncestors,
  ownsKey,
  pressedOf,
  pressedValue,
  promptValid,
  reachAt,
  revealFix,
  revealWalk,
  sheetKey,
  stackValue,
  placeWalk,
  toastOrder,
  toastOverflow,
  underWalk,
  visibleAt,
  type PanelBox,
  type PressEnv,
  type PromptField,
  type Settle,
} from '../src/ui/index.js';
import { silentAsk, type Nabi } from '../src/editor/index.js';
import { done, eq, ok } from './net.js';
import { createTicker } from '../src/ui/index.js';

const registry: Registry = makeRegistry(defaultWings);
const env = registry.env;

const docOf = (json: unknown[]): ReturnType<typeof $fromJson> => $fromJson(json, env);
const at = (path: readonly number[], offset: number): Selection => ({
  anchor: { path, offset },
  focus: { path, offset },
});

function press(json: unknown[], sel: Selection, armed?: PressEnv['armed']): PressEnv {
  const doc = docOf(json);
  if (!doc) throw new Error('그물 문서가 안 선다');
  return { doc, sel, env, registry, ...(armed ? { armed } : {}) };
}

{
  const bold = press([{ w: 'p', ch: [{ w: 'b', ch: ['가나'] }, '다'] }], at([0], 2));
  ok('마크: 굵은 글자 뒤 캐럿은 b 가 눌린다', pressedOf(bold, 'b').on);
  ok('마크: 굵은 글자 뒤 캐럿에 i 는 안 눌린다', !pressedOf(bold, 'i').on);

  const after = press([{ w: 'p', ch: [{ w: 'b', ch: ['가나'] }, '다'] }], at([0], 3));
  ok('마크: 마크 밖 글자 뒤에서는 안 눌린다', !pressedOf(after, 'b').on);

  const head = press([{ w: 'p', ch: [{ w: 'b', ch: ['가나'] }] }], at([0], 0));
  ok('마크: 문단 처음은 무마크다', !pressedOf(head, 'b').on);
}

{
  const yellow = press([{ w: 'p', ch: [{ w: 'hl', a: { c: 'yellow' }, ch: ['글'] }] }], at([0], 1));
  eq('값 마크: 형광펜 값이 눌림에 실린다', pressedOf(yellow, 'hl'), { on: true, value: 'yellow' });
  ok('값 마크: 그 값 칸이 눌린다', pressedValue(yellow, 'hl', 'yellow'));
  ok('값 마크: 다른 값 칸은 안 눌린다', !pressedValue(yellow, 'hl', 'pink'));

  const junk = press([{ w: 'p', ch: [{ w: 'hl', a: { c: 'chartreuse' }, ch: ['글'] }] }], at([0], 1));
  ok('값 마크: 목록 밖 값은 마크가 아니다 — 눌림이 없다', !pressedOf(junk, 'hl').on);
}

{
  const armed = makeArmed();
  armed.arm({ w: 'b', ch: [] });
  const state = press([{ w: 'p', ch: ['글'] }], at([0], 1), armed);
  ok('예약: 버튼만 누른 직후 b 가 눌려 보인다', pressedOf(state, 'b').on);

  const off = makeArmed();
  off.escape('b');
  const escaped = press([{ w: 'p', ch: [{ w: 'b', ch: ['글'] }] }], at([0], 1), off);
  ok('예약: 음수 예약이면 걸린 마크라도 안 눌린 것으로 보인다', !pressedOf(escaped, 'b').on);

  const valued = makeArmed();
  valued.arm({ w: 'hl', a: { c: 'pink' }, ch: [] });
  const armedValue = press([{ w: 'p', ch: ['글'] }], at([0], 1), valued);
  eq('예약: 값 마크 예약도 값을 답한다', pressedOf(armedValue, 'hl'), { on: true, value: 'pink' });
}

{
  const h2 = press([{ w: 'p', a: { h: 2 }, ch: ['제목'] }], at([0], 1));
  eq('문단 속성: 제목 레벨이 값으로 나온다', pressedOf(h2, 'h'), { on: true, value: '2' });
  ok('문단 속성: 그 레벨 칸이 눌린다', pressedValue(h2, 'h', 2));
  ok('문단 속성: 다른 레벨 칸은 안 눌린다', !pressedValue(h2, 'h', 3));
  ok('문단 속성: 제목 아닌 문단은 안 눌린다', !pressedOf(press([{ w: 'p', ch: ['글'] }], at([0], 1)), 'h').on);

  const center = press([{ w: 'p', a: { a: 'c' }, ch: ['글'] }], at([0], 1));
  eq('문단 속성: 정렬 값이 나온다', pressedOf(center, 'align'), { on: true, value: 'c' });
  const cap = press([{ w: 'p', a: { dc: 1 }, ch: ['글'] }], at([0], 1));
  eq('문단 속성: 드롭캡은 불리언 하나다', pressedOf(cap, 'dc'), { on: true, value: '1' });
}

{
  const quote = press([{ w: 'p', ch: [{ w: 'quote', ch: [{ w: 'p', ch: ['글'] }] }] }], at([0, 0, 0], 1));
  ok('컨테이너: 인용 속 캐럿은 quote 가 눌린다', pressedOf(quote, 'quote').on);
  ok('컨테이너: 인용 밖에서는 안 눌린다', !pressedOf(press([{ w: 'p', ch: ['글'] }], at([0], 1)), 'quote').on);

  const code = press([{ w: 'p', ch: [{ w: 'code', a: { lang: 'ts' }, ch: ['x'] }] }], at([0, 0], 1));
  eq('컨테이너: 코드의 눌림 값은 언어다', pressedOf(code, 'code'), { on: true, value: 'ts' });

  const open = press(
    [
      {
        w: 'p',
        ch: [
          {
            w: 'details',
            a: { o: 1 },
            ch: [
              { w: 'summary', ch: ['제목'] },
              { w: 'p', ch: [] },
            ],
          },
        ],
      },
    ],
    at([0, 0, 0], 1),
  );
  eq('컨테이너: 접기의 눌림 값은 상태 토큰이다', pressedOf(open, 'details'), { on: true, value: 'open' });

  ok('도구: clearFormat 은 눌리지 않는다', !pressedOf(press([{ w: 'p', ch: ['글'] }], at([0], 1)), 'clearFormat').on);
}

{
  const cell = (a?: Record<string, unknown>): unknown => ({
    w: 'td',
    ...(a ? { a } : {}),
    ch: [{ w: 'p', ch: ['x'] }],
  });
  const table = (cells: unknown[]): unknown[] => [{ w: 'p', ch: [{ w: 'table', ch: [{ w: 'tr', ch: cells }] }] }];

  const plain = press(table([cell(), cell()]), at([0, 0, 0, 0, 0], 1));
  eq('표: 맨 칸은 토큰이 없다', pressedOf(plain, 'table'), { on: true });

  const header = press(table([cell({ th: 1 }), cell()]), at([0, 0, 0, 0, 0], 1));
  eq('표: 제목 칸은 th 토큰', pressedOf(header, 'table'), { on: true, value: 'th' });

  const both = press(table([cell({ th: 1, colspan: '2' })]), at([0, 0, 0, 0, 0], 1));
  const state = pressedOf(both, 'table');
  eq('표: 병합된 제목 칸은 토큰 둘을 공백으로 잇는다', state.value, 'merged th');
  ok('표: 병합 토글은 merged 토큰으로 눌린다', hasToken(state.value, 'merged'));
  ok('표: 제목 토글은 th 토큰으로 눌린다', hasToken(state.value, 'th'));
  ok('표: 없는 토큰은 안 눌린다', !hasToken(state.value, 'sorted'));
  ok('표: 토큰 더미는 문자열 비교로 읽으면 안 된다', state.value !== 'th' && hasToken(state.value, 'th'));

  const sorted = (cells: unknown[]): unknown[] => [
    { w: 'p', ch: [{ w: 'table', a: { sort: 1 }, ch: [{ w: 'tr', ch: cells }] }] },
  ];
  const onPlain = pressedOf(press(sorted([cell(), cell()]), at([0, 0, 0, 0, 0], 1)), 'table');
  ok('표: 정렬 표식은 표에 사는데 칸 속 캐럿에서 읽힌다', hasToken(onPlain.value, 'sort'));
  const onHeader = pressedOf(press(sorted([cell({ th: 1 }), cell()]), at([0, 0, 0, 0, 0], 1)), 'table');
  ok(
    '표: 칸의 토큰과 표의 토큰이 한 값에 함께 실린다',
    hasToken(onHeader.value, 'th') && hasToken(onHeader.value, 'sort'),
  );
  ok('표: 정렬을 안 켠 표는 그 토큰이 없다', !hasToken(pressedOf(header, 'table').value, 'sort'));

  const sortControl = registry.wingOf('table')?.context?.controls.find((control) => control.name === 'sortable');
  ok('표: 정렬 컨트롤이 토글이다', sortControl?.kind === 'toggle');
  eq('표: 그 토글이 읽는 토큰은 표의 것이다', sortControl?.kind === 'toggle' ? sortControl.token : '', 'sort');
}

{
  const nested = docOf([
    {
      w: 'p',
      ch: [
        {
          w: 'details',
          a: { o: 1 },
          ch: [
            { w: 'summary', ch: ['밖'] },
            {
              w: 'p',
              ch: [
                {
                  w: 'details',
                  ch: [
                    { w: 'summary', ch: ['안'] },
                    { w: 'p', ch: ['글'] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ]);
  const detailsWing = registry.wingOf('details');
  const stack = stackValue(ownedAncestors(nested!, [0, 0, 1, 0, 0, 1, 0], detailsWing!, registry), detailsWing!);
  eq('줄기: 같은 급이 겹치면 안쪽 하나만 답한다', stack, 'shut');

  const table = docOf([
    {
      w: 'p',
      ch: [
        { w: 'table', a: { sort: 1 }, ch: [{ w: 'tr', ch: [{ w: 'td', a: { th: 1 }, ch: [{ w: 'p', ch: ['x'] }] }] }] },
      ],
    },
  ]);
  const tableWing = registry.wingOf('table');
  eq(
    '줄기: 급이 다르면 토큰이 함께 실린다',
    stackValue(ownedAncestors(table!, [0, 0, 0, 0, 0], tableWing!, registry), tableWing!),
    'th sort',
  );
  eq('줄기: 아무도 안 답하면 값이 없다', stackValue([], tableWing!), undefined);
}

{
  ok('토큰: 빈 값은 아무것도 안 품는다', !hasToken(undefined, 'th'));
  ok('토큰: 빈 토큰은 절대 안 맞는다', !hasToken('th', ''));
  ok('토큰: 부분 낱말은 안 맞는다', !hasToken('merged', 'merge'));
  ok('토큰: 여러 칸 사이도 낱말 단위다', hasToken('a  b   c', 'b'));
}

{
  const doc = docOf([{ w: 'p', ch: [{ w: 'quote', ch: [{ w: 'p', ch: ['글'] }] }] }]);
  const quoteWing = registry.wingOf('quote');
  ok('조상: 인용 노드를 찾는다', ownedAncestor(doc!, [0, 0, 0], quoteWing!, registry)?.w === 'quote');
  ok('조상: 없으면 null', ownedAncestor(docOf([{ w: 'p', ch: ['글'] }])!, [0], quoteWing!, registry) === null);
}

{
  const wingOf = (w: string) => registry.wingOf(w)!;
  const reachOf = (json: unknown[], path: readonly number[], offset = 0) =>
    reachAt(docOf(json)!, { path, offset }, registry, env);

  const plain = reachOf([{ w: 'p', ch: ['글'] }], [0]);
  ok('노출: 맨 문단에서는 마크가 보인다', visibleAt(plain, wingOf('b')));
  ok('노출: 맨 문단에서는 표가 보인다', visibleAt(plain, wingOf('table')));
  ok('노출: 맨 문단에서는 제목이 보인다', visibleAt(plain, wingOf('h')));
  ok('노출: 도구는 어디서나 보인다', visibleAt(plain, wingOf('clearFormat')));

  const code = reachOf([{ w: 'p', ch: [{ w: 'code', ch: ['x'] }] }], [0, 0], 1);
  ok('노출: 코드 상자 속에서는 마크가 숨는다', !visibleAt(code, wingOf('b')));
  ok('노출: 코드 상자 속에서는 표가 숨는다', !visibleAt(code, wingOf('table')));
  ok('노출: 코드 상자 속에서도 도구는 보인다', visibleAt(code, wingOf('clearFormat')));

  const summary = reachOf(
    [
      {
        w: 'p',
        ch: [
          {
            w: 'details',
            ch: [
              { w: 'summary', ch: ['제목'] },
              { w: 'p', ch: [] },
            ],
          },
        ],
      },
    ],
    [0, 0, 0],
    1,
  );
  ok('노출: 접기 제목에서는 마크가 보인다', visibleAt(summary, wingOf('b')));
  ok('노출: 접기 제목에는 블록이 못 선다', !visibleAt(summary, wingOf('hr')));

  const wrapper = reachOf([{ w: 'p', ch: [{ w: 'hr', ch: [] }] }], [0], 1);
  ok('노출: 래퍼문단에는 정렬이 보인다', visibleAt(wrapper, wingOf('align')));
  ok('노출: 래퍼문단에는 제목이 숨는다', !visibleAt(wrapper, wingOf('h')));
  ok('노출: 래퍼문단에는 드롭캡이 숨는다', !visibleAt(wrapper, wingOf('dc')));

  const inRow = reachOf(
    [{ w: 'p', ch: [{ w: 'table', ch: [{ w: 'tr', ch: [{ w: 'td', ch: [{ w: 'p', ch: ['x'] }] }] }] }] }],
    [0, 0, 0, 0, 0],
    1,
  );
  ok('노출: 표의 칸 속에서는 블록이 보인다(칸에는 제한 선언이 없다)', visibleAt(inRow, wingOf('hr')));
  ok('노출: 표의 칸 속에서도 마크는 보인다', visibleAt(inRow, wingOf('b')));

  const tableReach = reachOf(
    [{ w: 'p', ch: [{ w: 'table', ch: [{ w: 'tr', ch: [{ w: 'td', ch: [{ w: 'p', ch: ['x'] }] }] }] }] }],
    [0, 0, 0, 0, 0],
    1,
  );
  ok(
    '노출: allows 는 tr 만 받는다',
    !admits(
      {
        ...tableReach,
        blockParent: docOf([{ w: 'p', ch: [{ w: 'table', ch: [] }] }])!.at(0)!.ch[0] as ElementNode,
        blockParentWing: wingOf('table'),
      },
      'hr',
    ),
  );
  ok(
    '노출: allows 가 tr 은 받는다',
    admits(
      {
        ...tableReach,
        blockParent: docOf([{ w: 'p', ch: [{ w: 'table', ch: [] }] }])!.at(0)!.ch[0] as ElementNode,
        blockParentWing: wingOf('table'),
      },
      'tr',
    ),
  );
  ok('노출: 뿌리는 무엇이든 받는다', admits({ ...plain }, 'table'));
}

{
  const groupsOf = (json: unknown[], sel: Selection): readonly string[] =>
    contextGroupsAt(docOf(json)!, sel, registry, env).map((group) => group.wing.w);

  eq('상황 줄: 맨 문단에는 그룹이 없다', groupsOf([{ w: 'p', ch: ['글'] }], at([0], 1)), []);

  eq(
    '상황 줄: 표 속 캐럿은 표 그룹 하나',
    groupsOf(
      [{ w: 'p', ch: [{ w: 'table', ch: [{ w: 'tr', ch: [{ w: 'td', ch: [{ w: 'p', ch: ['x'] }] }] }] }] }],
      at([0, 0, 0, 0, 0], 1),
    ),
    ['table'],
  );

  eq(
    '상황 줄: 링크는 조상이 아니라 캐럿의 마크에서 온다',
    groupsOf([{ w: 'p', ch: [{ w: 'a', a: { href: 'https://a.b' }, ch: ['글'] }] }], at([0], 1)),
    ['a'],
  );

  eq(
    '상황 줄: 래퍼문단의 물건도 그룹이 된다',
    groupsOf([{ w: 'p', ch: [{ w: 'img', a: { src: 'https://a.b/c.png' }, ch: [] }] }], at([0], 1)),
    ['img'],
  );

  eq(
    '상황 줄: 조상은 바깥에서 안으로 선다',
    groupsOf(
      [
        {
          w: 'p',
          ch: [
            {
              w: 'table',
              ch: [{ w: 'tr', ch: [{ w: 'td', ch: [{ w: 'p', ch: [{ w: 'code', ch: ['x'] }] }] }] }],
            },
          ],
        },
      ],
      at([0, 0, 0, 0, 0, 0], 1),
    ),
    ['table', 'code'],
  );

  {
    const doc = docOf([
      {
        w: 'p',
        ch: [
          {
            w: 'table',
            a: { sort: 1 },
            ch: [{ w: 'tr', ch: [{ w: 'td', a: { th: 1 }, ch: [{ w: 'p', ch: ['x'] }] }] }],
          },
        ],
      },
    ]);
    const group = contextGroupsAt(doc!, at([0, 0, 0, 0, 0], 1), registry, env)[0];
    eq(
      '상황 줄: 표 그룹은 칸·행·표를 안에서 밖으로 든다',
      group?.nodes.map((node) => node.w),
      ['td', 'tr', 'table'],
    );
    eq('상황 줄: 그 줄기가 답하는 값에 표의 토큰이 있다', stackValue(group?.nodes ?? [], group!.wing), 'th sort');
  }

  eq(
    '상황 줄: 접기는 제 줄이 없다 (조상이어도 자리를 안 차지한다)',
    groupsOf(
      [
        {
          w: 'p',
          ch: [
            {
              w: 'details',
              ch: [
                { w: 'summary', ch: [] },
                { w: 'p', ch: [{ w: 'code', ch: ['x'] }] },
              ],
            },
          ],
        },
      ],
      at([0, 0, 1, 0], 1),
    ),
    ['code'],
  );
}

{
  eq('locale: 요청한 말이 있으면 그것', translate('close', 'ko'), '닫기');
  eq('locale: 러시아어 취소', translate('cancel', 'ru'), 'Отмена');
  eq('locale: en 에도 없으면 키 그 자체', translate('nope.no.such', 'ko'), 'nope.no.such');
  eq('locale: 나라 꼬리는 떼고 본다', translate('close', 'ko-KR'), '닫기');
  eq('locale: 대소문자·밑줄도 같은 말이다', translate('close', 'KO_kr'), '닫기');
  eq('locale: 모양이 아니면 en 으로', localeOf('!!'), 'en');
  eq('locale: 빈 값도 en 으로', localeOf(undefined), 'en');
  eq('locale: regional and underscore tags normalize once', localeOf('EN_us'), 'en');
  eq('locale: ar regional tag is RTL', localeDirection('ar-EG'), 'rtl');
  eq('locale: ur regional tag is RTL', localeDirection('UR_pk'), 'rtl');
  eq('locale: fa regional tag is RTL', localeDirection('fa-IR'), 'rtl');
  eq('locale: 자리표를 채운다', translate('gridSize', 'en', DICTIONARY, { rows: 3, cols: 4 }), '3 × 4');
  eq('locale: 못 채운 자리는 그대로 둔다', translate('gridSize', 'en', DICTIONARY, { rows: 3 }), '3 × {cols}');

  const expectedLocales = [
    'en',
    'zh',
    'hi',
    'es',
    'ar',
    'fr',
    'bn',
    'pt',
    'ru',
    'id',
    'ur',
    'de',
    'ja',
    'fa',
    'mr',
    'vi',
    'te',
    'ha',
    'tr',
    'sw',
    'ta',
    'ko',
    'th',
    'it',
  ];
  eq('locale: 코어 로케일 순서', [...LOCALES], expectedLocales);
  const tokenPattern = /\{[^{}]+\}/g;
  const holes: string[] = [];
  const invalid: string[] = [];
  for (const [key, entry] of Object.entries(DICTIONARY)) {
    const english = entry.en ?? '';
    const englishTokens = (english.match(tokenPattern) ?? []).sort();
    for (const locale of LOCALES) {
      const value = entry[locale];
      if (typeof value !== 'string' || value.trim() === '') {
        holes.push(`${key}:${locale}`);
        continue;
      }
      if (value.includes('\uFFFD')) invalid.push(`${key}:${locale}:replacement-character`);
      const tokens = (value.match(tokenPattern) ?? []).sort();
      if (tokens.join('\0') !== englishTokens.join('\0')) invalid.push(`${key}:${locale}:placeholders`);
    }
  }
  eq('locale: 코어 사전 누락 없음', holes, []);
  eq('locale: 코어 사전 값 유효', invalid, []);

  const t = makeTranslator('ja');
  eq('locale: 번역기도 같은 규칙', t.t('close'), '閉じる');
  eq('locale: 레코드가 있으면 레코드가 이긴다', t.pick({ ja: '내 말', en: 'mine' }, 'close'), '내 말');
  eq('locale: 레코드에 그 말이 없으면 en', t.pick({ en: 'mine' }, 'close'), 'mine');
  eq('locale: 레코드 자체가 없으면 사전으로', t.pick(undefined, 'close'), '閉じる');

  eq(
    'locale: 11 이 남긴 한국어 하드코딩이 사전으로 왔다',
    translate('openWhileChanged', 'ko').startsWith('작성 중인'),
    true,
  );
}

{
  const missing = registry.wings
    .filter((wing) => wing.button)
    .filter((wing) => {
      const label = wing.button?.label;
      return !label || typeof label['ko'] !== 'string' || typeof label['en'] !== 'string';
    })
    .map((wing) => wing.w);
  ok('사전: 버튼 있는 wing 은 전부 ko·en 이름을 든다', missing.length === 0, missing);

  const noIcon = registry.wings
    .filter((wing) => wing.button && !wing.button.svg && !wing.button.icon)
    .map((wing) => wing.w);
  ok('사전: 버튼 있는 wing 은 전부 아이콘을 든다', noIcon.length === 0, noIcon);

  const noAction = registry.wings.filter((wing) => wing.button && !wing.button.action).map((wing) => wing.w);
  ok('선언: 버튼 있는 wing 은 전부 하는 일을 말한다', noAction.length === 0, noAction);

  const { nabi } = $createNabiWith(defaultWings, { parseHtml: tinyHtml });
  const dead: string[] = [];
  for (const wing of registry.wings) {
    const action = wing.button?.action;
    if (!action || action.kind === 'mark' || action.kind === 'file' || action.kind === 'host') continue;
    if (!nabi.applyCommand(action.command, {}) && !registry.commands[action.command])
      dead.push(`${wing.w} → ${action.command}`);
  }
  ok('선언: 버튼이 부르는 커맨드가 전부 실재한다', dead.length === 0, dead);

  const deadContext: string[] = [];
  for (const wing of registry.wings) {
    for (const control of wing.context?.controls ?? []) {
      if (control.kind === 'lightbox') continue;
      if (!registry.commands[control.command]) deadContext.push(`${wing.w}.${control.name} → ${control.command}`);
    }
  }
  ok('선언: 상황 줄 컨트롤의 커맨드가 전부 실재한다', deadContext.length === 0, deadContext);

  const namelessControl: string[] = [];
  for (const wing of registry.wings) {
    for (const control of wing.context?.controls ?? []) {
      if (!control.label || typeof control.label['en'] !== 'string') namelessControl.push(`${wing.w}.${control.name}`);
    }
  }
  ok('사전: 상황 줄 컨트롤도 전부 이름을 든다', namelessControl.length === 0, namelessControl);

  const noPlaceholder = LOCALES.filter((code) => typeof (DICTIONARY['placeholder'] ?? {})[code] !== 'string');
  ok('사전: 빈 편집기의 안내글은 열네 말을 다 든다', noPlaceholder.length === 0, noPlaceholder);

  const IO_PREFIXES = ['io.', 'save.'];
  const ioKeys = Object.keys(DICTIONARY).filter((key) => IO_PREFIXES.some((p) => key.startsWith(p)));
  ok('사전: io·save 키가 실재한다', ioKeys.length >= 5, String(ioKeys.length));
  const holes: string[] = [];
  for (const key of ioKeys) {
    const entry = DICTIONARY[key] ?? {};
    for (const code of LOCALES) {
      if (typeof entry[code] !== 'string' || entry[code] === '') holes.push(`${key}:${code}`);
    }
  }
  ok('사전: 붙여넣기·저장 판의 말이 열네 말을 다 든다', holes.length === 0, holes);

  const GONE_KEYS = ['io.text', 'io.html', 'io.markdown', 'io.nabi'];
  const revived = GONE_KEYS.filter((key) => key in DICTIONARY);
  ok('사전: 형식 이름 키는 사전에 없다 (marks.ts 가 든다)', revived.length === 0, revived);
  eq(
    '내장 형식 넷은 영어 고정 대문자다',
    [HTML_LABEL, MARKDOWN_LABEL, TEXT_LABEL, NABI_LABEL],
    ['HTML', 'MARKDOWN', 'TEXT', 'NABI'],
  );
  const rawKey = LOCALES.filter((code) => translate('io.title', code) === 'io.title');
  ok('사전: 판 제목이 키 그대로 새는 로케일이 없다', rawKey.length === 0, rawKey);
  eq('사전: 판 제목은 "붙여넣기" 다', translate('io.title', 'ko'), '붙여넣기');
  const noExt = LOCALES.filter((code) => !translate('save.as', code).includes('{ext}'));
  ok('사전: "{ext} 로 저장" 의 자리표가 열넷에 다 있다', noExt.length === 0, noExt);
  eq('사전: 자리표는 확장자로 채워진다', translate('save.as', 'ko', DICTIONARY, { ext: '.md' }), '.md 로 저장');
}

{
  const sheets = collectSheets(registry);
  ok('CSS: 코어 시트가 맨 앞이다', sheets[0] === CORE_CSS.trim());
  ok('CSS: 같은 글은 한 번만 실린다', new Set(sheets).size === sheets.length);

  {
    const hover = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-btn:hover {'));
    const hoverBody = hover.slice(0, hover.indexOf('}'));
    ok('CSS: 툴바 hover는 은은한 배경으로 보인다', /background-color:\s*var\(--nabi-soft\)/.test(hoverBody));
    const on = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-btn.on, .nabi-btn.on:hover {'));
    const onBody = on.slice(0, on.indexOf('}'));
    ok(
      'CSS: 선택 상태는 연한 강조색 배경으로 보인다',
      /background:\s*color-mix\(in srgb, var\(--nabi-accent\) 12%, var\(--nabi-bg\)\)/.test(onBody) &&
        /box-shadow:\s*none/.test(onBody),
    );
    const tap = CORE_CSS.slice(CORE_CSS.indexOf('@keyframes nabi-tap'));
    ok('CSS: 누름 반응은 아래로 내려갔다 돌아온다', /translateY\(2px\)/.test(tap.slice(0, tap.indexOf('\n}'))));
    ok('CSS: 버튼 아닌 요소도 같은 tap 클래스를 쓴다', CORE_CSS.includes('.nabi-tap { animation: nabi-tap'));
    ok(
      'CSS: 네이티브 active도 아래로 눌린다',
      /\.nabi-btn:active:not\(:disabled\)[\s\S]*?translateY\(2px\)/.test(CORE_CSS),
    );
  }

  {
    const rule = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-tools {'));
    const body = rule.slice(0, rule.indexOf('}'));
    ok('CSS: 도구 상자가 위치 잡힌 층에 선다', /position:\s*relative/.test(body));
    ok('CSS: 도구 상자가 단추 줄보다 위다', /z-index:\s*[1-9]/.test(body));

    const groupRule = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-group {'));
    const groupPad = /padding:\s*([^;]+);/.exec(groupRule.slice(0, groupRule.indexOf('}')))?.[1]?.trim();
    const toolsPad = /padding-block:\s*([^;]+);/.exec(body)?.[1]?.trim();
    eq('CSS: 도구와 그룹이 같은 세로 패딩을 두른다', toolsPad, groupPad);

    const rowRule = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-toolbar-row {'));
    const rowBody = rowRule.slice(0, rowRule.indexOf('}'));
    ok(
      'CSS: 툴바 줄은 세로 여백을 안 든다 (도구가 어디에 살든 같은 바닥)',
      !/padding:\s*[^;]*rem\s+[^;]*;/.test(rowBody),
    );
    const chromeRule = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-toolbar {'));
    ok(
      'CSS: 세로 여백은 크롬이 한 번만 준다',
      /padding-block:\s*[^;]+;/.test(chromeRule.slice(0, chromeRule.indexOf('}'))),
    );
  }

  {
    const mark = '.nabi-content.nabi-editing { min-block-size:';
    ok('CSS: 편집 표면에 최소 높이가 선다', CORE_CSS.includes(mark));
    const rule = CORE_CSS.slice(CORE_CSS.indexOf(mark));
    const body = rule.slice(0, rule.indexOf('}'));
    ok(
      'CSS: 최소 높이는 호스트가 이길 수 있는 대체값이다',
      /min-block-size:\s*var\(--nabi-content-min-height,\s*12\.5rem\)/.test(body),
    );
    ok('CSS: 코어는 그 토큰을 정의하지 않는다', !/--nabi-content-min-height:\s/.test(CORE_CSS));
    ok('CSS: 발행 문서 본문에는 최소 높이가 없다', !/(^|\n)\.nabi-content \{[^}]*min-block-size/.test(CORE_CSS));
    ok(
      'CSS: 미리보기 카드의 최소 높이는 화면의 절반이다',
      CORE_CSS.includes('.nabi-preview { min-block-size: min(50dvh, 100%); }'),
    );
  }

  {
    const mark = '.nabi-content :is(p, h1, h2, h3, h4, h5, h6):empty { min-block-size:';
    ok('CSS: 발행 빈 문단마다 한 줄 높이가 선다', CORE_CSS.includes(mark));
    const rule = CORE_CSS.slice(CORE_CSS.indexOf(mark));
    const body = rule.slice(0, rule.indexOf('}'));
    ok('CSS: 빈 문단 높이는 그 문단의 줄 높이를 따른다', /min-block-size:\s*1lh/.test(body));
  }

  {
    const mark =
      '.nabi-content.nabi-editing:not(:focus):has(> :is(p, h1, h2, h3, h4, h5, h6):only-child > br:only-child)::before';
    const rule = CORE_CSS.slice(CORE_CSS.indexOf(mark));
    const body = rule.slice(0, rule.indexOf('}'));
    ok('CSS: 안내글은 편집 뿌리의 층이다', CORE_CSS.includes(mark));
    ok('CSS: 포커스 중에는 안내글 가상 요소가 IME 조합 자리에서 물러난다', mark.includes(':not(:focus)'));
    ok('CSS: 안내글이 문서 블록의 몸에 안 붙는다', !CORE_CSS.includes(':only-child:has(> br:only-child)::before'));
    ok('CSS: 편집 뿌리가 위치 잡힌 층이다', /\.nabi-content\.nabi-editing \{[^}]*position:\s*relative/.test(CORE_CSS));
    ok('CSS: 빈 판정은 받침 br 하나를 본다', /> br:only-child/.test(mark));
    ok('CSS: 빈 제목 줄에도 안내글이 선다', /:is\(p, h1, h2, h3, h4, h5, h6\)/.test(mark));
    ok('CSS: 안내글의 말은 변수로 온다 — 없으면 안 뜬다', /content:\s*var\(--nabi-placeholder,\s*""\)/.test(body));
    ok('CSS: 안내글은 흐름 밖에 선다 — 캐럿이 안 밀린다', /position:\s*absolute/.test(body));
    ok('CSS: 안내글이 글자와 같은 안쪽 여백에 선다', /padding:\s*inherit/.test(body));
    ok('CSS: 안내글은 손을 안 받는다', /pointer-events:\s*none/.test(body));
    ok('CSS: 안내글은 골라지지 않는다', /user-select:\s*none/.test(body));
    ok('CSS: 안내글의 자리는 논리 좌표다', /inset-inline:/.test(body) && !/\bleft:/.test(body));
    ok('CSS: 안내글은 줄의 정렬을 안 따라간다', /text-align:\s*start/.test(body));
    ok('CSS: 안내글의 줄바꿈이 살아 있다', /white-space:\s*pre-line/.test(body));
    ok(
      'CSS: 안내글 색은 토큰으로 갈아 끼운다',
      /color:\s*var\(--nabi-placeholder-color,\s*var\(--nabi-placeholder-color-fallback,\s*#[0-9a-f]{8}\)\)/.test(body),
    );
    ok('CSS: 코어는 --nabi-placeholder-color 를 정의하지 않는다', !/--nabi-placeholder-color:/.test(CORE_CSS));
    {
      const dark = CORE_CSS.slice(CORE_CSS.indexOf(':is(.nabi, .nabi-scrim)[data-nabi-theme="dark"]'));
      const block = dark.slice(0, dark.indexOf('\n}'));
      ok(
        'CSS: 안내글 색의 대체값이 다크에서 다시 선다',
        /--nabi-placeholder-color-fallback:\s*#[0-9a-f]{8};/.test(block),
      );
    }
  }

  {
    const touch = CORE_CSS.slice(CORE_CSS.indexOf('@media (pointer: coarse)'));
    ok('CSS: 상황 줄에 손가락 분기가 있다', touch.startsWith('@media (pointer: coarse)'));
    const branch = touch.slice(0, touch.indexOf('\n}'));
    ok('CSS: 그 분기가 접힌 줄에 세로 틈을 준다', /\.nabi-context\s*\{[^}]*gap:\s*\.25rem/.test(branch));
    ok(
      'CSS: 그 분기의 줄 높이가 일반 도구 크기 토큰을 쓴다',
      /\.nabi-ctx-group\s*\{[^}]*min-block-size:\s*var\(--nabi-control-size\)/.test(branch),
    );
    ok('CSS: 그룹 안에서 접힌 줄도 벌어진다', /\.nabi-ctx-group\s*\{[^}]*gap:\s*\.25rem\s+\.1875rem/.test(branch));
    ok(
      'CSS: 손가락 기기도 같은 작은 단추를 쓴다',
      /\.nabi-context \.nabi-btn\s*\{[^}]*block-size:\s*2rem/.test(branch),
    );
    ok(
      'CSS: 그 분기에서 적는 칸이 16px 아래로 안 내려간다',
      /\.nabi-input\s*\{[^}]*font-size:\s*var\(--nabi-touch-font-size,\s*16px\)/.test(branch),
    );
    ok('CSS: 코어는 --nabi-touch-font-size 를 정의하지 않는다', !/--nabi-touch-font-size:/.test(CORE_CSS));
    ok(
      'CSS: 확대를 막는 길은 안 쓴다',
      !/user-scalable\s*[:=]|maximum-scale\s*[:=]/.test(CORE_CSS.replace(/\/\*[\s\S]*?\*\//g, '')),
    );
    ok(
      'CSS: 손가락 기기도 같은 작은 눈금을 쓴다',
      /\.nabi-context \.nabi-range\s*\{[^}]*block-size:\s*1\.75rem/.test(branch),
    );
  }

  {
    const sheet = registry.wingOf('table')?.styles ?? '';
    const mark = sheet.slice(sheet.indexOf('.nabi-content.nabi-editing table[data-nabi-sortable]'));
    ok('CSS: 정렬 표식은 편집 화면에만 선다', mark.startsWith('.nabi-content.nabi-editing table[data-nabi-sortable]'));
    ok('CSS: 표식은 첫 행의 칸에 선다 — 붙는 쪽이 단추를 다는 그 자리다', /tr:first-child > :is\(th, td\)/.test(mark));
    ok(
      'CSS: 병합이 보이면 표식도 안 선다 (붙는 쪽이 거절하는 표다)',
      /:not\(:has\(\[colspan\], \[rowspan\]\)\)/.test(mark),
    );
    ok(
      'CSS: 표식의 그림이 viewer 의 원본 아이콘과 같다',
      mark.includes('--nabi-icon-viewer-sort-original') && mark.includes('--nabi-default-icon-sort-original'),
    );
  }

  {
    const list = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-choose-list, .nabi-save-list {'));
    const listBody = list.slice(0, list.indexOf('}'));
    ok('CSS: 두 판의 격자가 한 규칙이다', listBody.length > 0);
    ok('CSS: 고르는 판의 자리는 격자로 선다', /display:\s*grid/.test(listBody));
    ok('CSS: 열은 셋까지고 그 수를 밖에서 받는다', /repeat\(var\(--nabi-grid-cols,\s*3\)/.test(listBody));
    ok('CSS: 격자는 가운데로 모인다', /justify-content:\s*center/.test(listBody));

    const card = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-choose, .nabi-save {'));
    const cardBody = card.slice(0, card.indexOf('}'));
    ok('CSS: 판은 내용에 맞춰 줄어든다', /inline-size:\s*fit-content/.test(cardBody));
    ok('CSS: 판의 폭은 상한으로만 묶인다', /max-inline-size:\s*min\(24rem,\s*100%\)/.test(cardBody));

    const title = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-choose-title, .nabi-save-title {'));
    ok('CSS: 판 제목은 가운데다', /text-align:\s*center/.test(title.slice(0, title.indexOf('}'))));

    const row = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-choose-row, .nabi-save-row {'));
    const rowBody = row.slice(0, row.indexOf('}'));
    ok('CSS: 한 자리는 그림 위 이름 아래로 쌓인다', /flex-direction:\s*column/.test(rowBody));
    ok('CSS: 그 스택은 가로로도 가운데다', /align-items:\s*center/.test(rowBody));
    ok('CSS: 이름도 가운데 정렬이다', /text-align:\s*center/.test(rowBody));
    ok('CSS: 이름은 굵지 않다', /font-weight:\s*400/.test(rowBody));
    ok('CSS: 이름은 작다', /font-size:\s*\.6\d*rem/.test(rowBody));

    ok('CSS: 옵션 칸은 맨바탕이다', /background:\s*none/.test(rowBody));

    const aimed = CORE_CSS.slice(
      CORE_CSS.indexOf('.nabi-choose-row[aria-selected="true"], .nabi-save-row[aria-selected="true"] {'),
    );
    const aimedBody = aimed.slice(0, aimed.indexOf('}'));
    ok('CSS: 겨눔 표식도 두 판이 한 규칙이다', aimedBody.length > 0);
    ok('CSS: 겨눈 자리에 선택 테두리를 더하지 않는다', !/border-color:/.test(aimedBody));
    ok('CSS: 겨눈 자리는 연한 강조색 배경으로 구분한다', /background:\s*color-mix\(/.test(aimedBody));
    ok('CSS: 옵션 칸에 호버 칠이 없다', !CORE_CSS.includes('.nabi-choose-row:hover'));
    ok(
      'CSS: 저장 판 칸에도 호버 칠이 없다',
      !CORE_CSS.includes('.nabi-save-row:hover') && !CORE_CSS.includes('.nabi-save-format'),
    );
    ok(
      'CSS: 겨눔이 아이콘 색을 안 바꾼다',
      !CORE_CSS.includes('.nabi-choose-row[aria-selected="true"] .nabi-choose-icon'),
    );

    const name = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-save-name {'));
    ok('CSS: 이름 줄은 칸과 표식을 한 줄에 세운다', /display:\s*flex/.test(name.slice(0, name.indexOf('}'))));
    const note = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-save-note {'));
    const noteBody = note.slice(0, note.indexOf('}'));
    const noteSize = Number(/font-size:\s*\.(\d+)rem/.exec(noteBody)?.[1] ?? '99');
    ok('CSS: 손실 한 마디는 이름보다 작다', noteSize < 64, String(noteSize));
    ok('CSS: 손실 한 마디에 경고색이 없다', /color:\s*var\(--nabi-muted\)/.test(noteBody));
    const mark = CORE_CSS.slice(CORE_CSS.indexOf('.nabi-save-icon svg {'));
    const markBody = mark.slice(0, mark.indexOf('}'));
    ok(
      'CSS: 저장 판 그림은 한 크기다',
      /inline-size:\s*(\d+)px/.test(markBody) && /block-size:\s*(\d+)px/.test(markBody),
    );
  }

  const family = ['h', 'align', 'dc'].map((w) => registry.wingOf(w)?.styles);
  ok('CSS: 문단 속성 셋이 같은 시트를 든다', new Set(family).size === 1 && family[0] !== undefined);
  ok('CSS: 그 시트는 목록에 한 번만 있다', sheets.filter((sheet) => sheet === family[0]?.trim()).length === 1);
  ok(
    'CSS: 편집 표면은 first-letter 대신 실제 첫 글자 요소를 그린다',
    CORE_CSS.includes('.nabi-content:not(.nabi-editing) [data-nabi-dropcap="1"]::first-letter') &&
      CORE_CSS.includes('.nabi-content.nabi-editing [data-nabi-dropcap-letter]') &&
      !CORE_CSS.includes('.nabi-content [data-nabi-dropcap="1"]::first-letter'),
  );

  const lists = ['ul', 'ol', 'tl'].map((w) => registry.wingOf(w)?.styles);
  ok('CSS: 리스트 셋도 같은 시트를 든다', new Set(lists).size === 1 && lists[0] !== undefined);
  ok('CSS: 그 시트도 한 번만 있다', sheets.filter((sheet) => sheet === lists[0]?.trim()).length === 1);

  eq('CSS: 같은 글은 같은 지문', sheetKey('a{b:c}'), sheetKey('a{b:c}'));
  ok('CSS: 다른 글은 다른 지문', sheetKey('a{b:c}') !== sheetKey('a{b:d}'));

  const bare = collectSheets(makeRegistry([]), '');
  eq('CSS: 빈 코어 시트는 안 실린다', bare.length, 0);
}

{
  const view = { top: 0, bottom: 800 };
  const band = bandOf(120, view);
  eq('띠: 위 변은 크롬의 아랫변', band.top, 120);
  eq('띠: 아래 변은 시각 뷰포트의 아래', band.bottom, 800);
  eq('띠: 크롬이 없으면 창의 위가 위 변', bandOf(null, view).top, 0);
  eq('띠: 흘러간 막대는 창의 위에게 진다', bandOf(-50, view).top, 0);

  const inside = { top: 400, bottom: 420 };
  eq('띠: 안에 있으면 0 — 화면은 가만있는다', bandFix(inside, band, 800), 0);

  const above = { top: 100, bottom: 120 };
  eq('띠: 위로 벗어나면 음수(위로 구른다)', bandFix(above, band, 800), 100 - (120 + 20));
  const below = { top: 790, bottom: 810 };
  eq('띠: 아래로 벗어나면 양수(아래로 구른다)', bandFix(below, band, 800), 810 - (800 - 20));

  const tall = { top: 60, bottom: 120 };
  eq('띠: 여유는 최대 28px', bandFix(tall, band, 800), 60 - (120 + BAND_MARGIN));

  eq('띠: 보정은 창 하나로 잘린다', bandFix({ top: -5000, bottom: -4980 }, band, 800), -800);
  eq('띠: 띠보다 큰 캐럿은 위를 맞춘다', bandFix({ top: 60, bottom: 1400 }, band, 800), 60 - 120);
  eq('띠: 높이 0 인 띠에서는 안 움직인다', bandFix(inside, { top: 300, bottom: 300 }, 800), 0);

  eq('띠: 편집 뒤 — 툴바에 잠기면 잠긴 만큼 내린다', revealFix(above, band, 800), 100 - (120 + 20));
  eq(
    '띠: 편집 뒤 — 문서가 줄어 화면 위로 밀려난 캐럿도 같은 갈래',
    revealFix({ top: -98, bottom: -71 }, band, 800),
    -98 - (120 + 27),
  );
  eq('띠: 편집 뒤 — 띠 안이면 0', revealFix(inside, band, 800), 0);
  eq('띠: 편집 뒤 — 아래로 벗어난 캐럿은 안 건드린다', revealFix(below, band, 800), 0);
  eq('띠: 편집 뒤 — 보정은 창 하나로 잘린다', revealFix({ top: -5000, bottom: -4980 }, band, 800), -800);

  {
    const walked: number[] = [];
    let scroll = 963;
    const chromeBottom = (): number => Math.min(80, 878 - scroll);
    const caretTop = (): number => 666 - scroll;
    const total = revealWalk(
      REVEAL_STEPS,
      () => ({
        caret: { top: caretTop(), bottom: caretTop() + 27 },
        band: bandOf(chromeBottom(), { top: 0, bottom: 848 }),
        limit: 848,
      }),
      (delta) => {
        walked.push(delta);
        scroll += delta;
        return delta;
      },
    );
    eq('띠: 걸음걸이 — 첫 걸음은 화면 밖 크롬으로 셈한다(그래서 모자라다)', walked[0], -324);
    eq('띠: 걸음걸이 — 크롬이 도로 서면 남은 만큼을 마저 민다', walked[1], -80);
    eq('띠: 걸음걸이 — 두 걸음이면 멎는다', walked.length, 2);
    eq('띠: 걸음걸이 — 민 만큼의 합', total, -404);
    ok('띠: 걸음걸이 — 끝나면 캐럿이 크롬 아래다', caretTop() >= chromeBottom());
  }
  {
    let tries = 0;
    const total = revealWalk(
      REVEAL_STEPS,
      () => {
        tries += 1;
        return { caret: { top: -300, bottom: -273 }, band: { top: 0, bottom: 848 }, limit: 848 };
      },
      () => 0,
    );
    eq('띠: 걸음걸이 — 안 움직이면 한 번으로 그만둔다', tries, 1);
    eq('띠: 걸음걸이 — 못 움직였으면 합도 0', total, 0);
  }
  {
    let pushed = 0;
    let scroll = 400;
    revealWalk(
      REVEAL_STEPS,
      () => ({
        caret: { top: 122 - (scroll - 400), bottom: 149 - (scroll - 400) },
        band: bandOf(110 - (scroll - 400), { top: 0, bottom: 848 }),
        limit: 848,
      }),
      (delta) => {
        pushed += 1;
        scroll += delta;
        return delta;
      },
    );
    eq('띠: 걸음걸이 — 나아지지 않으면 화면을 끝없이 안 끌어올린다', pushed, 1);
  }
  {
    let pushed = 0;
    revealWalk(
      REVEAL_STEPS,
      () => null,
      () => (pushed += 1),
    );
    eq('띠: 걸음걸이 — 잴 것이 없으면 안 민다', pushed, 0);
  }
  {
    let pushed = 0;
    revealWalk(
      REVEAL_STEPS,
      () => ({ caret: inside, band, limit: 800 }),
      () => (pushed += 1),
    );
    eq('띠: 걸음걸이 — 띠 안이면 한 걸음도 안 민다', pushed, 0);
  }

  const once = (
    caret: { top: number; bottom: number },
    use: { top: number; bottom: number },
    limit: number,
  ): number => {
    let asked = 0;
    underWalk(
      1,
      () => ({ caret, band: use, limit }),
      (delta) => {
        asked = delta;
        return delta;
      },
    );
    return asked;
  };
  {
    const tight = { top: 353, bottom: 377 };
    const out = { top: 368, bottom: 384 };
    eq('띠: 키보드 걸음 — 위 변만 보는 눈은 못 본다', revealFix(out, tight, 377), -1);
    eq('띠: 키보드 걸음 — 아래로 벗어난 만큼 민다(크롬에 가리기 전까지)', once(out, tight, 377), 15);

    const covered = { top: 100, bottom: 120 };
    eq('띠: 키보드 걸음 — 가렸으면 위 변이 이긴다', once(covered, band, 800), revealFix(covered, band, 800));

    eq(
      '띠: 키보드 걸음 — 둘 다 못 맞추면 안 민다(위 변 우선)',
      once({ top: 300, bottom: 340 }, { top: 300, bottom: 330 }, 800),
      0,
    );

    eq('띠: 키보드 걸음 — 아래가 성하면 위 변의 여유만 본다', once(inside, band, 800), 0);
    eq('띠: 키보드 걸음 — 높이 0 인 띠에서는 안 움직인다', once(inside, { top: 300, bottom: 300 }, 800), 0);
  }
  {
    let tries = 0;
    const total = underWalk(
      REVEAL_STEPS,
      () => {
        tries += 1;
        return { caret: { top: 368, bottom: 384 }, band: { top: 353, bottom: 377 }, limit: 377 };
      },
      () => 0,
    );
    eq('띠: 키보드 걸음 — 안 움직이면 한 번으로 그만둔다', tries, 1);
    eq('띠: 키보드 걸음 — 못 움직였으면 합도 0', total, 0);
  }
  {
    let scroll = 0;
    const walked: number[] = [];
    underWalk(
      REVEAL_STEPS,
      () => ({
        caret: { top: 368 - scroll, bottom: 384 - scroll },
        band: bandOf(353 - scroll, { top: 0, bottom: 377 }),
        limit: 377,
      }),
      (delta) => {
        walked.push(delta);
        scroll += delta;
        return delta;
      },
    );
    ok(
      '띠: 키보드 걸음 — 걸음마다 작아진다',
      walked.every((d, i) => i === 0 || Math.abs(d) < Math.abs(walked[i - 1] as number)),
    );
    ok('띠: 키보드 걸음 — 끝나면 캐럿이 창 안이다', 384 - scroll <= 377);
  }
  {
    let pushed = 0;
    underWalk(
      REVEAL_STEPS,
      () => null,
      () => (pushed += 1),
    );
    eq('띠: 키보드 걸음 — 잴 것이 없으면 안 민다', pushed, 0);
  }

  {
    const seen = (ruler: number, offsetTop: number, height: number): { top: number; bottom: number } => {
      const top = ruler + offsetTop;
      return { top, bottom: top + height };
    };
    const caret = { top: 455, bottom: 471 };

    const ios = seen(-337, 337, 377);
    eq('좌표계: iOS 는 예전 식과 같다 — 위', ios.top, 0);
    eq('좌표계: iOS 는 예전 식과 같다 — 아래', ios.bottom, 377);

    const blind = bandOf(510, { top: 0, bottom: 462 });
    eq('좌표계: 예전 식은 안드로이드에서 띠를 뒤집었다', blind.bottom - blind.top, -48);
    eq('좌표계: 뒤집힌 띠에서는 아무것도 안 한다(눈이 멀었다)', bandFix(caret, blind, 462), 0);

    const android = seen(0, 322, 462);
    eq('좌표계: 안드로이드의 띠는 offsetTop 에서 시작한다', android.top, 322);
    eq('좌표계: 안드로이드의 띠 아래', android.bottom, 784);
    const upright = bandOf(510, android);
    ok('좌표계: 바로 세운 띠는 안 뒤집힌다', upright.bottom > upright.top);
    eq('좌표계: 바로 세우면 잠긴 것이 보인다', revealFix(caret, upright, 462), 455 - (510 + 16));

    const desk = seen(0, 0, 800);
    eq('좌표계: 데스크톱은 한 값도 안 달라진다 — 위', desk.top, 0);
    eq('좌표계: 데스크톱은 한 값도 안 달라진다 — 아래', desk.bottom, 800);

    eq('좌표계: 사파리 ⓐ 밀어내는 형 — 창의 위', seen(-337, 337, 377).top, 0);
    eq('좌표계: 사파리 ⓑ 깎는 형 — 표식을 안 재도 창이 맞다', seen(0, 0, 377).top, 0);
    eq('좌표계: 사파리 ⓑ 깎는 형 — 창의 아래', seen(0, 0, 377).bottom, 377);
  }

  {
    const window377 = { top: 0, bottom: 377 };
    const caret = { top: 492, bottom: 508 };

    const flipped = bandOf(477, window377);
    ok('띠: 툴바가 창 아래로 나가면 띠가 뒤집힌다', flipped.bottom - flipped.top < 0);
    eq('띠: 뒤집힌 띠는 눈이 먼다 — 아무것도 안 한다', bandFix(caret, flipped, 377), 0);

    const only = bandOf(null, window377);
    eq('띠: 창만 기준이면 띠가 창 그대로다', only.top, 0);
    let asked = 0;
    underWalk(
      1,
      () => ({ caret, band: only, limit: 377 }),
      (delta) => {
        asked = delta;
        return delta;
      },
    );
    eq('띠: 창만 기준이면 캐럿을 창 안으로 끌어올린다', asked, 508 - (377 - 16));

    eq('띠: 툴바가 창 안이면 그대로 위 변이다', bandOf(120, window377).top, 120);
  }

  {
    const place = (
      caret: { top: number; bottom: number },
      use: { top: number; bottom: number },
      limit: number,
    ): number => {
      let asked = 0;
      placeWalk(
        1,
        () => ({ caret, band: use, limit }),
        (delta) => {
          asked = delta;
          return delta;
        },
      );
      return asked;
    };
    const aimOf = (windowTop: number, windowBottom: number, barHeight: number) => ({
      top: windowTop + barHeight,
      bottom: windowBottom,
    });

    const iosWindow = { top: 0, bottom: 377 };
    const iosCaret = { top: 355, bottom: 371 };
    {
      let asked = 0;
      underWalk(
        1,
        () => ({ caret: iosCaret, band: bandOf(340, iosWindow), limit: 377 }),
        (d) => {
          asked = d;
          return d;
        },
      );
      eq('겨눔: 편집 문 — 모자란 만큼만 민다(최소 넛지)', asked, 371 - (377 - 16));
      ok('겨눔: 편집 문의 걸음은 뷰포트 문보다 훨씬 작다', Math.abs(asked) < 20);
      let idle = 0;
      underWalk(
        1,
        () => ({ caret: { top: 250, bottom: 266 }, band: bandOf(200, iosWindow), limit: 377 }),
        (d) => {
          idle = d;
          return d;
        },
      );
      eq('겨눔: 편집 문 — 띠 한가운데면 안 민다', idle, 0);
    }
    eq('겨눔: 뷰포트 문 — 툴바를 창 맨 위로 끌어올린다', place(iosCaret, aimOf(0, 377, 188), 377), 355 - (188 + 16));

    eq(
      '겨눔: 뷰포트 문 — 가림은 place 가 아니라 넛지의 몫',
      place({ top: 491, bottom: 507 }, aimOf(322, 854, 188), 532),
      0,
    );
    eq(
      '겨눔: 안드로이드의 19px 잠김을 넛지가 −35 로 잡는다',
      revealFix({ top: 491, bottom: 507 }, bandOf(510, { top: 322, bottom: 854 }), 532),
      491 - (510 + 16),
    );

    eq(
      '겨눔: 뷰포트 문 — 캐럿이 과녁보다 위면 **안 민다**',
      place({ top: 100, bottom: 116 }, aimOf(0, 377, 188), 377),
      0,
    );
    ok(
      '겨눔: 뷰포트 문 — 캐럿이 과녁보다 아래면 위로 민다',
      place({ top: 300, bottom: 316 }, aimOf(0, 377, 188), 377) > 0,
    );
    eq('겨눔: 뷰포트 문 — 제자리면 0', place({ top: 204, bottom: 220 }, aimOf(0, 377, 188), 377), 0);
    eq('겨눔: 뷰포트 문 — 툴바가 창보다 크면 안 민다', place(iosCaret, aimOf(0, 377, 400), 377), 0);

    const seat = (windowTop: number, windowBottom: number, barTop: number, barH: number, caretTop: number) => {
      let scroll = 0;
      placeWalk(
        KEYBOARD_STEPS,
        () => ({
          caret: { top: caretTop - scroll, bottom: caretTop - scroll + 16 },
          band: aimOf(windowTop, windowBottom, barH),
          limit: windowBottom - windowTop,
        }),
        (delta) => {
          scroll += delta;
          return delta;
        },
      );
      return { 툴바위: Math.max(windowTop, barTop - scroll), 캐럿위: caretTop - scroll };
    };
    {
      const r = seat(0, 377, 123, 188, 326);
      ok('겨눔: 아이폰 사파리 — 툴바가 창 맨 위에 붙는다', r.툴바위 - 0 <= 2);
      ok('겨눔: 아이폰 사파리 — 빈자리가 사라진다', r.툴바위 - 0 < 3);
      ok('겨눔: 아이폰 사파리 — 캐럿은 툴바 밑 한 줄 자리', Math.abs(r.캐럿위 - (188 + 16)) <= 2);
    }
    {
      const r = seat(0, 359, 105, 188, 308);
      ok('겨눔: 아이폰 크롬 — 툴바가 창 맨 위에 붙는다', r.툴바위 - 0 <= 2);
      ok('겨눔: 아이폰 크롬 — 빈자리가 사라진다', r.툴바위 - 0 < 3);
    }
    {
      const r = seat(337, 714, 460, 188, 663);
      ok('겨눔: 아이폰 ⓐ — 툴바가 창 맨 위에 붙는다', r.툴바위 - 337 <= 2);
      ok('겨눔: 아이폰 ⓐ — 빈자리가 사라진다', r.툴바위 - 337 < 3);
    }
    {
      const r = seat(322, 854, 337, 188, 539);
      ok('겨눔: 안드로이드 — 툴바가 창 맨 위에 붙는다', r.툴바위 - 322 <= 2);
      ok('겨눔: 안드로이드 — 빈자리가 사라진다', r.툴바위 - 322 < 3);
      ok('겨눔: 안드로이드 — 이미 거의 붙어 있어 조금만 움직인다', Math.abs(539 - r.캐럿위) <= 20);
    }
    {
      let pushed = 0;
      placeWalk(
        KEYBOARD_STEPS,
        () => ({ caret: { top: 326, bottom: 342 }, band: aimOf(0, 377, 188), limit: 377 }),
        () => {
          pushed += 1;
          return 0;
        },
      );
      eq('겨눔: 못 붙으면 한 번으로 그만둔다', pushed, 1);
    }

    {
      let pushed = 0;
      placeWalk(
        KEYBOARD_STEPS,
        () => ({ caret: { top: 700, bottom: 716 }, band: aimOf(322, 854, 188), limit: 532 }),
        () => {
          pushed += 1;
          return 0;
        },
      );
      eq('겨눔: 뷰포트 문 — 못 움직이면 한 번으로 그만둔다', pushed, 1);
    }
    eq('겨눔: 키보드가 선 걸음은 다섯까지다', KEYBOARD_STEPS, 5);
    ok('겨눔: 데스크톱은 셋 그대로다', REVEAL_STEPS === 3 && KEYBOARD_STEPS > REVEAL_STEPS);
  }

  ok('띠: 아이폰은 iOS 다', isIos('… iPhone OS 17 …', 'iPhone', 5));
  ok('띠: 손가락 닿는 맥은 아이패드다', isIos('… Macintosh …', 'MacIntel', 5));
  ok('띠: 보통 맥은 iOS 가 아니다', !isIos('… Macintosh …', 'MacIntel', 0));
  ok('띠: 안드로이드는 iOS 가 아니다', !isIos('… Android 14 …', 'Linux armv8l', 5));
}

{
  eq('판: 뷰포트 안이면 안 민다', edgeShift(100, 200, 1000), 0);
  eq('판: 뒤로 넘치면 그만큼 당긴다', edgeShift(900, 200, 1000), 1000 - PANEL_EDGE - 200 - 900);
  eq('판: 앞으로 넘치면 여백까지 민다', edgeShift(-30, 200, 1000), PANEL_EDGE + 30);
  eq('판: 여백에 딱 선 판은 그대로', edgeShift(PANEL_EDGE, 1000 - 2 * PANEL_EDGE, 1000), 0);
  eq('판: 화면보다 큰 판은 앞을 맞춘다', edgeShift(40, 2000, 1000), PANEL_EDGE - 40);

  const box = (patch: Partial<PanelBox>): PanelBox => ({
    left: 100,
    top: 100,
    width: 200,
    height: 150,
    anchorTop: 60,
    viewWidth: 1000,
    viewHeight: 800,
    ...patch,
  });

  eq('판: 화면 안이면 두 축 모두 0', panelShift(box({})), { dx: 0, dy: 0 });

  eq('판: 오른쪽 넘침은 왼쪽으로', panelShift(box({ left: 900 })).dx, 1000 - PANEL_EDGE - 200 - 900);
  eq('판: 왼쪽 넘침은 오른쪽으로', panelShift(box({ left: -20 })).dx, PANEL_EDGE + 20);

  const band = { viewLeft: 300, viewWidth: 400 };
  eq('판: 편집기 안이면 안 민다', panelShift(box({ left: 350, ...band })).dx, 0);
  eq(
    '판: 화면 안이어도 편집기 오른쪽을 넘으면 당긴다',
    panelShift(box({ left: 600, ...band })).dx,
    700 - PANEL_EDGE - 200 - 600,
  );
  eq('판: 편집기 왼쪽을 넘으면 민다', panelShift(box({ left: 280, ...band })).dx, 300 + PANEL_EDGE - 280);
  eq(
    '판: 띠를 안 주면 옛 셈 그대로',
    panelShift(box({ left: 900 })).dx,
    panelShift(box({ left: 900, viewLeft: 0 })).dx,
  );

  const flip = panelShift(box({ top: 700, anchorTop: 660 }));
  eq('판: 아래가 막히면 버튼 위로 뒤집는다', flip.dy, 660 - PANEL_GAP - 150 - 700);

  const squeeze = panelShift(box({ top: 700, anchorTop: 20, viewHeight: 800 }));
  eq('판: 위도 좁으면 뒤집지 않고 올려붙인다', squeeze.dy, 800 - PANEL_EDGE - 150 - 700);

  eq('판: 화면보다 큰 판은 위를 맞춘다', panelShift(box({ top: 100, height: 900 })).dy, PANEL_EDGE - 100);

  const doorOf = (name: string): string | undefined => {
    const wing = registry.wingOf(name);
    const decls = wing?.buttons ?? (wing?.button ? [wing.button] : []);
    return decls.map((decl) => decl.action?.kind).find((kind) => kind === 'prompt' || kind === 'grid');
  };
  eq('판: 링크는 주소 상자로 연다', doorOf('a'), 'prompt');
  eq('판: 이미지는 주소 상자로 연다', doorOf('img'), 'prompt');
  eq('판: 유튜브는 주소 상자로 연다', doorOf('youtube'), 'prompt');
  eq('판: 표는 격자로 연다', doorOf('table'), 'grid');
  eq('판: 저장은 버튼에 붙는 판이 아니다', doorOf('save'), undefined);

  const both = panelShift(box({ left: 950, top: 780, anchorTop: 20 }));
  eq('판: 좌우와 위아래가 한 번에 잡힌다', both, {
    dx: 1000 - PANEL_EDGE - 200 - 950,
    dy: 800 - PANEL_EDGE - 150 - 780,
  });
}

{
  const askFields = (name: string): readonly WingField[] => {
    const action = registry.wingOf(name)?.button?.action;
    return action && action.kind === 'prompt' ? action.fields : [];
  };

  const asPrompt = (fields: readonly WingField[]): PromptField[] =>
    fields.map((field) => ({
      name: field.name,
      label: field.name,
      ...(field.optional ? { optional: true } : {}),
      ...(field.validate ? { validate: field.validate } : {}),
    }));

  const opens = (name: string, values: Readonly<Record<string, string>>): boolean =>
    promptValid(asPrompt(askFields(name)), values);

  ok('잠금: 링크는 http 주소면 열린다', opens('a', { href: 'https://example.com/x' }));
  ok('잠금: 링크는 같은 사이트 상대 경로도 열린다', opens('a', { href: '/docs/x' }));
  ok('잠금: 링크는 빈 주소면 잠긴다', !opens('a', { href: '' }));
  ok('잠금: 링크는 아무 글자나 넣으면 잠긴다', !opens('a', { href: '그냥 글자' }));
  ok('잠금: 링크는 javascript: 면 잠긴다', !opens('a', { href: 'javascript:alert(1)' }));
  ok('잠금: 링크의 첨부 칸은 비어도 열린다', opens('a', { href: 'https://example.com/x', file: '' }));
  ok('잠금: 링크의 첨부 칸은 아무 글자나 받는다', opens('a', { href: 'https://example.com/x', file: 'PDF' }));

  const urls = ['https://a.example/x.png', '/img/x.png', '//evil.example/x.png', 'javascript:alert(1)', 'x'];
  const imgSplit = urls.filter((url) => opens('img', { src: url }) !== (safeUrl(url) !== null));
  ok('잠금: 그림의 확인이 커맨드와 같은 답을 낸다', imgSplit.length === 0, imgSplit);
  ok('잠금: 기본 그림 wing 은 blob: 을 잠근다', !opens('img', { src: 'blob:https://a.example/1' }));
  const localImage = makeImageWing({ allowLocalUrls: true }).button?.action;
  const localFields = localImage && localImage.kind === 'prompt' ? localImage.fields : [];
  ok(
    '잠금: 로컬을 여는 그림 wing 은 blob: 이 열린다',
    promptValid(asPrompt(localFields), { src: 'blob:https://a.example/1' }),
  );

  const videos = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'dQw4w9WgXcQ',
    'https://vimeo.com/12345',
    'https://www.youtube.com/watch?v=short',
    '유튜브',
  ];
  const tubeSplit = videos.filter(
    (raw) => opens('youtube', { v: raw }) !== ((youtubeId(raw) ?? videoId(raw)) !== null),
  );
  ok('잠금: 유튜브의 확인이 커맨드와 같은 답을 낸다', tubeSplit.length === 0, tubeSplit);
  ok('잠금: 유튜브는 남의 영상 주소면 잠긴다', !opens('youtube', { v: 'https://vimeo.com/12345' }));
  ok('잠금: 유튜브는 영상 id 한 개로도 열린다', opens('youtube', { v: 'dQw4w9WgXcQ' }));

  eq('잠금: 저장은 물어보는 판을 안 든다', askFields('save').length, 0);

  const noGuard = ['a', 'img', 'youtube'].filter((w) =>
    askFields(w).every((field) => field.optional || field.validate === undefined),
  );
  ok('잠금: 주소를 받는 wing 셋은 전부 형식 검사를 든다', noGuard.length === 0, noGuard);

  const okLabel = DICTIONARY['ok'] ?? {};
  const holes = LOCALES.filter((locale) => typeof okLabel[locale] !== 'string' || okLabel[locale] === '');
  ok('사전: 확인 단추 글자가 14 로케일을 다 든다', holes.length === 0, holes);
  eq('사전: 확인 단추는 한국어로 "확인"', translate('ok', 'ko'), '확인');
}

{
  const clock = (): {
    now(): number;
    schedule(fn: () => void, ms: number): () => void;
    run(ms: number): void;
    pending(): number;
  } => {
    let at = 0;
    let seq = 0;
    const jobs = new Map<number, { at: number; fn: () => void }>();
    return {
      now: () => at,
      schedule(fn, ms) {
        seq += 1;
        const id = seq;
        jobs.set(id, { at: at + ms, fn });
        return () => jobs.delete(id);
      },
      run(ms) {
        const until = at + ms;
        for (;;) {
          let next: [number, { at: number; fn: () => void }] | null = null;
          for (const entry of jobs) if (!next || entry[1].at < next[1].at) next = entry;
          if (!next || next[1].at > until) break;
          jobs.delete(next[0]);
          at = next[1].at;
          next[1].fn();
        }
        at = until;
      },
      pending: () => jobs.size,
    };
  };

  {
    const c = clock();
    const seen: number[] = [];
    const t = createTicker({
      size: 1_000_000,
      bandwidth: 12_500_000,
      onChange: (v) => seen.push(v),
      now: c.now,
      schedule: c.schedule,
    });
    c.run(5000);
    ok('티커: 콜백이 하나도 안 와도 숫자가 걷는다', seen.length > 0);
    eq('티커: 완료 전에는 99 를 안 넘는다', Math.max(...seen) <= 99, true);
    let rising = true;
    for (let i = 1; i < seen.length; i += 1) if ((seen[i] as number) < (seen[i - 1] as number)) rising = false;
    ok('티커: 숫자는 뒤로 안 간다', rising);
    t.stop();
  }

  {
    const c = clock();
    const seen: number[] = [];
    const t = createTicker({
      size: 1_000_000,
      bandwidth: 12_500_000,
      onChange: (v) => seen.push(v),
      now: c.now,
      schedule: c.schedule,
    });
    c.run(300);
    const before = seen[seen.length - 1] ?? 0;
    t.report(60);
    eq('티커: 앞선 진짜 콜백은 따라잡는다', seen[seen.length - 1], 60);
    ok('티커: 그전까지는 짐작이 몰고 있었다', before < 60);
    t.report(10);
    eq('티커: 뒤처진 콜백에 숫자가 안 내려간다', seen[seen.length - 1], 60);
    t.report(100);
    eq('티커: 100 이 와도 완료 전에는 99 다', seen[seen.length - 1], 99);
    t.stop();
  }

  {
    const c = clock();
    let last = -1;
    const t = createTicker({
      size: 500,
      bandwidth: 12_500_000,
      onChange: (v) => {
        last = v;
      },
      now: c.now,
      schedule: c.schedule,
    });
    let settled = false;
    void t.finish().then(() => {
      settled = true;
    });
    c.run(400);
    await Promise.resolve();
    await Promise.resolve();
    eq('티커: 완료 꼬리가 100 까지 간다', last, 100);
    ok('티커: 꼬리가 끝나면 약속이 풀린다', settled);
  }

  {
    const c = clock();
    let ticker!: ReturnType<typeof createTicker>;
    let calls = 0;
    ticker = createTicker({
      size: 500,
      bandwidth: 12_500_000,
      onChange: () => {
        calls += 1;
        if (calls === 1) void ticker.finish();
      },
      now: c.now,
      schedule: c.schedule,
    });
    c.run(1000);
    ok(
      '티커: regular tick 안의 finish 재진입 뒤에도 하나의 꼬리만 남긴다',
      calls > 0 && calls <= 20 && c.pending() === 0,
    );
    ticker.stop();
  }

  {
    const c = clock();
    const seen: number[] = [];
    const t = createTicker({
      size: 1_000_000,
      bandwidth: 0,
      onChange: (v) => seen.push(v),
      now: c.now,
      schedule: c.schedule,
    });
    c.run(5000);
    eq('티커: 꺼 두면 혼자 안 걷는다', seen.length, 0);
    t.report(42);
    eq('티커: 꺼 두면 진짜 콜백이 그대로 보인다', seen, [42]);
    t.stop();
  }
}

{
  const slot = (seq: number, ends: number): { seq: number; ends: number } => ({ seq, ends });

  eq(
    'toast 차례: 남은 시간이 많은 것이 위다',
    toastOrder([slot(0, 5000), slot(1, 1000), slot(2, 3000)]).map((s) => s.seq),
    [0, 2, 1],
  );
  eq(
    'toast 차례: 시간이 같으면 새것이 위다 (C/B/A)',
    toastOrder([slot(0, 1000), slot(1, 1000), slot(2, 1000)]).map((s) => s.seq),
    [2, 1, 0],
  );

  eq(
    'toast 넘침: 남은 시간이 가장 적은 것부터 걷는다',
    toastOverflow([slot(0, 5000), slot(1, 1000), slot(2, 3000), slot(3, 4000)], 3).map((s) => s.seq),
    [1],
  );
  eq(
    'toast 넘침: 시간이 같으면 먼저 온 것부터 걷는다',
    toastOverflow([slot(0, 1000), slot(1, 1000), slot(2, 1000), slot(3, 1000)], 2).map((s) => s.seq),
    [0, 1],
  );
  eq('toast 넘침: 상한 안이면 아무것도 안 걷는다', toastOverflow([slot(0, 1000)], 3), []);
  eq(
    'toast 넘침: 새것도 남은 시간이 가장 적으면 걷힌다',
    toastOverflow([slot(0, 5000), slot(1, 4000), slot(2, 3000), slot(3, 500)], 3).map((s) => s.seq),
    [3],
  );
}

{
  const heard: string[] = [];
  const { nabi: hosted } = createNabiWith(defaultWings, {
    toast: (level, message, ms) => heard.push(`${level}:${message}:${ms ?? '-'}`),
  });
  hostOf(hosted).toast('warn', '말', 700);
  eq('toast 배선: 호스트 콜백이 그대로 받는다 (ms 포함)', heard, ['warn:말:700']);

  const sunk: string[] = [];
  hostOf(hosted).bindToast((level, message) => sunk.push(`${level}:${message}`));
  hostOf(hosted).toast('info', '또');
  eq('toast 배선: 콜백이 있으면 그릇은 안 불린다', sunk, []);

  const { nabi: bare } = createNabiWith(defaultWings, {});
  hostOf(bare).toast('info', '허공');
  const unbind = hostOf(bare).bindToast((level, message) => sunk.push(`${level}:${message}`));
  hostOf(bare).toast('error', '이제');
  eq('toast 배선: 콜백이 없으면 그릇이 받는다', sunk, ['error:이제']);
  unbind();
  hostOf(bare).toast('info', '뗀 뒤');
  eq('toast 배선: 그릇을 떼면 다시 침묵이다', sunk, ['error:이제']);

  eq('toast 결: 기본 시간은 1초다', hostOf(bare).toastMs, 1000);
  eq('toast 결: 기본 상한은 3이다', hostOf(bare).toastMax, 3);
  const { nabi: tuned } = createNabiWith(defaultWings, { toastMs: 4000, toastMax: 5 });
  eq('toast 결: 옵션이 기본 그릇의 결을 바꾼다', [hostOf(tuned).toastMs, hostOf(tuned).toastMax], [4000, 5]);
}

{
  const said: string[] = [];
  const { nabi } = createNabiWith(defaultWings, {});
  hostOf(nabi).bindToast((level, message, ms) => said.push(`${level}:${message}:${ms ?? '-'}`));
  hostOf(nabi).ask.message('알림 하나');
  eq('ask 통합: 기본 message 는 toast(info) 다', said, ['info:알림 하나:-']);
  eq('ask 통합: 기본 confirm 은 여전히 아니오다', hostOf(nabi).ask.confirm('버릴까?'), false);

  const { nabi: half } = createNabiWith(defaultWings, { ask: { confirm: () => true } });
  const halfSaid: string[] = [];
  hostOf(half).bindToast((level, message) => halfSaid.push(`${level}:${message}`));
  hostOf(half).ask.message('반만');
  eq('ask 통합: confirm 만 끼워도 message 는 toast 다', halfSaid, ['info:반만']);
  eq('ask 통합: 끼운 confirm 이 이긴다', hostOf(half).ask.confirm('열까?'), true);

  const mine: string[] = [];
  const { nabi: asked } = createNabiWith(defaultWings, { ask: { message: (text) => mine.push(text) } });
  const stray: string[] = [];
  hostOf(asked).bindToast((level, message) => stray.push(`${level}:${message}`));
  hostOf(asked).ask.message('내 상자로');
  eq('ask 통합: 끼운 message 가 이긴다', mine, ['내 상자로']);
  eq('ask 통합: 그때 toast 그릇은 조용하다', stray, []);

  silentAsk.message('허공에');
  eq('ask 통합: silentAsk 는 여전히 아니오다', silentAsk.confirm('예?'), false);
}

{
  const original = [{ w: 'p', ch: ['앞', { w: 'a', a: { href: '/f/x.txt', file: 'txt' }, ch: ['첨부파일'] }, '뒤'] }];
  const { nabi } = createNabiWith(defaultWings, { doc: original });
  const holderId = (hostOf(nabi).doc()[0] as ElementNode)._id as string;

  const pickedNames = new Set<string>();
  const anchorEl: {
    previousSibling: null;
    getAttribute(name: string): string | null;
    setAttribute(name: string, value: string): void;
    removeAttribute(name: string): void;
    closest(q: string): unknown;
  } = {
    previousSibling: null,
    getAttribute: (name) => (name === 'href' ? '/f/x.txt' : name === 'data-nabi-file' ? 'txt' : null),
    setAttribute: (name) => void pickedNames.add(name),
    removeAttribute: (name) => void pickedNames.delete(name),
    closest: (q) => (q === 'a[data-nabi-file]' ? anchorEl : holderEl),
  };
  const holderEl = {
    getAttribute: (name: string) => (name === 'data-key' ? holderId : null),
    querySelectorAll: () => [anchorEl],
    closest: () => null,
  };
  const listeners = new Map<string, (ev: unknown) => void>();
  const root = {
    addEventListener: (type: string, handler: unknown) => void listeners.set(type, handler as (ev: unknown) => void),
    removeEventListener: () => undefined,
    contains: () => true,
    focus: () => undefined,
    querySelector: (q: string) => (q.includes(holderId) ? holderEl : null),
  } as unknown as HTMLElement;

  const stop = attachFileLink({
    root,
    nabi,
    doc: hostOf(nabi).doc,
    env: hostOf(nabi).env,
    pathOfKey: (id) => (id === holderId ? [0] : null),
    onDispose: () => undefined,
  });
  const span = (): [number, number] => {
    const s = nabi.getSelection();
    return [s.anchor.offset, s.focus.offset];
  };
  const savedHtml = nabi.getHtml();
  eq(
    '첨부의 저장값 — 링크 마크 그대로다(다른 껍데기가 안 생긴다)',
    savedHtml,
    '<p>앞<a href="/f/x.txt" data-nabi-file="txt" download>첨부파일</a>뒤</p>',
  );

  let prevented = 0;
  const gesture = { button: 0, shiftKey: false, target: anchorEl, preventDefault: () => void (prevented += 1) };
  listeners.get('mousedown')?.(gesture);
  eq('누름이 첨부를 통째로 고른다 — [1, 5)', span(), [1, 5]);
  ok('물건 표식(data-nabi-picked)이 그 a 에 얹힌다', pickedNames.has('data-nabi-picked'));
  eq('mousedown 을 삼켰다', prevented, 1);
  listeners.get('mouseup')?.(gesture);
  listeners.get('click')?.(gesture);
  eq('mouseup·click 까지 세 걸음을 다 삼켰다', prevented, 3);
  eq('고르기는 저장값을 안 바꾼다', nabi.getHtml(), savedHtml);

  nabi.select(caretAt({ path: [0], offset: 1 }));
  eq('경계에는 캐럿이 선다 — 표식은 걷힌다', [span(), pickedNames.size], [[1, 1], 0]);
  nabi.select(caretAt({ path: [0], offset: 3 }));
  eq('속의 캐럿은 통째 고르기가 된다', span(), [1, 5]);
  ok('그때도 물건 표식이 선다', pickedNames.has('data-nabi-picked'));

  nabi.select({ anchor: { path: [0], offset: 0 }, focus: { path: [0], offset: 3 } });
  eq('스친 범위는 첨부 끝까지 넓어진다', span(), [0, 5]);
  eq('꼭 맞게 덮은 것이 아니면 표식이 없다', pickedNames.size, 0);

  nabi.select(caretAt({ path: [0], offset: 3 }));
  nabi.applyCommand('deleteBackward');
  eq('골라진 첨부는 한 번에 통째로 걷힌다', nabi.getJson(), [{ w: 'p', ch: ['앞뒤'] }]);
  eq('걷힌 뒤 표식도 걷힌다', pickedNames.size, 0);
  nabi.undo();
  eq('되돌리기 한 걸음에 통째로 돌아온다', nabi.getJson(), original);
  stop();
}

{
  const { nabi } = $createNabiWith(defaultWings, { parseHtml: tinyHtml });
  const saved = '<p>앞<a href="/f/x.txt" data-nabi-file="txt" download>첨부파일</a>뒤</p>';
  ok('첨부 HTML 이 들어온다', nabi.setHtml(saved));
  eq('첨부의 저장값 왕복 — 글자 하나 안 바뀐다', nabi.getHtml(), saved);
}

{
  const box = (...inside: string[]) => ({ contains: (node: unknown) => inside.includes(String(node)) });
  const surface = box('글', '글속');
  const row = box('단추');

  ok('표면 안에서 난 키는 우리 것', ownsKey({ surface, root: row }, '글속'));
  ok('툴바 줄에서 난 키도 우리 것', ownsKey({ surface, root: row }, '단추'));
  ok('남의 편집기·호스트 칸에서 난 키는 우리 것이 아니다', !ownsKey({ surface, root: row }, '옆편집기'));
  ok('겨눔 없는 키(target 이 없다)도 우리 것이 아니다', !ownsKey({ surface, root: row }, null));
  ok('표면을 안 주면 옛길(문서 전체)이다', ownsKey({ root: row }, '아무데나'));

  const wired = (savePanel: boolean, onHost: boolean) => ({ savePanel, onHost });
  ok('커맨드 갈래는 언제나 닿는다', actionReaches({ kind: 'command', command: 'openFile' }, wired(false, false)));
  ok('마크 갈래도 언제나 닿는다', actionReaches({ kind: 'mark' }, wired(false, false)));
  ok('저장 판을 끼웠으면 host 갈래가 닿는다', actionReaches({ kind: 'host' }, wired(true, false)));
  ok('호스트가 받기로 했으면 닿는다', actionReaches({ kind: 'host' }, wired(false, true)));
  ok('둘 다 없으면 안 닿는다 — 키를 안 삼킨다', !actionReaches({ kind: 'host' }, wired(false, false)));
  ok('선언이 없는 단추는 안 닿는다', !actionReaches(undefined, wired(true, true)));
}

{
  const basic = makeRegistry(wings().allBasic().build());
  const keysOf = (reg: Registry): string[] =>
    toolbarSlots(reg, makeTranslator('ko'))
      .map((slot) => slot.decl.accelerator)
      .filter((key): key is string => key !== undefined);
  ok('allBasic 편집기에는 mod+s 가 없다', !keysOf(basic).includes('mod+s'));
  ok('allBasic 편집기에는 mod+o 가 없다', !keysOf(basic).includes('mod+o'));
  const withFile = makeRegistry(wings().allBasic().use('save').use('open').build());
  ok('wing 을 들면 mod+s 가 산다', keysOf(withFile).includes('mod+s'));
  ok('wing 을 들면 mod+o 가 산다', keysOf(withFile).includes('mod+o'));
}

{
  interface WorldOptions {
    readonly innerHeight?: number;
    readonly bar?: number;
    readonly chromeDocTop?: number;
    readonly sticky?: boolean;
    readonly stickTop?: number;
    readonly vvOffsetTop?: number;
    readonly fixedTop?: number;
    readonly stickyInset?: number;
    readonly caretDoc?: number;
    readonly caretHeight?: number;
    readonly scrollY?: number;
    readonly maxScroll?: number;
  }

  function makeWorld(options: WorldOptions = {}) {
    const innerHeight = options.innerHeight ?? 812;
    let bar = options.bar ?? 188;
    let chromeDocTop = options.chromeDocTop ?? 0;
    let caretDoc = options.caretDoc ?? 0;
    let caretHeight = options.caretHeight ?? 19;
    let scrollY = options.scrollY ?? 0;
    const maxScroll = options.maxScroll ?? 100000;
    let keyboard = 0;
    let viewportOffset = options.vvOffsetTop ?? 0;
    let moved = 0;

    const frames = new Map<number, () => void>();
    let frameId = 0;
    const quiets: Array<() => void> = [];
    const winListeners = new Map<string, Set<() => void>>();
    const vvListeners = new Map<string, Set<() => void>>();
    const surfaceListeners = new Map<string, Set<() => void>>();
    let queuedScrolls = 0;

    const on = (map: Map<string, Set<() => void>>, type: string, fn: () => void): void => {
      const set = map.get(type) ?? new Set<() => void>();
      set.add(fn);
      map.set(type, set);
    };
    const off = (map: Map<string, Set<() => void>>, type: string, fn: () => void): void => {
      map.get(type)?.delete(fn);
    };
    const fire = (map: Map<string, Set<() => void>>, type: string): void => {
      for (const fn of [...(map.get(type) ?? [])]) fn();
    };

    const glued = options.sticky !== false;
    const stickTop = options.stickTop ?? 0;
    const chromeRect = () => {
      const raw = chromeDocTop - scrollY;
      const top = glued ? Math.max(stickTop, raw) : raw;
      return { top, bottom: top + bar, height: bar };
    };
    const caretRect = () => {
      const top = caretDoc - scrollY;
      return { top, bottom: top + caretHeight, height: caretHeight };
    };

    const visual = {
      get offsetTop() {
        return keyboard > 0 ? viewportOffset : 0;
      },
      get height() {
        return innerHeight - keyboard;
      },
      addEventListener: (type: string, fn: () => void) => on(vvListeners, type, fn),
      removeEventListener: (type: string, fn: () => void) => off(vvListeners, type, fn),
    };

    const view = {
      visualViewport: visual,
      get innerHeight() {
        return innerHeight;
      },
      get scrollY() {
        return scrollY;
      },
      navigator: { userAgent: 'net', platform: 'Net', maxTouchPoints: 0 },
      getComputedStyle: () => ({ top: `${options.stickyInset ?? 0}px` }),
      scrollBy: (opts: { top: number }) => {
        const before = scrollY;
        scrollY = Math.min(maxScroll, Math.max(0, scrollY + opts.top));
        moved += scrollY - before;
        if (scrollY !== before) queuedScrolls += 1;
      },
      requestAnimationFrame: (fn: () => void) => {
        frameId += 1;
        frames.set(frameId, fn);
        return frameId;
      },
      cancelAnimationFrame: (id: number) => void frames.delete(id),
      addEventListener: (type: string, fn: () => void) => on(winListeners, type, fn),
      removeEventListener: (type: string, fn: () => void) => off(winListeners, type, fn),
      ResizeObserver: class {
        readonly fn: () => void;
        constructor(fn: () => void) {
          this.fn = fn;
          sizeWatchers.add(this);
        }
        observe(): void {
          this.fn();
        }
        disconnect(): void {
          sizeWatchers.delete(this);
        }
      },
    };
    const sizeWatchers = new Set<{ fn: () => void }>();

    const selection = {
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: caretRect, startContainer: null }),
    };

    const owner = {
      defaultView: view,
      documentElement: {
        get clientHeight() {
          return innerHeight;
        },
      },
      body: { append: () => undefined },
      createElement: () => ({
        setAttribute: () => undefined,
        style: { cssText: '' },
        getBoundingClientRect: () => ({ top: options.fixedTop ?? 0 }),
        remove: () => undefined,
      }),
      getSelection: () => selection,
      activeElement: null,
    };

    const vars = new Map<string, string>();
    const root = {
      ownerDocument: owner,
      style: {
        getPropertyValue: (name: string) => vars.get(name) ?? '',
        setProperty: (name: string, value: string) => void vars.set(name, value),
        removeProperty: (name: string) => void vars.delete(name),
      },
    };
    const surface = {
      addEventListener: (type: string, fn: () => void) => on(surfaceListeners, type, fn),
      removeEventListener: (type: string, fn: () => void) => off(surfaceListeners, type, fn),
    };
    const chrome = { getBoundingClientRect: chromeRect };

    const settle: Settle = {
      busy: () => false,
      onSettle: () => () => undefined,
      afterViewport: (fn) => void quiets.push(fn),
      unmount: () => undefined,
    };

    let onChange: ((change: { doc: boolean }) => void) | null = null;
    const nabi = {
      onChange: (fn: (change: { doc: boolean }) => void) => {
        onChange = fn;
        return () => void (onChange = null);
      },
    } as unknown as Nabi;

    const sticky = mountSticky({
      root: root as unknown as HTMLElement,
      surface: surface as unknown as HTMLElement,
      chrome: chrome as unknown as HTMLElement,
      settle,
      nabi,
      iosBranch: false,
    });

    const flushScroll = (): void => {
      const n = queuedScrolls;
      queuedScrolls = 0;
      for (let i = 0; i < n; i += 1) fire(winListeners, 'scroll');
    };

    return {
      sticky,
      get scrollY() {
        return scrollY;
      },
      get moved() {
        return moved;
      },
      resetMoved: () => void (moved = 0),
      caret: caretRect,
      chrome: chromeRect,
      band: () => {
        const off = keyboard > 0 ? (options.vvOffsetTop ?? 0) : 0;
        const ruler = off > 0 ? (options.fixedTop ?? 0) : 0;
        const top = ruler + off;
        const bottom = top + (innerHeight - keyboard);
        const cb = chromeRect().bottom;
        return { top: cb < bottom ? Math.max(top, cb) : top, bottom };
      },
      focus: () => fire(surfaceListeners, 'focus'),
      blur: () => fire(surfaceListeners, 'blur'),
      touch: () => fire(winListeners, 'pointerdown'),
      scroll: (to: number) => {
        pause(350);
        flushScroll();
        scrollY = Math.min(maxScroll, Math.max(0, to));
        fire(winListeners, 'scroll');
      },
      browserScroll: (to: number) => {
        flushScroll();
        scrollY = Math.min(maxScroll, Math.max(0, to));
        fire(winListeners, 'scroll');
      },
      keyboard: (px: number) => {
        keyboard = px;
        fire(vvListeners, 'resize');
      },
      pan: (top: number) => {
        viewportOffset = top;
        fire(vvListeners, 'scroll');
      },
      bar: (px: number) => void (bar = px),
      growBar: (px: number) => {
        bar = px;
        for (const w of [...sizeWatchers]) w.fn();
      },
      pokeBar: () => {
        for (const w of [...sizeWatchers]) w.fn();
      },
      watchers: () => sizeWatchers.size,
      edit: (grow = 0) => {
        caretDoc += grow;
        onChange?.({ doc: true });
      },
      frame: () => {
        flushScroll();
        const run = [...frames.values()];
        frames.clear();
        for (const fn of run) fn();
      },
      quiet: () => {
        const run = quiets.splice(0, quiets.length);
        for (const fn of run) fn();
      },
      pending: () => frames.size,
      style: (name: string) => vars.get(name),
      viewportListeners: () => [...vvListeners.values()].reduce((total, listeners) => total + listeners.size, 0),
    };
  }

  const round = (n: number): number => Math.round(n * 100) / 100;

  const pause = (ms: number): void => {
    const until = Date.now() + ms;
    while (Date.now() < until);
  };

  {
    const w = makeWorld({ bar: 48, caretDoc: 2250, scrollY: 2000 });
    w.focus();
    w.keyboard(435);
    w.frame();
    w.quiet();
    w.frame();
    eq('긴 문서에서 키보드가 열려도 이미 보이는 캐럿은 제자리에 둔다', w.scrollY, 2000);
    w.sticky.unmount();
  }

  {
    const w = makeWorld({ bar: 48, caretDoc: 1800, scrollY: 2000 });
    w.focus();
    w.keyboard(0);
    w.frame();
    w.quiet();
    w.frame();
    eq('포커스 직후 같은 뷰포트 사건을 키보드 급변으로 오인하지 않는다', w.moved, 0);
    w.sticky.unmount();
  }

  {
    const w = makeWorld({ bar: 48, stickTop: 64, stickyInset: 64, caretDoc: 2250, scrollY: 2000 });
    w.focus();
    w.keyboard(435);
    w.frame();
    w.quiet();
    w.frame();
    eq('고정 헤더 아래에 붙은 툴바 여백을 없애려고 화면을 밀지 않는다', w.moved, 0);
    w.sticky.unmount();
  }

  {
    const w = makeWorld({ bar: 48, caretDoc: 2250, scrollY: 2000 });
    w.focus();
    for (const height of [60, 110, 180, 260, 435]) {
      w.keyboard(height);
      w.frame();
    }
    w.quiet();
    w.frame();
    w.touch();
    w.browserScroll(2600);
    w.resetMoved();
    w.pan(200);
    w.frame();
    w.quiet();
    w.frame();
    eq('사용자 스크롤 뒤 뷰포트 위치만 움직여도 캐럿 보정을 다시 켜지 않는다', w.moved, 0);
    w.sticky.unmount();
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w.focus();
    w.keyboard(435);
    w.frame();
    w.quiet();
    w.frame();
    ok('키보드가 서면 뷰포트 문이 한 번 잡는다', w.moved !== 0, `moved=${w.moved}`);
    w.resetMoved();
    for (let i = 0; i < 8; i += 1) {
      w.edit(19);
      w.frame();
    }
    eq('키보드가 선 채 타이핑을 여러 번 — 우리가 민 총량 0 (야금야금이 멎었다)', w.moved, 0);
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w.focus();
    w.keyboard(435);
    w.resetMoved();
    w.touch();
    w.browserScroll(w.scrollY + 400);
    const parked = w.scrollY;
    w.frame();
    w.quiet();
    w.frame();
    eq('키보드 직후 손가락 스크롤 — 예약된 보정이 화면을 되끌지 않는다', w.moved, 0);
    eq('키보드 직후 손가락 스크롤 — 화면은 사람이 둔 자리에 남는다', w.scrollY, parked);
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w.focus();
    w.keyboard(435);
    w.frame();
    ok('키보드가 서면 즉시 걸음이 한 번 잡는다', w.moved !== 0, `moved=${w.moved}`);
    w.resetMoved();
    w.scroll(w.scrollY + 400);
    const hidden = w.caret().top < w.band().top;
    ok(
      '사람이 굴린 뒤 캐럿은 툴바에 가려 있다 (일부러 만든 자리다)',
      hidden,
      `caret=${round(w.caret().top)} band=${w.band().top}`,
    );
    w.quiet();
    w.frame();
    w.frame();
    eq('사람이 굴린 그 순간 가라앉음 걸음이 취소된다', w.moved, 0);
    pause(300);
    w.quiet();
    w.frame();
    w.frame();
    eq('사람 스크롤 뒤에는 우리가 민 총량이 0 — 캐럿이 툴바에 가려져 있어도', w.moved, 0);
    w.edit();
    w.frame();
    ok('사람 스크롤 뒤에 타이핑하면 캐럿으로 돌아온다', w.moved < 0, `moved=${w.moved}`);
    ok(
      '돌아온 캐럿은 툴바 아래에 선다',
      w.caret().top >= w.band().top,
      `caret=${round(w.caret().top)} band=${w.band().top}`,
    );
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w.focus();
    w.keyboard(435);
    w.frame();
    w.quiet();
    w.frame();
    w.scroll(w.scrollY + 400);
    w.resetMoved();
    w.quiet();
    w.frame();
    eq('끝난 세션에서는 가라앉음 걸음도 취소된다', w.moved, 0);

    w.blur();
    w.focus();
    w.quiet();
    w.frame();
    ok('새 겨눔이 세션을 다시 켠다', w.moved !== 0, `moved=${w.moved}`);

    const w2 = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w2.focus();
    w2.keyboard(435);
    w2.frame();
    w2.quiet();
    w2.frame();
    w2.scroll(w2.scrollY + 400);
    w2.resetMoved();
    w2.keyboard(0);
    w2.keyboard(435);
    w2.quiet();
    w2.frame();
    ok('키보드 급 큰 변화가 세션을 다시 켠다', w2.moved !== 0, `moved=${w2.moved}`);
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, chromeDocTop: 100, caretDoc: 320, caretHeight: 19, scrollY: 40 });
    w.focus();
    w.keyboard(435);
    w.frame();
    eq('툴바가 창 맨 위에 붙는다', w.chrome().top, 0);
    eq('툴바가 붙는 데 필요한 거리만 움직여 캐럿을 보존한다', round(w.caret().top), 220);
  }

  {
    const w = makeWorld({ innerHeight: 904, bar: 80, caretDoc: 560, caretHeight: 19, scrollY: 500 });
    w.focus();
    w.resetMoved();
    w.edit();
    w.frame();
    eq('000 재현 ① — 우리가 민 값 −39', w.moved, -39);
    eq(
      '000 재현 ① — 캐럿이 툴바 아래 19px 여유에 선다',
      [round(w.caret().top), round(w.caret().top - w.chrome().bottom)],
      [99, 19],
    );
  }
  {
    const w = makeWorld({ innerHeight: 904, bar: 80, caretDoc: 402, caretHeight: 27, scrollY: 500 });
    w.focus();
    w.resetMoved();
    eq('000 재현 ② — 처음에는 178px 잠겨 있다', round(w.chrome().bottom - w.caret().top), 178);
    w.edit();
    w.frame();
    eq('000 재현 ② — 우리가 민 값 −205', w.moved, -205);
    eq('000 재현 ② — 캐럿 top 107', round(w.caret().top), 107);
    w.bar(95);
    eq('000 재현 ② — 12px 여유', round(w.caret().top - w.chrome().bottom), 12);
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w.focus();
    w.keyboard(435);
    w.blur();
    w.resetMoved();
    w.frame();
    w.quiet();
    w.frame();
    eq('겨눔이 빠진 뒤에는 아무것도 안 민다', w.moved, 0);
    w.sticky.unmount();
  }

  {
    const w = makeWorld({ innerHeight: 812, vvOffsetTop: 100, caretDoc: 500 });
    w.focus();
    w.keyboard(435);
    w.blur();
    w.resetMoved();
    eq('도구판으로 포커스를 옮겨도 키보드 위쪽 위치를 유지한다', w.style('--nabi-keyboard-top'), '100px');
    eq('키보드가 닫히기 전에는 아래쪽 간격도 유지한다', w.style('--nabi-keyboard-bottom'), '335px');
    eq('포커스가 빠지면 캐럿용 툴바 높이는 지운다', w.style('--nabi-bar-height'), undefined);
    eq('키보드가 닫히는 동안 뷰포트 추적을 유지한다', w.viewportListeners(), 2);
    w.keyboard(300);
    w.frame();
    w.quiet();
    w.frame();
    eq('포커스가 빠져도 줄어드는 키보드 간격을 따라간다', w.style('--nabi-keyboard-bottom'), '200px');
    eq('뷰포트를 따라가도 캐럿용 툴바 높이는 다시 쓰지 않는다', w.style('--nabi-bar-height'), undefined);
    eq('도구판에 포커스가 있는 동안 캐럿으로 화면을 밀지 않는다', w.moved, 0);
    w.keyboard(0);
    eq('키보드가 실제로 닫히면 위쪽 위치를 지운다', w.style('--nabi-keyboard-top'), undefined);
    eq('키보드가 실제로 닫히면 아래쪽 간격을 지운다', w.style('--nabi-keyboard-bottom'), undefined);
    eq('포커스와 키보드가 모두 없으면 뷰포트 추적을 끝낸다', w.viewportListeners(), 0);
    w.keyboard(435);
    eq('추적 종료 뒤 다른 입력의 키보드를 따라가지 않는다', w.style('--nabi-keyboard-top'), undefined);
    w.focus();
    eq('편집기로 돌아오면 현재 키보드 위치를 다시 읽는다', w.style('--nabi-keyboard-top'), '100px');
    w.blur();
    w.sticky.unmount();
    eq('키보드가 열린 채 해제해도 남은 뷰포트 추적을 정리한다', w.viewportListeners(), 0);
    eq('해제하면 유지하던 키보드 위치도 지운다', w.style('--nabi-keyboard-top'), undefined);
    w.keyboard(300);
    eq('해제 뒤 뷰포트 사건이 스타일을 다시 만들지 않는다', w.style('--nabi-keyboard-bottom'), undefined);
  }

  {
    const w = makeWorld();
    w.focus();
    w.blur();
    eq('키보드가 없으면 포커스가 빠질 때 뷰포트 추적도 바로 끝낸다', w.viewportListeners(), 0);
    eq('키보드가 없는 포커스 해제는 스타일을 남기지 않는다', w.style('--nabi-bar-height'), undefined);
    w.sticky.unmount();
  }

  {
    const w = makeWorld({
      innerHeight: 848,
      bar: 80,
      chromeDocTop: 3110,
      sticky: false,
      caretDoc: 3206,

      caretHeight: 19,
      scrollY: 2550,
      maxScroll: 2550,
    });
    w.focus();
    w.resetMoved();
    eq('실측 그대로 — 캐럿과 띠 위 변 사이가 16', round(w.caret().top - w.band().top), 16);
    w.edit();
    w.frame();
    eq('첫 타건은 한 번 −3 을 시도한다', w.moved, -3);
    eq('그런데 사이는 그대로 16 — 밀어도 안 고쳐지는 자리다', round(w.caret().top - w.band().top), 16);
    const settled = w.scrollY;
    for (let i = 0; i < 19; i += 1) {
      w.edit();
      w.frame();
    }
    eq('그 뒤 열아홉 타건 — 스크롤이 한 픽셀도 안 움직인다', w.scrollY, settled);
    eq('스무 타건을 통틀어 우리가 민 총량은 −3 하나뿐이다', w.moved, -3);
    w.blur();
    w.focus();
    w.resetMoved();
    w.edit();
    w.frame();
    eq('새 겨눔은 "못 고치는 사이"의 기억을 지운다', w.moved, -3);
  }

  {
    const w = makeWorld({ innerHeight: 904, bar: 80, caretDoc: 598, caretHeight: 19, scrollY: 500 });
    w.focus();
    w.resetMoved();
    eq('사이가 18 — 여유 19 에 1px 모자란다', round(w.caret().top - w.band().top), 18);
    w.edit();
    w.frame();
    eq('1px 짜리 보정은 안 민다', w.moved, 0);
  }

  {
    const cases = [
      {
        name: '아이폰 — 창을 아래로 미는 사파리',
        innerHeight: 714,
        keyboard: 337,
        vvOffsetTop: 337,
        fixedTop: -337,
        stickTop: 0,
        chromeDocTop: 0,
        caretDoc: 1050,
      },
      {
        name: '아이폰 — 아래를 깎는 사파리',
        innerHeight: 714,
        keyboard: 337,
        vvOffsetTop: 0,
        fixedTop: 0,
        stickTop: 0,
        chromeDocTop: 0,
        caretDoc: 1050,
      },
      {
        name: '안드로이드',
        innerHeight: 784,
        keyboard: 322,
        vvOffsetTop: 322,
        fixedTop: 0,
        stickTop: 322,
        chromeDocTop: 322,
        caretDoc: 1450,
      },
    ];
    for (const c of cases) {
      const w = makeWorld({
        innerHeight: c.innerHeight,
        bar: 188,
        stickTop: c.stickTop,
        vvOffsetTop: c.vvOffsetTop,
        fixedTop: c.fixedTop,
        chromeDocTop: c.chromeDocTop,
        caretDoc: c.caretDoc,
        caretHeight: 19,
        scrollY: 600,
      });
      w.focus();
      w.resetMoved();
      w.keyboard(c.keyboard);
      w.browserScroll(w.scrollY + 599);
      w.frame();
      w.quiet();
      w.frame();
      ok(`${c.name} — 키보드가 서면 우리가 실제로 민다 (rev≠0)`, w.moved !== 0, `moved=${w.moved}`);
      const caret = w.caret();
      const band = w.band();
      ok(
        `${c.name} — 캐럿이 띠 안에 선다`,
        caret.top >= band.top - 1 && caret.bottom <= band.bottom + 1,
        `caret=${round(caret.top)}..${round(caret.bottom)} band=${band.top}..${band.bottom}`,
      );
    }
  }

  {
    const w = makeWorld({
      innerHeight: 714,
      bar: 188,
      vvOffsetTop: 337,
      fixedTop: -337,
      caretDoc: 520,
      caretHeight: 19,
      scrollY: 600,
    });
    w.focus();
    w.keyboard(337);
    w.frame();
    w.quiet();
    w.frame();
    w.resetMoved();
    w.scroll(w.scrollY + 400);
    w.quiet();
    w.frame();
    w.frame();
    eq('아이폰에서도 — 나가려고 굴리면 한 픽셀도 안 돌아온다', w.moved, 0);
  }

  {
    const w = makeWorld({ innerHeight: 904, bar: 80, caretDoc: 660, caretHeight: 19, scrollY: 500 });
    w.focus();
    ok('겨눔을 쥐면 관찰자가 하나 선다', w.watchers() === 1, `watchers=${w.watchers()}`);
    w.resetMoved();
    eq('처음에는 툴바 아래 80px 여유에 여유롭게 서 있다', round(w.caret().top - w.band().top), 80);
    w.growBar(188);
    eq('툴바가 자란 그 순간 캐럿이 잠긴다', round(w.caret().top - w.band().top), -28);
    w.frame();
    ok('관찰자가 한 걸음을 걷는다', w.moved < 0, `moved=${w.moved}`);
    ok(
      '가림이 풀린다 — 캐럿이 툴바 아래로 나온다',
      w.caret().top >= w.band().top,
      `gap=${round(w.caret().top - w.band().top)}`,
    );

    w.resetMoved();
    w.pokeBar();
    w.frame();
    eq('키가 그대로면 관찰자는 아무것도 안 한다 (떨림 고리 없음)', w.moved, 0);

    w.scroll(w.scrollY + 400);
    w.resetMoved();
    w.growBar(260);
    w.frame();
    eq('사람이 굴려 떠난 뒤에는 툴바가 자라도 안 민다', w.moved, 0);

    w.blur();
    eq('겨눔이 빠지면 관찰자가 걷힌다', w.watchers(), 0);
    w.resetMoved();
    w.sticky.unmount();
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w.focus();
    w.keyboard(435);
    w.frame();
    ok('020 — 키보드가 서면 자리는 한 번 잡는다', w.moved !== 0, `moved=${w.moved}`);
    w.resetMoved();
    pause(350);
    for (let i = 0; i < 12; i += 1) {
      w.keyboard(435);
      w.browserScroll(w.scrollY + 60);
    }
    const parked = w.scrollY;
    w.quiet();
    w.frame();
    w.frame();
    eq('020 재현 — 사람이 굴리는 내내 우리가 민 총량 0', w.moved, 0);
    eq('020 재현 — 화면은 사람이 둔 그 자리에 그대로 있다', w.scrollY, parked);
    for (let i = 0; i < 12; i += 1) {
      w.keyboard(435);
      w.browserScroll(w.scrollY + 60);
      w.frame();
      w.quiet();
      w.frame();
    }
    eq('020 재현 — 계속 굴려도 여전히 0 (무한 루프가 없다)', w.moved, 0);
  }

  {
    const w = makeWorld({ innerHeight: 812, bar: 188, caretDoc: 500, caretHeight: 19, scrollY: 0 });
    w.focus();
    w.keyboard(435);
    w.frame();
    w.quiet();
    w.frame();

    ok(
      '자리잡기가 끝났다 — 캐럿이 띠 안에 선다',
      w.caret().top >= w.band().top - 1,
      `gap=${round(w.caret().top - w.band().top)}`,
    );
    w.resetMoved();
    w.growBar(350);
    w.frame();
    eq('자리잡기가 끝난 뒤에는 툴바가 자라도 안 민다', w.moved, 0);

    ok('툴바가 자라 캐럿이 잠겨 있다', w.caret().top < w.band().top, `gap=${round(w.caret().top - w.band().top)}`);
    w.edit();
    w.frame();
    ok('편집이 들어오면 세션이 다시 켜진다', w.moved < 0, `moved=${w.moved}`);
    ok(
      '위쪽 가림이 풀린다 — 캐럿이 툴바 아래로 나온다',
      w.caret().top >= w.band().top,
      `gap=${round(w.caret().top - w.band().top)}`,
    );
    w.sticky.unmount();
  }
}

import { extWidth, openSavePanel } from '../src/ui/save.js';
import { openChoosePanel } from '../src/ui/choose.js';
import type { FileMount, SaveFormat } from '../src/surface/index.js';

{
  type FakeListener = (event: FakeKey) => void;

  interface FakeEl {
    readonly tag: string;
    className: string;
    value: string;
    innerHTML: string;
    textContent: string;
    tabIndex: number;
    parent: FakeEl | null;
    readonly kids: FakeEl[];
    readonly vars: Map<string, string>;
    readonly ownerDocument: FakeDoc;
    readonly style: { setProperty(name: string, value: string): void };
    setAttribute(name: string, value: string): void;
    getAttribute(name: string): string | null;
    append(...kids: FakeEl[]): void;
    addEventListener(type: string, fn: FakeListener): void;
    removeEventListener(type: string, fn: FakeListener): void;
    remove(): void;
    contains(other: FakeEl): boolean;
    focus(): void;
  }

  interface FakeDoc {
    activeElement: FakeEl | null;
    body: FakeEl;
    readonly caps: Map<string, FakeListener[]>;
    createElement(tag: string): FakeEl;
    addEventListener(type: string, fn: FakeListener): void;
    removeEventListener(type: string, fn: FakeListener): void;
  }

  interface FakeKey {
    readonly key: string;
    readonly shiftKey: boolean;
    prevented: boolean;
    stopped: boolean;
    preventDefault(): void;
    stopPropagation(): void;
  }

  const push = (map: Map<string, FakeListener[]>, type: string, fn: FakeListener): void => {
    map.set(type, [...(map.get(type) ?? []), fn]);
  };

  const makeEl = (tag: string, doc: FakeDoc): FakeEl => {
    const attrs = new Map<string, string>();
    const vars = new Map<string, string>();
    const listeners = new Map<string, FakeListener[]>();
    const kids: FakeEl[] = [];
    const el: FakeEl = {
      tag,
      className: '',
      value: '',
      innerHTML: '',
      textContent: '',
      tabIndex: 0,
      parent: null,
      kids,
      vars,
      ownerDocument: doc,
      style: { setProperty: (name, value) => void vars.set(name, value) },
      setAttribute: (name, value) => void attrs.set(name, value),
      getAttribute: (name) => attrs.get(name) ?? null,
      append: (...more) => {
        for (const kid of more) {
          kid.parent = el;
          kids.push(kid);
        }
      },
      addEventListener: (type, fn) => push(listeners, type, fn),
      removeEventListener: (type, fn) => {
        listeners.set(
          type,
          (listeners.get(type) ?? []).filter((one) => one !== fn),
        );
      },
      remove: () => {
        const from = el.parent;
        if (!from) return;
        const at = from.kids.indexOf(el);
        if (at >= 0) from.kids.splice(at, 1);
        el.parent = null;
      },
      contains: (other) => {
        for (let node: FakeEl | null = other; node; node = node.parent) if (node === el) return true;
        return false;
      },
      focus: () => void (doc.activeElement = el),
      listenersOf: (type: string) => listeners.get(type) ?? [],
    } as FakeEl & { listenersOf(type: string): FakeListener[] };
    return el;
  };

  const listenersOf = (el: FakeEl, type: string): FakeListener[] =>
    (el as FakeEl & { listenersOf(t: string): FakeListener[] }).listenersOf(type);

  const makeDoc = (): FakeDoc => {
    const caps = new Map<string, FakeListener[]>();
    const doc = {
      activeElement: null as FakeEl | null,
      caps,
      createElement: (tag: string) => makeEl(tag, doc),
      addEventListener: (type: string, fn: FakeListener) => push(caps, type, fn),
      removeEventListener: (type: string, fn: FakeListener) => {
        caps.set(
          type,
          (caps.get(type) ?? []).filter((one) => one !== fn),
        );
      },
    } as FakeDoc;
    doc.body = makeEl('body', doc);
    return doc;
  };

  const press = (doc: FakeDoc, target: FakeEl, key: string, shiftKey = false): FakeKey => {
    const event: FakeKey = {
      key,
      shiftKey,
      prevented: false,
      stopped: false,
      preventDefault() {
        this.prevented = true;
      },
      stopPropagation() {
        this.stopped = true;
      },
    };
    for (const fn of doc.caps.get('keydown') ?? []) fn(event);
    for (let node: FakeEl | null = target; node && !event.stopped; node = node.parent) {
      for (const fn of listenersOf(node, 'keydown')) fn(event);
    }
    return event;
  };

  const find = (root: FakeEl, cls: string): FakeEl[] => {
    const out: FakeEl[] = [];
    const walk = (el: FakeEl): void => {
      if (el.className.split(' ').includes(cls)) out.push(el);
      for (const kid of el.kids) walk(kid);
    };
    walk(root);
    return out;
  };

  const three: readonly SaveFormat[] = [
    { id: 'nabi', label: 'Nabi', extension: '.nabi', lossy: false },
    { id: 'html', label: 'HTML', extension: '.nhtml', lossy: false },
    { id: 'markdown', label: 'Markdown', extension: '.md', lossy: true },
  ];

  const openSave = (formats: readonly SaveFormat[] = three) => {
    const doc = makeDoc();
    const surface = makeEl('div', doc);
    const saved: { id: string; name: string }[] = [];
    const file = {
      save: () => undefined,
      saveAs: (id: string, name?: string) => void saved.push({ id, name: name ?? '' }),
      formats: () => formats,
      open: () => Promise.resolve(false),
      unmount: () => undefined,
    };
    const panel = openSavePanel({
      file: file as unknown as FileMount,
      surface: surface as unknown as HTMLElement,
      locale: 'ko',
    });
    const card = panel.card as unknown as FakeEl;
    const rows = find(card, 'nabi-save-row');
    return {
      doc,
      card,
      input: find(card, 'nabi-input')[0],
      ext: find(card, 'nabi-save-ext')[0],
      rows,
      saved,
      aimed: (): number => rows.findIndex((row) => row.getAttribute('aria-selected') === 'true'),
    };
  };

  {
    const w = openSave();
    eq('저장 판: 열릴 때 겨눔은 첫 줄 가운데다', w.aimed(), 1);
    eq('저장 판: 그 겨눔의 표식이 이름 칸 옆에 선다', w.ext.textContent, '.nhtml');

    w.input.focus();
    w.input.value = '2026-08-23 메모';
    const typed = w.input.value;

    const tab = press(w.doc, w.input, 'Tab');
    ok('탭 ①: 기본 동작이 막힌다 — 겨눔이 판 밖으로 안 샌다', tab.prevented);
    ok('탭 ②: 겨눔은 이름 칸에서 한 발도 안 움직인다', w.doc.activeElement === w.input);
    eq('탭 ③: 칸의 글자가 그대로다 — 탭 문자도 안 들어간다', w.input.value, typed);
    eq('탭 ④: 눈에 보이는 변화는 선택 표시 하나다', w.aimed(), 2);
    eq('탭 ④: 확장자 표식이 그 겨눔을 따라간다', w.ext.textContent, '.md');

    press(w.doc, w.input, 'Tab');
    eq('탭은 끝에서 감긴다 — 셋째 다음은 첫째다', w.aimed(), 0);
    eq('감긴 자리의 표식도 따라간다', w.ext.textContent, '.nabi');

    const back = press(w.doc, w.input, 'Tab', true);
    ok('시프트탭도 막힌다', back.prevented);
    eq('시프트탭은 거꾸로 감긴다 — 첫째 앞은 셋째다', w.aimed(), 2);
    eq('시프트탭의 표식도 따라간다', w.ext.textContent, '.md');
    eq('탭을 네 번 누르는 동안 칸의 글자는 한 글자도 안 바뀌었다', w.input.value, typed);
    ok('겨눔도 내내 이름 칸이다', w.doc.activeElement === w.input);
  }

  {
    const w = openSave();
    w.input.focus();
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) {
      const event = press(w.doc, w.input, key);
      ok(`저장 판: 이름 칸의 ${key} 는 안 막힌다 (글 편집 키로 흘러간다)`, !event.prevented);
    }
    eq('저장 판: 방향키를 넷 다 눌러도 겨눈 형식이 그대로다', w.aimed(), 1);
    eq('저장 판: 표식도 안 흔들린다', w.ext.textContent, '.nhtml');

    const onCard = press(w.doc, w.card, 'ArrowRight');
    ok('저장 판: 카드에서 눌러도 방향키는 안 막힌다', !onCard.prevented);
    eq('저장 판: 카드의 방향키도 형식을 안 옮긴다', w.aimed(), 1);
  }

  {
    const w = openSave();
    w.input.focus();
    w.input.value = '보고서';
    press(w.doc, w.input, 'Tab');
    const enter = press(w.doc, w.input, 'Enter');
    ok('엔터는 막힌다 (줄바꿈이 안 들어간다)', enter.prevented);
    eq('엔터는 지금 겨눈 형식으로, 칸의 이름으로 저장한다', w.saved, [{ id: 'markdown', name: '보고서' }]);

    const again = openSave();
    press(again.doc, again.card, 'Escape');
    eq('Escape 는 판을 걷어낸다', again.doc.body.kids.length, 0);
    eq('그때는 아무것도 안 저장한다', again.saved, []);
  }

  {
    const w = openSave();
    eq(
      '판이 열리면 격자 칸은 탭 순서에 안 선다',
      w.rows.map((row) => row.getAttribute('tabindex')),
      ['-1', '-1', '-1'],
    );
    press(w.doc, w.card, 'Tab');
    eq('카드에서 누른 탭도 형식을 옮긴다', w.aimed(), 2);
    press(w.doc, w.card, 'Tab', true);
    eq('카드에서 누른 시프트탭도 거꾸로 옮긴다', w.aimed(), 1);
  }

  {
    eq('폭은 가장 긴 확장자의 글자 수다 (.nhtml = 6)', extWidth(three), 6);
    eq(
      '호스트가 끼운 긴 형식도 그 셈에 든다',
      extWidth([...three, { id: 'docx', label: 'Word', extension: '.docx', lossy: true }]),
      6,
    );
    eq(
      '더 긴 것이 들어오면 자리도 그만큼 넓어진다',
      extWidth([...three, { id: 'x', label: 'X', extension: '.longer', lossy: false }]),
      7,
    );
    eq('형식이 하나도 없으면 기본값(.nabi)만큼이다', extWidth([]), 5);

    const w = openSave();
    eq('판은 그 글자 수를 시트에 건넨다', w.ext.vars.get('--nabi-save-ext-len'), '6');
    const before = w.ext.vars.get('--nabi-save-ext-len');
    press(w.doc, w.input, 'Tab');
    press(w.doc, w.input, 'Tab');
    eq('겨눔이 옮겨 다녀도 그 값은 안 변한다 — 이름 칸이 안 흔들린다', w.ext.vars.get('--nabi-save-ext-len'), before);
    eq('바뀌는 것은 글자뿐이다 (.nhtml → .md → .nabi)', w.ext.textContent, '.nabi');
  }

  {
    const doc = makeDoc();
    const surface = makeEl('div', doc);
    void openChoosePanel({
      question: '무엇으로 붙일까',
      options: [{ label: 'HTML' }, { label: 'MD' }, { label: '글' }],
      surface: surface as unknown as HTMLElement,
      locale: 'ko',
    });
    const card = find(doc.body, 'nabi-choose')[0];
    const rows = find(card, 'nabi-choose-row');
    const aimed = (): number => rows.findIndex((row) => row.getAttribute('aria-selected') === 'true');
    eq('붙여넣기 판: 첫 겨눔은 그대로 첫 줄 가운데다', aimed(), 1);
    const right = press(doc, card, 'ArrowRight');
    ok('붙여넣기 판: 방향키는 여전히 우리 것이다', right.prevented);
    eq('붙여넣기 판: 방향키가 겨눔을 옮긴다', aimed(), 2);
    press(doc, card, 'ArrowRight');
    eq('붙여넣기 판: 감기는 것도 그대로다', aimed(), 0);
    const tab = press(doc, card, 'Tab');
    ok('붙여넣기 판: 탭은 브라우저의 것이다 — 우리가 안 막는다', !tab.prevented);
    eq('붙여넣기 판: 탭은 겨눔을 안 건드린다', aimed(), 0);
  }
}

done('ui');
