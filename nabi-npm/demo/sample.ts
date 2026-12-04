export const makeSample = (productName: string): unknown[] => [
  { w: 'p', ch: [{ w: 'fs', a: { v: 'xl' }, ch: [{ w: 'b', ch: [productName] }] }] },

  {
    w: 'p',
    ch: [
      'Marks: ',
      { w: 'b', ch: ['bold'] },
      ', ',
      { w: 'i', ch: ['italic'] },
      ', ',
      { w: 'u', ch: ['underline'] },
      ', ',
      { w: 's', ch: ['strike'] },
      ', x',
      { w: 'sup', ch: ['2'] },
      ', H',
      { w: 'sub', ch: ['2'] },
      'O, ',
      { w: 'hl', a: { c: 'yellow' }, ch: ['highlight'] },
      ', ',
      { w: 'tc', a: { c: 'coral' }, ch: ['color'] },
      ', ',
      { w: 'a', a: { href: 'https://nabi.saro.me' }, ch: ['link'] },
      '.',
    ],
  },

  {
    w: 'p',
    ch: [
      'Size ',
      { w: 'fs', a: { v: 'xs' }, ch: ['tiny'] },
      ' and ',
      { w: 'fs', a: { v: 'lg' }, ch: ['large'] },
      '; typeface ',
      { w: 'tf', a: { v: 'serif' }, ch: ['serif'] },
      ' and ',
      { w: 'tf', a: { v: 'mono' }, ch: ['mono'] },
      '.',
    ],
  },

  { w: 'p', a: { a: 'c' }, ch: ['Centred paragraph — put the caret here and the toolbar says so.'] },

  {
    w: 'p',
    a: { dc: 1 },
    ch: [
      'Drop cap. The first letter floats across three lines, so this paragraph carries enough ',
      'text to fill them — a shorter one would leave the big letter hanging past the end of the ',
      'paragraph with nothing beside it, which is not what the feature looks like in use.',
    ],
  },

  {
    w: 'p',
    ch: [
      'An upload lands as ',
      { w: 'a', a: { href: 'https://nabi.saro.me/file-link-test.txt', file: 'txt' }, ch: ['Attachment'] },
      '.',
    ],
  },

  { w: 'p', ch: [{ w: 'ul', ch: [{ w: 'li', ch: [{ w: 'p', ch: ['Bullet item'] }] }] }] },
  { w: 'p', ch: [{ w: 'ol', ch: [{ w: 'oli', ch: [{ w: 'p', ch: ['Numbered item'] }] }] }] },
  {
    w: 'p',
    ch: [
      {
        w: 'tl',
        ch: [
          { w: 'tli', a: { ck: 1 }, ch: [{ w: 'p', ch: ['Checked task'] }] },
          { w: 'tli', ch: [{ w: 'p', ch: ['Open task'] }] },
        ],
      },
    ],
  },

  { w: 'p', ch: [{ w: 'quote', ch: [{ w: 'p', ch: ['Quote — typing "> " makes one.'] }] }] },
  {
    w: 'p',
    ch: [
      {
        w: 'details',
        ch: [
          { w: 'summary', ch: ['Details summary'] },
          { w: 'p', ch: ['Folded away.'] },
        ],
      },
    ],
  },
  { w: 'p', ch: [{ w: 'code', a: { lang: 'ts' }, ch: ['const nabi = createNabiWith(defaultWings);'] }] },

  {
    w: 'p',
    ch: [
      {
        w: 'table',
        ch: [
          {
            w: 'tr',
            ch: [
              { w: 'td', a: { th: 1 }, ch: [{ w: 'p', ch: ['Name'] }] },
              { w: 'td', a: { th: 1 }, ch: [{ w: 'p', ch: ['Count'] }] },
            ],
          },
          {
            w: 'tr',
            ch: [
              { w: 'td', ch: [{ w: 'p', ch: ['Butterfly'] }] },
              { w: 'td', ch: [{ w: 'p', ch: ['12'] }] },
            ],
          },
          {
            w: 'tr',
            ch: [
              { w: 'td', ch: [{ w: 'p', ch: ['Moth'] }] },
              { w: 'td', ch: [{ w: 'p', ch: ['3'] }] },
            ],
          },
        ],
      },
    ],
  },

  { w: 'p', ch: [{ w: 'hr', ch: [] }] },
  {
    w: 'p',
    a: { a: 'c' },
    ch: [{ w: 'img', a: { src: 'https://nabi.saro.me/logo/nabi-mark-demo.svg', alt: productName, w: '60' }, ch: [] }],
  },
  { w: 'p', a: { a: 'c' }, ch: [{ w: 'youtube', a: { v: '6j-gQmaZ9Zk', w: '60' }, ch: [] }] },
  { w: 'p', a: { h: 2 }, ch: ['Sources and further reading'] },
  {
    w: 'p',
    a: { small: 1 },
    ch: [{ w: 'a', a: { href: 'https://www.woolmark.com/care/' }, ch: ['Woolmark — Wool Washing & Wool Care'] }],
  },
  {
    w: 'p',
    a: { small: 1 },
    ch: [
      {
        w: 'a',
        a: { href: 'https://propercloth.com/reference/what-makes-a-fabric-wrinkle-resistant/' },
        ch: ['Proper Cloth — What Makes a Fabric Wrinkle Resistant?'],
      },
    ],
  },
];

export const SAMPLE = makeSample('NABI NOTE');
