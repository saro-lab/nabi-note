<template>
  <section class="not-md">
    <div class="mb-2">
      <div>
        <div
          class="flex flex-wrap items-center gap-1"
          :class="langsReady ? 'opacity-100 transition-opacity duration-200' : 'opacity-0 pointer-events-none'"
        >
          <button
            v-for="[code, name] in languages"
            :key="code"
            type="button"
            class="chip"
            :class="{ 'chip-on': locale === code }"
            @mousedown.prevent
            @click="setLocale(code)"
          >
            {{ name }}
          </button>
        </div>

        <div class="mt-2 mb-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[0.8rem]">
          <button
            v-if="foldable"
            class="font-semibold g-link-hover inline-flex items-center gap-0.5"
            type="button"
            :aria-expanded="wingsOpen"
            @click="wingsOpen = !wingsOpen"
          >
            {{ t('demo_wings') }}
            <Icon :name="wingsOpen ? 'expand_less' : 'expand_more'" class="demo-fold-caret" />
          </button>
          <span v-else class="font-semibold">{{ t('demo_wings') }}</span>

          <span class="flex-1"></span>
          <template v-if="wingsShown">
            <button class="g-link-hover underline-offset-2 hover:underline" type="button" @click="setAll(true)">
              {{ t('demo_wings_all') }}
            </button>
            <button class="g-link-hover underline-offset-2 hover:underline" type="button" @click="setAll(false)">
              {{ t('demo_wings_none') }}
            </button>
          </template>
        </div>

        <div v-if="wingsShown" class="flex flex-wrap gap-1">
          <label v-for="item in catalog" :key="item.id" class="chip" :class="{ 'chip-on': picked[item.id] }">
            <input v-model="picked[item.id]" type="checkbox" class="sr-only" />
            {{ item.label }}
          </label>
        </div>
      </div>
    </div>

    <div class="mb-2 flex items-center gap-2 text-[0.8rem]">
      <svg
        class="demo-zoom-icon text-[var(--g-muted)]"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <title>{{ t('demo_zoom') }}</title>
        <circle cx="7" cy="7" r="4.25" />
        <path d="m10.2 10.2 3.05 3.05M5.25 7h3.5M7 5.25v3.5" />
      </svg>

      <input
        v-if="roomForRange"
        class="demo-zoom"
        type="range"
        :value="draft"
        :min="ZOOM_MIN"
        :max="ZOOM_MAX"
        step="5"
        :aria-label="t('demo_zoom')"
        @input="draft = Number(($event.target as HTMLInputElement).value)"
        @change="applyZoom(draft)"
      />

      <div class="flex items-center gap-1">
        <button
          class="chip demo-zoom-step"
          type="button"
          :disabled="zoom <= ZOOM_MIN"
          :aria-label="t('demo_zoom_out')"
          @click="stepZoom(-ZOOM_STEP)"
        >
          −
        </button>
        <button
          class="chip demo-zoom-value tabular-nums"
          type="button"
          :disabled="draft === 100"
          :title="t('demo_zoom_reset')"
          @click="applyZoom(100)"
        >
          {{ draft }}%
        </button>
        <button
          class="chip demo-zoom-step"
          type="button"
          :disabled="zoom >= ZOOM_MAX"
          :aria-label="t('demo_zoom_in')"
          @click="stepZoom(ZOOM_STEP)"
        >
          +
        </button>
      </div>
    </div>

    <div class="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem]">
      <label class="chip" :class="{ 'chip-on': stickyOn }">
        <input v-model="stickyOn" type="checkbox" class="sr-only" />
        {{ t('demo_sticky') }}
      </label>
      <label class="chip" :class="{ 'chip-on': stickyKeyboard }">
        <input v-model="stickyKeyboard" type="checkbox" class="sr-only" />
        {{ t('demo_sticky_keyboard') }}
      </label>

      <span class="flex items-center gap-1">
        <span class="text-[var(--g-muted)]">{{ t('demo_typeface_base') }}</span>
        <select v-model="typefaceBase" class="demo-sticky-unit" :aria-label="t('demo_typeface_base')">
          <option value="sans">{{ t('demo_typeface_sans') }}</option>
          <option value="serif">{{ t('demo_typeface_serif') }}</option>
          <option value="mono">{{ t('demo_typeface_mono') }}</option>
          <option value="cursive">{{ t('demo_typeface_cursive') }}</option>
        </select>
      </span>

      <span class="flex items-center gap-1" :class="{ 'opacity-45': !stickyOn }">
        <span class="text-[var(--g-muted)]">{{ t('demo_sticky_height') }}</span>
        <input
          v-model.number="stickyTop"
          class="demo-sticky-top"
          type="number"
          min="0"
          max="200"
          step="1"
          :disabled="!stickyOn"
          :aria-label="t('demo_sticky_height')"
        />
        <select v-model="stickyUnit" class="demo-sticky-unit" :disabled="!stickyOn" :aria-label="t('demo_sticky_unit')">
          <option value="px">px</option>
          <option value="rem">rem</option>
        </select>
      </span>
    </div>

    <div ref="rootEl" class="demo-host rd-box nabi">
      <div ref="chromeEl" class="demo-chrome" :class="{ 'nabi-toolbar': stickyOn }">
        <div class="demo-toolbar-row">
          <span ref="toolsEl" v-html="props.viewToolsHtml ?? ''"></span>
          <div ref="toolbarEl" class="nabi-toolbar-row" v-html="props.toolbarHtml ?? ''"></div>
        </div>
        <div ref="contextToolbarEl" hidden></div>
      </div>
      <div
        ref="editorEl"
        class="nabi-content vp-raw"
        contenteditable="true"
        spellcheck="false"
        v-html="props.ssrHtml ?? ''"
      ></div>
      <button
        v-if="props.foldWings"
        ref="outlineTrigger"
        v-show="outlineAvailable"
        class="demo-outline-trigger"
        type="button"
        :aria-label="outlineLabel"
        :title="outlineLabel"
        @click="outline?.toggle()"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1" />
        </svg>
      </button>
    </div>

    <div class="demo-panes mt-4">
      <div>
        <div class="flex items-baseline gap-3 text-[0.85rem]">
          <span class="font-semibold">HTML</span>
          <span class="flex-1"></span>
          <span v-if="!ready" class="opacity-60">{{ t('demo_loading') }}</span>
        </div>
        <textarea
          class="demo-pad g-glass rd-box mt-2 h-[14rem] w-full resize-y p-3 text-[0.8rem] leading-6"
          readonly
          spellcheck="false"
          aria-label="HTML"
          :value="output"
        ></textarea>
      </div>

      <div>
        <div class="flex items-baseline gap-3 text-[0.85rem]">
          <span class="font-semibold">JSON</span>
          <span class="opacity-60">{{ t('demo_tree') }}</span>
          <span class="flex-1"></span>
          <span v-if="!ready" class="opacity-60">{{ t('demo_loading') }}</span>
        </div>
        <textarea
          class="demo-pad g-glass rd-box mt-2 h-[14rem] w-full resize-y p-3 text-[0.8rem] leading-6"
          readonly
          spellcheck="false"
          aria-label="JSON"
          :value="treeJson"
        ></textarea>
      </div>
    </div>

    <div class="mt-4 text-[0.85rem] font-semibold">{{ t('demo_install') }}</div>

    <CodeBox lang="bash" :code="install" />

    <div class="mt-4 text-[0.85rem] font-semibold">{{ t('demo_code') }}</div>

    <CodeBox lang="ts" :code="code" />
  </section>
