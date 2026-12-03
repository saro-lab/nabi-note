<template>
  <p class="cdn-lead"><span>{{ before }}</span><button
      type="button"
      class="cdn-file"
      :title="t('cdn_demo_download')"
      :aria-label="t('cdn_demo_download')"
      @click="download"
    ><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path
        d="M8 2v7m0 0 3-3M8 9 5 6M3 12h10"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      /></svg>{{ file }}</button><span>{{ after }}</span></p>

  <CodeBox lang="html" :code="code" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useData } from 'vitepress'
import CodeBox from './CodeBox.vue'
import { useTranslate } from '../src/langs.ts'
import { CDN_DEMO_FILE, cdnDemoHtml } from '../src/cdn-demo.ts'

const { lang } = useData()
const { t } = useTranslate()

const file = CDN_DEMO_FILE
const code = computed(() => cdnDemoHtml(lang.value))

const parts = computed(() => {
  const [head, tail] = t('cdn_demo_lead').split('{file}')
  return { head: head ?? '', tail: tail ?? '' }
})
const before = computed(() => parts.value.head)
const after = computed(() => parts.value.tail)

function download(): void {
  const blob = new Blob([code.value], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = CDN_DEMO_FILE
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
</script>

<style scoped>
.cdn-lead {
  margin: 1rem 0;
}

.cdn-file {
  display: inline-flex;
  align-items: center;
  gap: 0.3em;
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.875em;
  line-height: 1.4;
  padding: 0.15em 0.45em;
  border: 1px solid color-mix(in srgb, var(--g-accent) 40%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--g-accent) 8%, transparent);
  color: var(--g-accent);
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s;
}

.cdn-file:hover {
  background: color-mix(in srgb, var(--g-accent) 16%, transparent);
  border-color: var(--g-accent);
}

.cdn-file:focus-visible {
  outline: 2px solid var(--g-accent);
  outline-offset: 2px;
}

.cdn-file svg {
  flex: none;
  opacity: 0.8;
}
</style>
