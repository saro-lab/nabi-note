import { translate } from './langs.ts'
import { CDN_BUNDLE, CDN_SHEET } from './version.ts'

export const CDN_DEMO_FILE = 'demo.html'

const RTL: readonly string[] = ['ar', 'ur', 'fa']

function note(lang: string, key: string): string {
  return translate(lang, key)
    .split('\n')
    .map((line) => `  // ${line}`)
    .join('\n')
}

function cssNote(lang: string, key: string): string {
  return `    /* ${translate(lang, key).split('\n').join(' ')} */`
}

export function cdnDemoHtml(lang: string): string {
  const dir = RTL.includes(lang) ? ' dir="rtl"' : ''
  return `<!doctype html>
<html lang="${lang}"${dir}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${translate(lang, 'productName')}</title>
  <link rel="stylesheet" href="${CDN_SHEET}">
  <style>
    html, body { height: 100%; margin: 0; }
${cssNote(lang, 'cdn_code_minheight')}
    #app { height: 100vh; }
    #editor { flex: 1; min-height: 0; overflow-y: auto; }
  </style>
</head>
<body>

<div id="app" class="nabi">
  <div id="chrome" class="nabi-toolbar">
    <div class="nabi-toolbar-row">
      <span id="tools"></span>
      <div id="toolbar"></div>
    </div>
    <div id="context"></div>
  </div>
  <div id="editor" class="nabi-content"></div>
</div>

<script src="${CDN_BUNDLE}"></script>
<script>
  var N = NabiNote
  var app = document.querySelector('#app')
  var surface = document.querySelector('#editor')

${note(lang, 'cdn_code_wings')}
${note(lang, 'cdn_code_faces')}
  var wings = N.wings().allBasic().use('save').use('open').use('tf', { values: ['sans', 'serif'] })

  var made = N.createNabiWith(wings, {
    locale: '${lang}',
    ask: {
      message: function (text) { window.alert(text) },
      confirm: function (text) { return window.confirm(text) }
    }
  })
  var nabi = made.nabi
  var registry = made.registry

  N.mountSurface({ nabi: nabi, registry: registry, root: surface, locale: '${lang}' })
  N.mountPickedMark({ nabi: nabi, surface: surface })

  var settle = N.watchSettle(document, { surface: surface })
  var shared = { nabi: nabi, registry: registry, surface: surface, settle: settle, locale: '${lang}' }

  var history = N.mountLocalHistory({ nabi: nabi, storage: N.browserHistoryStorage(window) })
  var file = N.mountFile({
    nabi: nabi, registry: registry, store: N.browserFileStore(document),
    name: function () { return 'note' }, locale: '${lang}'
  })

  var toolbar = N.mountToolbar(Object.assign({}, shared, {
    root: document.querySelector('#toolbar'),
    file: file,
    onHost: function (w) {
      if (w !== 'localHistory') return
      N.openHistoryPanel({
        history: history, surface: surface, locale: '${lang}', sessionId: history.sessionId,
        render: function (record) {
          return N.renderStoredHtml(JSON.parse(record.body), registry) || ''
        }
      })
    }
  }))
  var context = N.mountContextToolbar(Object.assign({}, shared, { root: document.querySelector('#context') }))

  N.mountHints({ toolbar: toolbar, context: context, root: document.querySelector('#chrome'), surface: surface })
  N.mountViewTools({ nabi: nabi, surface: surface, root: app, container: document.querySelector('#tools'), locale: '${lang}' })

  nabi.setHtml('')

${note(lang, 'cdn_code_change')}
  // nabi.onChange(function () { user_callback(nabi.getJson()) })
</script>

</body>
</html>`
}