</template>

<script setup lang="ts">
import Icon from './Icon.vue'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useData } from 'vitepress'

import 'nabi-note/nabi.css'
import { useTranslate } from '../src/langs.ts'
import { loadSampleTrees, type SampleKey, type SampleTree } from '../src/sample.ts'
import { shuffle } from '../src/util.ts'
import { chips as CHIPS } from '../trees/chips.ts'
import { loadEditorFonts } from '../src/fonts.ts'
import CodeBox from './CodeBox.vue'
import type { CodeHighlighting } from '../src/highlight.ts'
import type { CodeHighlighter, Wing, LocaleInput, LocaleController } from 'nabi-note'
import type { OutlineAttachment } from 'nabi-note/viewer'

const props = defineProps<{
  wings?: readonly string[]
  sample?: SampleKey
  foldWings?: boolean
  ssrHtml?: string
  toolbarHtml?: string
  viewToolsHtml?: string
}>()

const { t } = useTranslate()
const { lang } = useData()

const locale = ref((lang.value || 'en').split('-')[0] as string)

const LOCALE_NAMES: Readonly<Record<string, string>> = {
  ko: '한국어',
  en: 'English',
  ja: '日本語',
  zh: '中文',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
  ru: 'Русский',
  ar: 'العربية',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  ur: 'اردو',
  id: 'Indonesia',
  fa: 'فارسی',
  mr: 'मराठी',
  vi: 'Tiếng Việt',
  te: 'తెలుగు',
  ha: 'Hausa',
  tr: 'Türkçe',
  sw: 'Kiswahili',
  ta: 'தமிழ்',
  th: 'ไทย',
  it: 'Italiano',
}
const languages = ref<[string, string][]>(Object.entries(LOCALE_NAMES) as [string, string][])
const langsReady = ref(false)

const ZOOM_MIN = 80
const ZOOM_MAX = 300
const ZOOM_STEP = 10
const ZOOM_BASE_FALLBACK_PX = 16
let zoomBasePx = ZOOM_BASE_FALLBACK_PX

const readZoomBasePx = () => {
  const px = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  if (px > 0) zoomBasePx = px
}

