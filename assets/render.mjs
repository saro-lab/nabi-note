import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_LOCALE, localeCodes, messages } from '../nabi-web/docs/.vitepress/locales/index.ts'

const here = dirname(fileURLToPath(import.meta.url))
const web = resolve(here, '../nabi-web/docs/public')
const CHROME =
  process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const master = readFileSync(join(here, 'nabi-butterfly.svg'), 'utf8')
const guts = master.slice(master.indexOf('<g'), master.lastIndexOf('</g>') + 4)

function mark(color, scale = 1) {
  const pad = (32 * (1 - scale)) / 2
  return `<g transform="translate(${pad} ${pad}) scale(${scale})" color="${color}">${guts}</g>`
}

function shoot(name, width, height, body, lang = 'en', direction = 'ltr') {
  const dir = mkdtempSync(join(tmpdir(), 'nabi-icon-'))
  const page = join(dir, 'page.html')
  try {
    writeFileSync(
      page,
      `<!doctype html><html lang="${lang}" dir="${direction}"><meta charset="utf-8">
       <style>html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}</style>
       <body>${body}</body></html>`,
    )
    execFileSync(CHROME, [
      '--headless=new',
      '--disable-gpu',
      '--disable-background-networking',
      '--no-first-run',
      '--no-default-browser-check',
      '--force-device-scale-factor=1',
      '--hide-scrollbars',
      `--user-data-dir=${join(dir, 'profile')}`,
      `--window-size=${width},${height}`,
      `--screenshot=${join(dir, 'shot.png')}`,
      page,
    ])
    copyFileSync(join(dir, 'shot.png'), join(web, name))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  console.log(`${name} ${width}×${height}`)
}

function text(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

function shareCard(path, locale, subtitle) {
  shoot(
    path,
    1200,
    630,
    `<div style="width:1200px;height:630px;background:#16181d;color:#e6e8ec;
                 font:400 30px/1.5 -apple-system,'Noto Sans',system-ui,sans-serif;
                 display:flex;flex-direction:column;justify-content:center;gap:34px;padding:0 96px;box-sizing:border-box">
       <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="132" height="132" fill="none">${mark('#8ba0d4')}</svg>
       <div>
         <div style="font-size:82px;font-weight:800;letter-spacing:-.02em">${text(locale.productName)}</div>
         <div style="margin-top:14px;color:#9aa1ac">${text(subtitle)}</div>
       </div>
     </div>`,
    locale.lang,
    locale.dir,
  )
}

if (!process.argv.includes('--localized-og')) {
  writeFileSync(
    join(web, 'nabi-note.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <style>
    .mark { color: #4a63b8; }
    @media (prefers-color-scheme: dark) { .mark { color: #8ba0d4; } }
  </style>
  <g class="mark">${mark('currentColor', 0.86)}</g>
</svg>
`,
  )

  shoot(
    'apple-touch-icon.png',
    180,
    180,
    `<div style="width:180px;height:180px;background:#4a63b8;display:grid;place-items:center">
       <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="124" height="124" fill="none">${mark('#ffffff')}</svg>
     </div>`,
  )
  shareCard('og.png', messages[DEFAULT_LOCALE], 'Open-Source WYSIWYG Editor')
}

mkdirSync(join(web, 'og'), { recursive: true })
for (const code of localeCodes) {
  if (code === DEFAULT_LOCALE) continue
  const locale = messages[code]
  const subtitle = locale.title.startsWith(locale.productName)
    ? locale.title.slice(locale.productName.length).replace(/^\s*[-–—]\s*/, '')
    : locale.title
  shareCard(`og/${code}.png`, locale, subtitle)
}
