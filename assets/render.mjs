import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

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

function shoot(name, width, height, body) {
  const dir = mkdtempSync(join(tmpdir(), 'nabi-icon-'))
  const page = join(dir, 'page.html')
  writeFileSync(
    page,
    `<!doctype html><meta charset="utf-8">
     <style>html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}</style>
     ${body}`,
  )
  execFileSync(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    `--screenshot=${join(dir, 'shot.png')}`,
    page,
  ])
  copyFileSync(join(dir, 'shot.png'), join(web, name))
  rmSync(dir, { recursive: true, force: true })
  console.log(`${name} ${width}×${height}`)
}

shoot(
  'apple-touch-icon.png',
  180,
  180,
  `<div style="width:180px;height:180px;background:#4a63b8;display:grid;place-items:center">
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="124" height="124" fill="none">${mark('#ffffff')}</svg>
   </div>`,
)

shoot(
  'og.png',
  1200,
  630,
  `<div style="width:1200px;height:630px;background:#16181d;color:#e6e8ec;
               font:400 30px/1.5 -apple-system,'Noto Sans',system-ui,sans-serif;
               display:flex;flex-direction:column;justify-content:center;gap:34px;padding:0 96px;box-sizing:border-box">
     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="132" height="132" fill="none">${mark('#8ba0d4')}</svg>
     <div>
       <div style="font-size:82px;font-weight:800;letter-spacing:-.02em">NABI NOTE</div>
       <div style="margin-top:14px;color:#9aa1ac">Open-Source WYSIWYG Editor</div>
     </div>
   </div>`,
)