const zoom = ref(100)
const draft = ref(100)

const applyZoom = (value: number) => {
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value || 100))
  draft.value = clamped
  zoom.value = clamped
}

const stepZoom = (by: number) => applyZoom(zoom.value + by)

watch(zoom, (value) => {
  document.documentElement.style.fontSize = `${(zoomBasePx * value) / 100}px`
})

const RANGE_NEEDS_REM = 32
const PHONE_REM = 40

const viewportRem = ref(Number.POSITIVE_INFINITY)
const roomForRange = computed(() => viewportRem.value >= RANGE_NEEDS_REM)

const foldable = computed(() => props.foldWings === true && viewportRem.value < PHONE_REM)
const wingsOpen = ref(false)
const wingsShown = computed(() => !foldable.value || wingsOpen.value)

const measureViewport = () => {
  viewportRem.value = window.innerWidth / ((zoomBasePx * zoom.value) / 100)
}
watch(zoom, measureViewport)

const typefaceBase = ref<'sans' | 'serif' | 'mono' | 'cursive'>('sans')
const TYPEFACE_TOKENS: Record<string, string> = {
  sans: 'var(--nabi-font)',
  serif: 'var(--nabi-font-serif)',
  mono: 'var(--nabi-font-mono)',
  cursive: 'var(--nabi-font-cursive)',
}

const stickyOn = ref(true)
const stickyKeyboard = ref(true)
const stickyTop = ref(0)
const stickyUnit = ref<'px' | 'rem'>('px')

const rootEl = ref<HTMLElement | null>(null)
const chromeEl = ref<HTMLElement | null>(null)
const toolbarEl = ref<HTMLElement | null>(null)
const contextToolbarEl = ref<HTMLElement | null>(null)
const editorEl = ref<HTMLElement | null>(null)
const toolsEl = ref<HTMLElement | null>(null)
const output = ref('')
const treeJson = ref('')
const ready = ref(false)

const catalog = ref<{ id: string; label: string }[]>([
  ...(CHIPS[(lang.value || 'en').split('-')[0] as string] ?? CHIPS['en'] ?? []),
])
const picked = reactive<Record<string, boolean>>({})
for (const item of catalog.value) picked[item.id] = props.wings ? props.wings.includes(item.id) : true


type NabiModule = typeof import('nabi-note')
let nabiModule: NabiModule | null = null
type ViewerModule = typeof import('nabi-note/viewer')
let viewerModule: ViewerModule | null = null
let outline: OutlineAttachment | null = null
const outlineTrigger = ref<HTMLButtonElement | null>(null)
const outlineAvailable = ref(false)
const outlineLabel = ref('')
watch(locale, () => {
  if (nabiModule) outlineLabel.value = nabiModule.makeTranslator(locale.value).t('outline')
})

function outlineOffset(content: HTMLElement): number {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const host = content.closest<HTMLElement>('.demo-host')
  const chrome = host?.querySelector<HTMLElement>('.demo-chrome')
  return rem + (host?.classList.contains('is-fullscreen') ? 0 : 4 * rem) + (chrome?.offsetHeight ?? 0)
}
type DiffModule = typeof import('nabi-note/diff')
let diffModule: DiffModule | null = null

function demoWings(mod: NabiModule): Wing[] {
  return mod.defaultWings.map((wing) => {
    if (wing.w === 'img') return mod.makeImageWing({ allowLocalUrls: true })
    if (wing.w === 'upload') return mod.makeUploadWing({ allowLocalUrls: true })
    if (wing.w === 'code') return { ...wing, attach: mod.makeCodeAttach({ highlight: highlightCode, version: () => grammarAge }) }
    return wing
  })
}

let allWings: Wing[] = []

function pickedWings(): Wing[] {
  return allWings.filter((wing) => picked[wing.w] !== false)
}

let highlighting: CodeHighlighting | null = null
let highlightRequested = false
let stopGrammarWatch: (() => void) | null = null
let grammarAge = 0

const highlightCode: CodeHighlighter = (source, language) => {
  if (!highlighting) {
    ensureHighlighting()
    return null
  }
  return highlighting.highlight(source, language)
}

function attachPreviewRuntime(body: HTMLElement, locale: LocaleInput): () => void {
  if (!viewerModule) return () => {}
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'demo-outline-trigger'
  trigger.hidden = true
  body.parentElement!.append(trigger)
  const updateLabel = () => {
    trigger.textContent = nabiModule!.makeTranslator(locale).t('outline')
  }
  updateLabel()
  const stopLocale = typeof locale === 'object' ? locale.onChange(updateLabel) : undefined
  const viewer = viewerModule.attachViewer(body, {
    locale, highlight: highlightCode,
    outline: {
      trigger,
      scrollContainer: () => body.closest<HTMLElement>('.nabi-preview')!,
      onAvailabilityChange: (available) => { trigger.hidden = !available },
    },
  })
  trigger.onclick = () => viewer.outline?.toggle()
  return () => {
    stopLocale?.()
    viewer.unmount()
    trigger.remove()
  }
}

