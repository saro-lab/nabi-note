import {
  $createNabiWith,
  createNabiWith,
  makeRegistry,
  renderStoredEditorHtml,
  renderStoredHtml,
} from '../src/wing/index.js';
import { defaultWings, makeImageWing } from '../src/wings/index.js';
import { tinyHtml } from './tiny-html.js';
import { done, eq, ok } from './net.js';

const stand = (allowLocalUrls = false) =>
  $createNabiWith(defaultWings, { parseHtml: tinyHtml, ...(allowLocalUrls ? { allowLocalUrls } : {}) }).nabi;

const PAIRS: readonly (readonly [string, string, unknown[]])[] = [
  [
    'javascript: 링크',
    '<p><a href="javascript:alert(1)">클릭</a></p>',
    [{ w: 'p', ch: [{ w: 'a', a: { href: 'javascript:alert(1)' }, ch: ['클릭'] }] }],
  ],
  [
    '대소문자를 섞은 스킴 흉내',
    '<p><a href="JaVaScRiPt:alert(1)">클릭</a></p>',
    [{ w: 'p', ch: [{ w: 'a', a: { href: 'JaVaScRiPt:alert(1)' }, ch: ['클릭'] }] }],
  ],
  [
    'vbscript: 링크',
    '<p><a href="vbscript:msgbox(1)">클릭</a></p>',
    [{ w: 'p', ch: [{ w: 'a', a: { href: 'vbscript:msgbox(1)' }, ch: ['클릭'] }] }],
  ],
  [
    'data:text/html 링크',
    '<p><a href="data:text/html,&lt;script&gt;">클릭</a></p>',
    [{ w: 'p', ch: [{ w: 'a', a: { href: 'data:text/html,<script>' }, ch: ['클릭'] }] }],
  ],
  [
    '프로토콜 상대 주소 링크',
    '<p><a href="//evil.com/x">클릭</a></p>',
    [{ w: 'p', ch: [{ w: 'a', a: { href: '//evil.com/x' }, ch: ['클릭'] }] }],
  ],
  [
    '표칸 교정 속의 javascript: 링크 (빈 칸 동반)',
    '<table><tr><td><a href="javascript:alert(1)">클릭</a></td><td></td></tr></table>',
    [
      {
        w: 'p',
        ch: [
          {
            w: 'table',
            ch: [
              {
                w: 'tr',
                ch: [
                  { w: 'td', ch: [{ w: 'a', a: { href: 'javascript:alert(1)' }, ch: ['클릭'] }] },
                  { w: 'td', ch: [] },
                ],
              },
            ],
          },
        ],
      },
    ],
  ],
  [
    '따옴표를 끼운 형광펜 값',
    '<p><mark data-color="yellow&quot; onmouseover=&quot;alert(1)">글</mark></p>',
    [{ w: 'p', ch: [{ w: 'hl', a: { c: 'yellow" onmouseover="alert(1)' }, ch: ['글'] }] }],
  ],
  [
    '목록 밖 형광펜 값',
    '<p><mark data-color="chartreuse">글</mark></p>',
    [{ w: 'p', ch: [{ w: 'hl', a: { c: 'chartreuse' }, ch: ['글'] }] }],
  ],
  [
    '목록 밖 글자 크기',
    '<p><span data-nabi-size="999px">글</span></p>',
    [{ w: 'p', ch: [{ w: 'fs', a: { v: '999px' }, ch: ['글'] }] }],
  ],
  [
    'javascript: 그림',
    '<p><img src="javascript:alert(1)"/></p>',
    [{ w: 'p', ch: [{ w: 'img', a: { src: 'javascript:alert(1)' }, ch: [] }] }],
  ],
  [
    '프로토콜 상대 주소 그림',
    '<p><img src="//evil.com/x.png"/></p>',
    [{ w: 'p', ch: [{ w: 'img', a: { src: '//evil.com/x.png' }, ch: [] }] }],
  ],
  [
    '서식 속의 위험한 이미지 주소',
    '<b>앞<img src="javascript:alert(1)">뒤</b>',
    [{ w: 'b', ch: ['앞', { w: 'img', a: { src: 'javascript:alert(1)' }, ch: [] }, '뒤'] }],
  ],
];

for (const [name, html, json] of PAIRS) {
  const fromHtml = stand();
  fromHtml.setHtml(html);
  const fromJson = stand();
  fromJson.setJson(json);
  eq(`경로 대칭 — ${name}`, fromJson.getJson(), fromHtml.getJson());
}

