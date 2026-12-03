<template>
  <div :class="`language-${lang}`">
    <span class="lang" aria-hidden="true">{{ lang }}</span>
    <button type="button" class="copy" :title="t('code_copy')" :aria-label="t('code_copy')"></button>
    <pre v-if="html === ''" class="shiki"><code>{{ code }}</code></pre>
    <div v-else v-html="html"></div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useTranslate } from '../src/langs.ts'

const props = defineProps<{ lang: string; code: string }>()

const { t } = useTranslate()
const html = ref('')

let revision = 0

async function render(): Promise<void> {
  const mine = ++revision
  const { highlightToHtml } = await import('../src/highlight.ts')
  const painted = await highlightToHtml(props.code, props.lang)
  if (mine === revision) html.value = painted
}

watch(() => [props.lang, props.code], render)
onMounted(render)
</script>