function ensureHighlighting(): void {
  if (highlightRequested) return
  highlightRequested = true

  void import('../src/highlight.ts')
    .then((module) => module.loadCodeHighlighting())
    .then((loaded) => {
      if (!loaded) return
      highlighting = loaded
      stopGrammarWatch = loaded.onGrammarLoaded(repaint)
      repaint()
    })
    .catch(() => {
    })
}

function repaint(): void {
  grammarAge += 1
  if (nabi) nabi.select(nabi.getSelection())
}

type Unmountable = { unmount(): void }
let surface: Unmountable | null = null
let settle: (Unmountable & Record<string, unknown>) | null = null
let toolbar: Unmountable | null = null
let contextToolbar: Unmountable | null = null
let hints: Unmountable | null = null
let pickedMark: Unmountable | null = null
let viewTools: Unmountable | null = null
let upload: (Unmountable & { take(files: readonly File[]): void }) | null = null
let uploadView: Unmountable | null = null
let fileMount: (Unmountable & Record<string, unknown>) | null = null
let historyMount: (Unmountable & { sessionId: string }) | null = null
let diffMount: (Unmountable & { open(): void }) | null = null
let firstBuild = true
let editorLocale: LocaleController | null = null
let nabi: ReturnType<NabiModule['createNabiWith']>['nabi'] | null = null
let registry: ReturnType<NabiModule['createNabiWith']>['registry'] | null = null
let stopChange: (() => void) | null = null
let doc: SampleTree | null = null
let value = ''