const POISON = /javascript:|vbscript:|data:text\/html|onerror=|onmouseover=|^\/\//i;

function poisonedAttrs(value: unknown): string[] {
  const found: string[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node !== 'object' || node === null) return;
    const el = node as { a?: Record<string, unknown>; ch?: unknown };
    for (const [key, raw] of Object.entries(el.a ?? {})) {
      if (typeof raw === 'string' && POISON.test(raw)) found.push(`${key}=${raw}`);
    }
    walk(el.ch);
  };
  walk(value);
  return found;
}

for (const [name, html, json] of PAIRS) {
  const fromHtml = stand();
  fromHtml.setHtml(html);
  const htmlPoison = poisonedAttrs(fromHtml.getJson());
  ok(`저장값 — HTML 입구: ${name}`, htmlPoison.length === 0, htmlPoison);

  const fromJson = stand();
  fromJson.setJson(json);
  const jsonPoison = poisonedAttrs(fromJson.getJson());
  ok(`저장값 — JSON 입구: ${name}`, jsonPoison.length === 0, jsonPoison);
}

const ATTACKS: readonly string[] = [
  '<p><script>alert(1)</script>뒤</p>',
  '<p><img src="x" onerror="alert(1)"/></p>',
  '<p><a href="javascript:alert(1)">클릭</a></p>',
  '<p><svg><script>alert(1)</script></svg></p>',
  '<p><iframe src="https://evil.com/"></iframe></p>',
  '<p onclick="alert(1)" style="x">글</p>',
  '<p><form><input name="x"/></form></p>',
  '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
];

const RUNS = /<script|javascript:|\son\w+\s*=/i;

for (const attack of ATTACKS) {
  const nabi = stand();
  nabi.setHtml(attack);
  const out = nabi.getHtml();
  ok(`출력 — 실행되는 것이 없다: ${attack.slice(0, 34)}`, !RUNS.test(out), [out]);
  const seen = nabi.getEditorHtml();
  ok(`편집기 출력 — 실행되는 것이 없다: ${attack.slice(0, 34)}`, !RUNS.test(seen), [seen]);
}

{
  const local = stand(true);
  local.setHtml('<p><a href="data:image/svg+xml,&lt;svg onload=x&gt;">클릭</a></p>');
  eq('allowLocal 이어도 링크는 data: 를 안 받는다', local.getJson(), [{ w: 'p', ch: ['클릭'] }]);

  const blobLink = stand(true);
  blobLink.setHtml('<p><a href="blob:https://x/1">클릭</a></p>');
  eq('allowLocal 이어도 링크는 blob: 을 안 받는다', blobLink.getJson(), [{ w: 'p', ch: ['클릭'] }]);

  const localImage = (): ReturnType<typeof stand> =>
    $createNabiWith([...defaultWings.filter((wing) => wing.w !== 'img'), makeImageWing({ allowLocalUrls: true })], {
      allowLocalUrls: true,
      parseHtml: tinyHtml,
    }).nabi;

  const preview = localImage();
  preview.setHtml('<p><img src="data:image/png;base64,AA"/></p>');
  ok('짝을 맞춰 열면 그림은 data:image 를 받는다', preview.getHtml().includes('data:image/png'));

  const svg = localImage();
  svg.setHtml('<p><img src="data:image/svg+xml,&lt;svg onload=x&gt;"/></p>');
  ok('짝을 맞춰 열어도 그림은 data:image/svg+xml 을 안 받는다', !svg.getHtml().includes('svg+xml'));
}

{
  const registry = makeRegistry(defaultWings);
  for (const [name, , json] of PAIRS) {
    const seen = stand();
    seen.setJson(json);
    eq(`저장본 문 — 에디터와 같은 보기 HTML: ${name}`, renderStoredHtml(json, registry), seen.getHtml());
    eq(`저장본 문 — 에디터와 같은 편집기 HTML: ${name}`, renderStoredEditorHtml(json, registry), seen.getEditorHtml());
    const out = renderStoredHtml(json, registry) ?? '';
    ok(`저장본 문 — 실행되는 것이 없다: ${name}`, !RUNS.test(out), [out]);
  }

  ok(
    '저장본 문 — 나비트리가 아니면 null',
    renderStoredHtml({ w: 'p' }, registry) === null &&
      renderStoredEditorHtml('글자열', registry) === null &&
      renderStoredHtml([{ ch: [] }], registry) === null,
  );
}

done('xss');