function unmountAll(): void {
  stopChange?.()
  stopChange = null
  outline?.unmount()
  outline = null
  outlineAvailable.value = false
  viewTools?.unmount()
  pickedMark?.unmount()
  hints?.unmount()
  contextToolbar?.unmount()
  toolbar?.unmount()
  settle?.unmount()
  surface?.unmount()
  diffMount?.unmount()
  historyMount?.unmount()
  fileMount?.unmount()
  upload?.unmount()
  uploadView?.unmount()
  viewTools = pickedMark = hints = contextToolbar = toolbar = surface = uploadView = null
  settle = null
  diffMount = null
  historyMount = null
  fileMount = null
  upload = null
  nabi = null
  registry = null
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function demoUpload(task: {
  file: { name: string; size: number; type: string }
  onProgress(percent: number): void
  signal: AbortSignal
}): Promise<{ uri: string } | null> {
  const file = task.file as unknown as File
  for (let percent = 5; percent <= 100; percent += 5) {
    await sleep(45)
    if (task.signal.aborted) return null
    task.onProgress(percent)
  }
  if (!file.type.startsWith('image/')) return { uri: 'https://nabi.saro.me/file-link-test.txt' }
  return { uri: URL.createObjectURL(file) }
}

function build(): void {
  const mod = nabiModule
  const root = rootEl.value
  const chrome = chromeEl.value
  const toolbarHost = toolbarEl.value
  const contextHost = contextToolbarEl.value
  const content = editorEl.value
  const toolsHost = toolsEl.value
  if (!mod || !root || !chrome || !toolbarHost || !contextHost || !content || !toolsHost) return

  unmountAll()

  const wings = pickedWings()
  const here = (editorLocale ??= mod.createLocale(locale.value))

  const made = mod.createNabiWith(wings, {
    locale: here,
    ask: {
      message: (text: string) => window.alert(text),
      confirm: (text: string) => window.confirm(text),
    },
    allowLocalUrls: true,
    ...(value === '' && doc ? { doc } : {}),
  })
  nabi = made.nabi
  registry = made.registry
  if (value) nabi.setHtml(value)


  if (wings.some((wing) => wing.w === 'upload')) {
    upload = mod.mountUpload({
      nabi,
      uploader: demoUpload,
      root: content,
      extensions: ['txt', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'pdf', 'zip'],
      maxFileSize: 10 * 1024 * 1024,
      maxTotalSize: 20 * 1024 * 1024,
      locale: here,
      onStart: (tasks) => uploadView?.start(tasks),
      onProgress: (id, percent) => uploadView?.progress(id, percent),
      onSettle: () => uploadView?.settle(),
      onDone: () => uploadView?.done(),
    }) as never
    uploadView = mod.mountUploadView({ nabi, surface: content, upload: upload as never, locale: here }) as never
  }
  if (wings.some((wing) => wing.w === 'save' || wing.w === 'open')) {
    fileMount = mod.mountFile({
      nabi,
      registry,
      store: mod.browserFileStore(document),
      name: () => t('productName'),
      allowLocalUrls: true,
      locale: here,
    }) as never
  }
  if (wings.some((wing) => wing.w === 'localHistory')) {
    historyMount = mod.mountLocalHistory({ nabi, storage: mod.browserHistoryStorage(window) }) as never
  }
  if (diffModule && wings.some((wing) => wing.w === 'diff')) {
    diffMount = diffModule.mountDiffWing({
      nabi,
      registry,
      surface: content,
      allowLocalUrls: true,
      locale: here,
    }) as never
  }

  surface = mod.mountSurface({
    nabi,
    registry,
    root: content,
    allowLocalUrls: true,
    locale: here,
    hydrate: firstBuild && props.ssrHtml !== undefined,
    fileSink: (files) => upload?.take(files as never),
  })

  settle = mod.watchSettle(document, { surface: content }) as never
  const common = { nabi, registry, surface: content, settle: settle as never, locale: here }

  toolbar = mod.mountToolbar({
    ...common,
    root: toolbarHost,
    onFiles: (files) => upload?.take(files as never),
    ...(fileMount ? { file: fileMount as never } : {}),
    onHost: (w: string) => {
      if (w === 'diff') {
        diffMount?.open()
        return
      }
      if (w !== 'localHistory' || !historyMount) return
      mod.openHistoryPanel({
        history: historyMount as never,
        surface: content,
        locale: here,
        render: (record) => {
          const seen = mod.createNabiWith(wings, {
            doc: JSON.parse(record.body) as unknown,
            allowLocalUrls: true,
          })
          return seen.nabi.getHtml()
        },
        sessionId: historyMount.sessionId,
      })
    },
  })
  contextToolbar = mod.mountContextToolbar({ ...common, root: contextHost })
  hints = mod.mountHints({ toolbar: toolbar as never, context: contextToolbar as never, root: chrome, surface: content })
  pickedMark = mod.mountPickedMark({ nabi, surface: content })
  viewTools = mod.mountViewTools({
    nabi,
    surface: content,
    root,
    container: toolsHost,
    locale: here,
    onBody: (body: HTMLElement) => attachPreviewRuntime(body, here),
  })

  if (props.foldWings && outlineTrigger.value && viewerModule) {
    const trigger = outlineTrigger.value
    outlineLabel.value = mod.makeTranslator(here).t('outline')
    outline = viewerModule.mountOutline(content, {
      trigger, locale: here,
      scrollContainer: () => root.classList.contains('is-fullscreen') ? root : window,
      offset: () => outlineOffset(content),
      onAvailabilityChange: (available) => { outlineAvailable.value = available },
    })
  }

  const editor = nabi
  stopChange = editor.onChange(() => {
    value = editor.getHtml()
    output.value = value
    treeJson.value = JSON.stringify(editor.getJson())
  })

  value = editor.getHtml()
  output.value = value
  treeJson.value = JSON.stringify(editor.getJson())
  ready.value = true
  firstBuild = false

  applySticky()
}

let sticky: { unmount(): void } | null = null

function applySticky(): void {
  const root = rootEl.value
  const chrome = chromeEl.value
  const content = editorEl.value
  if (!root || !chrome || !content) return

  const top = Math.max(0, Number(stickyTop.value) || 0)
  root.style.setProperty('--nabi-sticky-top', `${top}${stickyUnit.value}`)

  sticky?.unmount()
  sticky =
    stickyOn.value && stickyKeyboard.value && nabiModule
      ? nabiModule.mountSticky({
          root,
          surface: content,
          chrome,
          ...(nabi ? { nabi: nabi as never } : {}),
          ...(settle ? { settle: settle as never } : {}),
        })
      : null
}

watch([stickyOn, stickyKeyboard, stickyTop, stickyUnit], applySticky)

const install = computed(() => 'npm install nabi-note')

const EXPORT_NAME: Readonly<Record<string, string>> = {
  b: 'boldWing',
  i: 'italicWing',
  u: 'underlineWing',
  s: 'strikeWing',
  sup: 'superscriptWing',
  sub: 'subscriptWing',
  tf: 'typefaceWing',
  fs: 'fontSizeWing',
  tc: 'textColorWing',
  hl: 'highlightWing',
  a: 'linkWing',
  fn: 'footnoteWing',
  h: 'headingWing',
  align: 'alignWing',
  dc: 'dropCapWing',
  ul: 'bulletListWing',
  ol: 'orderedListWing',
  tl: 'taskListWing',
  quote: 'quoteWing',
  details: 'detailsWing',
  code: 'codeWing',
  hr: 'dividerWing',
  table: 'tableWings',
  float: 'floatWing',
  img: 'imageWing',
  youtube: 'youtubeWing',
  upload: 'uploadWing',
  save: 'saveFileWing',
  open: 'openFileWing',
  localHistory: 'localHistoryWing',
  diff: 'diffWing',
  clearFormat: 'clearFormatWing',
}
const BUNDLES = new Set(['table'])

const code = computed(() => {
  const on = (id: string): boolean => picked[id] === true
  const ko = locale.value === 'ko'
  const ids = catalog.value.map((item) => item.id).filter(on)
  const all = ids.length === catalog.value.length && catalog.value.length > 0

  const imports = ['createLocale', 'createNabiWith', 'mountSurface', 'mountToolbar', 'mountContextToolbar', 'mountHints', 'watchSettle']
  if (props.foldWings) imports.push('makeTranslator')
  const wingLines: string[] = []

  if (all) {
    imports.push('defaultWings')
    wingLines.push('  ...defaultWings,')
  } else {
    for (const id of ids) {
      const name = EXPORT_NAME[id]
      if (!name) continue
      if (!imports.includes(name)) imports.push(name)
      wingLines.push(BUNDLES.has(id) ? `  ...${name},` : `  ${name},`)
    }
  }

  const wired: string[] = []
  if (on('upload')) {
    imports.push('mountUpload', 'mountUploadView')
    wired.push(
      'const view = mountUploadView({ nabi, surface: content, locale })',
      'const upload = mountUpload({',
      '  nabi, root: content, locale,',
      ko
        ? '  // 여기에 서버로 올리는 코드 — 진행률은 task.onProgress(0~100)'
        : '  // your upload goes here — report progress with task.onProgress(0–100)',
      ko
        ? "  uploader: async (task) => ({ uri: 'https://example.com/uploaded-file' }),"
        : "  uploader: async (task) => ({ uri: 'https://cdn.example/uploaded' }),",
      "  extensions: ['png', 'jpg', 'pdf'], maxFileSize: 10 * 1024 * 1024,",
      '  onStart: (tasks) => view.start(tasks),',
      '  onProgress: (id, percent) => view.progress(id, percent),',
      '  onSettle: () => view.settle(),',
      '  onDone: () => view.done(),',
      '})',
    )
  }
  if (on('save') || on('open')) {
    imports.push('browserFileStore', 'mountFile')
    wired.push(
      `const file = mountFile({ nabi, registry, store: browserFileStore(document), locale, name: () => 'note' })`,
    )
  }
  imports.push('mountViewTools')
  if (on('localHistory')) {
    imports.push('browserHistoryStorage', 'mountLocalHistory', 'openHistoryPanel')
    wired.push('const history = mountLocalHistory({ nabi, storage: browserHistoryStorage(window) })')
  }
  if (on('diff')) wired.push(`const diff = mountDiffWing({ nabi, registry, surface: content, locale })`)
  const codeNote = on('code')
    ? [
        '',
        ko
          ? '// 색칠은 호스트의 하이라이터가 한다 (Prism·highlight.js·Shiki…) — wing 은 그대로 두고'
          : '// Bring your own highlighter (Prism, highlight.js, Shiki, …) — the wing stays as it is',
        ko ? '// 붙는 일(attach)만 갈아 낀다 — `makeCodeAttach` 도 같은 문에서 나온다' : '// and only the attach is swapped (`makeCodeAttach` ships from the same door)',
        '// { ...codeWing, attach: makeCodeAttach({ highlight: (source, lang) => [{ text: source }] }) }',
      ]
    : []

  const asks = on('open') || on('save') || on('localHistory')
  const askNote = asks
    ? [
        ko
          ? '// 묻는 상자 — 안 주면 코어는 "아니오"로 답한다(제 상자를 물려도 된다)'
          : '// The box that asks — without it the core answers "no" to everything (plug in your own)',
        'const ask = { message: (t: string) => alert(t), confirm: (t: string) => confirm(t) }',
        '',
      ]
    : []

  const lines = [
    importBlock(imports),
    ...(on('diff') ? ["import { mountDiffWing } from 'nabi-note/diff'"] : []),
    ...(props.foldWings ? ["import { mountOutline } from 'nabi-note/viewer'"] : []),
    '',
    ...askNote,
    'const selected = [',
    ...wingLines,
    ']',
    `const locale = createLocale('${locale.value}')`,
    asks
      ? 'const { nabi, registry } = createNabiWith(selected, { ask, locale })'
      : 'const { nabi, registry } = createNabiWith(selected, { locale })',
    ...codeNote,
    '',
    "const root = document.querySelector('.nabi')!",
    "const content = document.querySelector('.nabi-content')!",
    ...(wired.length > 0 ? ['', ...wired] : []),
    '',
    ko
      ? '// locale 이 글의 방향도 정한다 — 아랍어·우르두면 오른쪽에서 왼쪽으로 선다'
      : '// The locale also sets the direction — Arabic and Urdu run right to left',
    `mountSurface({ nabi, registry, root: content, locale${on('upload') ? ', fileSink: upload.take' : ''} })`,
    '',
    ...(props.foldWings ? [
      "const trigger = document.createElement('button')",
      "trigger.type = 'button'",
      "trigger.textContent = makeTranslator(locale).t('outline')",
      "trigger.style.cssText = 'position:fixed;right:1rem;bottom:1rem;z-index:1000'",
      'root.append(trigger)',
      'const outline = mountOutline(content, {',
      '  trigger, locale,',
      "  scrollContainer: () => root.classList.contains('is-fullscreen') ? root : window,",
      '  onChange: ({ items, activeIndex, available, open }) => {',
      '    trigger.hidden = !available',
      '    trigger.setAttribute("aria-expanded", String(open))',
      '  },',
      '})',
      'trigger.onclick = () => outline.toggle()',
      ko ? '// 편집기를 제거할 때 outline.unmount() 호출' : '// Call outline.unmount() when removing the editor',
      '',
    ] : []),
    'const settle = watchSettle(document, { surface: content })',
    `const shared = { nabi, registry, surface: content, settle, locale }`,
    ...(on('localHistory') || on('diff')
      ? [
          ko
            ? '// 판이 필요한 도구는 호스트로 돌아온다 — 이 줄이 없으면 단추가 무반응이다'
            : '// A tool that needs a panel comes back to the host — without this the button is dead',
          'const toolbar = mountToolbar({',
          "  ...shared, root: document.querySelector('#toolbar')!,",
          ...(on('save') || on('open') ? ['  file,'] : []),
          ...(on('upload') ? ['  onFiles: upload.take,'] : []),
          '  onHost: (w) => {',
          ...(on('diff') ? ["    if (w === 'diff') { diff.open(); return }"] : []),
          ...(on('localHistory')
            ? [
                "    if (w !== 'localHistory') return",
                '    openHistoryPanel({',
                `      history, surface: content, locale, sessionId: history.sessionId,`,
                '      render: (record) => createNabiWith(selected, { doc: JSON.parse(record.body) }).nabi.getHtml(),',
                '    })',
              ]
            : []),
          '  },',
          '})',
        ]
      : [
          `const toolbar = mountToolbar({ ...shared, root: document.querySelector('#toolbar')!${on('save') || on('open') ? ', file' : ''}${on('upload') ? ', onFiles: upload.take' : ''} })`,
        ]),
    "const context = mountContextToolbar({ ...shared, root: document.querySelector('#context')! })",
    'mountHints({ toolbar, context, root, surface: content })',
    ko
      ? '// 미리보기·전체화면 두 단추 — 툴바 줄의 끝에 제 상자를 세워 앉는다'
      : '// The preview and fullscreen buttons — they stand their own box at the end of the row',
    "mountViewTools({ ...shared, root, container: document.querySelector('#toolbar')! })",
    '',
    ko ? '// 값이 바뀔 때마다 — 여기에 당신의 코드를 건다' : '// on every change — hook up your own code here',
    '// nabi.onChange(() => user_callback(nabi.getHtml()))',
    '',
    ko ? '// 언어 선택 이벤트에서 호출한다. 내용과 편집 이력은 유지된다.' : '// Call from your language selector. Content and editing history stay intact.',
    "// locale.setLocale('ko')",
  ]

  return lines.join('\n')
})

function importBlock(names: readonly string[]): string {
  const single = `import { ${names.join(', ')} } from 'nabi-note'`
  if (single.length <= 78) return single

  const lines: string[] = []
  let line = ''
  for (const name of names) {
    const piece = `${name},`
    const next = line === '' ? piece : `${line} ${piece}`
    if (next.length > 70) {
      lines.push(`  ${line}`)
      line = piece
    } else {
      line = next
    }
  }
  if (line !== '') lines.push(`  ${line}`)

  return ['import {', ...lines, "} from 'nabi-note'"].join('\n')
}

function setAll(on: boolean): void {
  for (const item of catalog.value) picked[item.id] = on
}

function setLocale(code: string): void {
  if (locale.value === code) return
  locale.value = code
  editorLocale?.setLocale(code)
  loadEditorFonts(code)
  catalog.value = catalog.value.map((item) => ({ ...item, label: labelOf(item.id, code) }))
}

function labelOf(id: string, code: string): string {
  const mod = nabiModule
  if (!mod) return id
  const wing = allWings.find((candidate) => candidate.w === id)
  if (!wing) return id
  return mod.makeTranslator(code).pick(wing.button?.label, `wing.${id}`)
}

onMounted(async () => {
  readZoomBasePx()
  measureViewport()
  window.addEventListener('resize', measureViewport)
  const [nabi, viewer, diff, trees] = await Promise.all([
    import('nabi-note'),
    import('nabi-note/viewer'),
    import('nabi-note/diff'),
    loadSampleTrees(lang.value),
  ])
  nabiModule = nabi
  viewerModule = viewer
  diffModule = diff

  languages.value = shuffle(
    nabiModule.LOCALES.map((code) => [code, LOCALE_NAMES[code] ?? code] as [string, string]),
  )
  langsReady.value = true
  allWings = demoWings(nabiModule)
  catalog.value = allWings
    .filter((wing) => wing.button !== undefined || wing.buttons !== undefined)
    .map((wing) => ({ id: wing.w, label: labelOf(wing.w, locale.value) }))

  doc = trees[props.sample ?? 'main'] ?? trees.small

  const initial = props.wings
  for (const item of catalog.value) {
    picked[item.id] = initial ? initial.includes(item.id) : true
  }

  build()
  loadEditorFonts(locale.value)
})

watch(picked, () => build(), { deep: true })

watch(
  typefaceBase,
  () => {
    rootEl.value?.style.setProperty('--nabi-typeface-base', TYPEFACE_TOKENS[typefaceBase.value] as string)
  },
  { immediate: false },
)

onBeforeUnmount(() => {
  stopGrammarWatch?.()
  stopGrammarWatch = null
  sticky?.unmount()
  sticky = null
  unmountAll()
  window.removeEventListener('resize', measureViewport)
  document.documentElement.style.fontSize = ''
})
</script>

<style scoped>
.demo-zoom {
  flex: 1;
  max-width: 16rem;
  accent-color: var(--g-accent);
}

.demo-zoom-icon {
  font-size: 1.05rem;
  line-height: 1;
  inline-size: 1em;
  block-size: 1em;
  flex: none;
}

.demo-zoom-value {
  justify-content: center;
  min-width: 3.25rem;
}

.demo-zoom-step {
  justify-content: center;
  min-width: 1.75rem;
}

.chip:disabled {
  opacity: 0.45;
  cursor: default;
}

.chip:disabled:hover {
  background: color-mix(in srgb, var(--g-fg) 6%, transparent);
}

.demo-pad {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  color: var(--g-fg);
  border: 0;
  display: block;
}

.demo-pad:focus-visible {
  outline: 2px solid var(--g-accent);
  outline-offset: 2px;
}

.demo-panes {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem 1rem;
}

@media (min-width: 48rem) {
  .demo-panes {
    grid-template-columns: 1fr 1fr;
  }
}

.demo-panes > * {
  min-width: 0;
}

.demo-sticky-top,
.demo-sticky-unit {
  padding: 0.05rem 0.35rem;
  border: 1px solid transparent;
  border-radius: 6px;
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--g-fg);
  background: color-mix(in srgb, var(--g-fg) 6%, transparent);
}

.demo-sticky-top {
  width: 3.25rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.demo-sticky-top:disabled,
.demo-sticky-unit:disabled {
  cursor: default;
}

.demo-fold-caret {
  font-size: 1.05rem;
  line-height: 1;
}

.demo-host {
  box-shadow: var(--g-shadow);
  border-radius: 12px;
}

.demo-host:has(> .nabi-content:empty) {
  min-block-size: 22rem;
}

.demo-host .nabi-content {
  border-radius: 0 0 12px 12px;
}

.demo-chrome {
  border-radius: 12px 12px 0 0;
}

.demo-toolbar-row::after {
  content: '';
  display: block;
  clear: both;
}

.chip {
  display: inline-flex;
  align-items: center;
  padding: 0.05rem 0.5rem;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--g-muted);
  background: color-mix(in srgb, var(--g-fg) 6%, transparent);
  cursor: pointer;
  user-select: none;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.chip:hover {
  background: color-mix(in srgb, var(--g-fg) 11%, transparent);
}

.chip-on {
  color: var(--g-accent);
  background: color-mix(in srgb, var(--g-accent) 14%, transparent);
}

.chip-on:hover {
  background: color-mix(in srgb, var(--g-accent) 22%, transparent);
}

.chip:has(:focus-visible) {
  outline: 2px solid var(--g-accent);
  outline-offset: 2px;
}
</style>

<style>
.demo-outline-trigger {
  position: fixed; inset-inline-end: max(1rem, env(safe-area-inset-right));
  bottom: max(1rem, env(safe-area-inset-bottom)); z-index: 1000;
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 3rem; height: 3rem; padding: .75rem; border: 1px solid var(--nabi-line, #ddd);
  border-radius: 999px; color: var(--nabi-fg, #222); background: var(--nabi-bg, #fff);
  box-shadow: var(--nabi-shadow, 0 4px 18px #0002); cursor: pointer;
  font: 500 .875rem/1 var(--nabi-font, var(--nabi-font-fallback, sans-serif));
}
.demo-outline-trigger[hidden] { display: none; }
.demo-outline-trigger svg { width: 1.5rem; height: 1.5rem; }
.demo-outline-trigger:hover, .demo-outline-trigger[aria-expanded="true"] { color: var(--nabi-accent, #3b6fe0); }
.demo-outline-trigger:focus-visible { outline: 2px solid var(--nabi-accent, #3b6fe0); outline-offset: 3px; }
</style>
