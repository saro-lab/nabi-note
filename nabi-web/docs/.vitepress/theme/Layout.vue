<template>
  <div class="mb-16 @container/layout">
    <template v-if="localeIndex !== 'root'">
      <header class="g-glass drop-none @min-md:border-b! absolute w-full z-50 text-[0.9rem]">
        <div class="g-frame g-frame-full">
          <div class="header-content select-none flex items-center h-[3rem] gap-1 px-1.5 @max-[46rem]:px-2">
            <div v-if="hasMenu" class="hdr-btn g-link-hover min-[60rem]:hidden!" @click="onMenu = !onMenu">
              <Icon name="menu" :weight="1.2" class="text-xl!" />
            </div>
            <a :href="`${root}/`" class="flex items-center gap-1.5 px-1 font-medium text-[1rem]">
              <Mark size="1.25em" class="text-[var(--g-accent)]" />
              NABI NOTE
            </a>
            <div class="flex-1"></div>

            <a
              :href="`${root}/guide/getting-started`"
              class="hdr-btn gap-1.5 px-2 font-medium g-link-hover"
              :title="t('menu_docs')"
              :aria-label="t('menu_docs')"
            >
              <svg
                viewBox="0 0 16 16"
                class="w-[1.05rem] h-[1.05rem]"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M8 4.35C6.55 3.4 4.83 3 2.9 3.2a.62.62 0 0 0-.55.62v7.51c0 .37.31.65.67.61 1.79-.18 3.36.22 4.98 1.26 1.62-1.04 3.19-1.44 4.98-1.26a.62.62 0 0 0 .67-.61V3.82a.62.62 0 0 0-.55-.62c-1.93-.2-3.65.2-5.1 1.15Z"
                />
                <path d="M8 4.35v8.85" />
              </svg>
              <span class="@max-[32rem]:hidden!">{{ t('menu_docs') }}</span>
            </a>

            <div class="hdr-btn g-link-hover" :title="t('search')" @click="onSearch = true">
              <Icon name="search" :weight="1.6" class="text-[1.05rem]!" />
            </div>

            <a
              :href="REPO"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              class="hdr-btn g-link-hover @max-[32rem]:hidden!"
            >
              <svg viewBox="0 0 16 16" class="w-[1.05rem] h-[1.05rem]" fill="currentColor" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.42 7.42 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
              </svg>
            </a>

            <div class="hdr-btn g-link-hover" @click="isDark = !isDark">
              <Icon :name="isDark ? 'dark_mode' : 'light_mode'" :weight="1.6" class="text-[1.05rem]!" />
            </div>

            <SelectLanguage />
          </div>
        </div>
      </header>

      <div class="h-[3rem]"></div>

      <Search v-if="onSearch" @close="onSearch = false" />

      <div class="mt-4 g-frame g-frame-full" :class="hasMenu ? 'flex items-start justify-center gap-[1rem]' : ''">
        <Menu v-if="hasMenu" v-model="onMenu" />
        <main v-if="hasPage" :class="hasMenu ? 'g-glass rd-box g-frame flex-1 min-w-0 md' : ''">
          <Content />
        </main>
        <div v-else class="flex-1 g-glass rd-box">
          <div class="pt-[9rem] pb-[10rem]">
            <div class="text-3xl text-center">404<br /><br />{{ t('page_not_found') }}</div>
          </div>
        </div>
      </div>
    </template>

    <div v-else class="g-frame pt-[9rem] pb-[10rem] text-center">
      <Mark size="3.5em" class="mx-auto text-[var(--g-accent)]" />
      <div class="mt-4 text-3xl">{{ t('productName') }}</div>
      <div class="mt-8 flex flex-wrap justify-center gap-6">
        <a v-for="[code, name] in languages" :key="code" :href="`/${code}/`" class="g-link">{{ name }}</a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from '../ui/Icon.vue'
import { Content, useData, useRouter } from 'vitepress'
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'

import Mark from '../ui/Mark.vue'
import Menu from '../ui/Menu.vue'
import Search from '../ui/Search.vue'
import SelectLanguage from '../ui/SelectLanguage.vue'
import { applyLanguage, languageList, useRoot, useTranslate } from '../src/langs.ts'
import { REPO } from '../src/projects.ts'
import { doCopyToClipboard } from '../src/util.ts'

const { t } = useTranslate()
const { frontmatter, page, isDark, localeIndex } = useData()
const root = useRoot()

const languages = Object.entries(languageList)

const hasPage = computed(() => !page.value.isNotFound)
const hasMenu = computed(() => hasPage.value && frontmatter.value?.layout !== 'home')

const onMenu = ref(false)
const onSearch = ref(false)

useRouter().onBeforeRouteChange = () => {
  onMenu.value = false
  onSearch.value = false
}

function onSearchKey(event: KeyboardEvent): void {
  if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return
  event.preventDefault()
  onSearch.value = true
}

function onCopyClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null
  const button = target?.closest?.('div[class*="language-"] > .copy')
  if (!(button instanceof HTMLElement)) return

  const code = button.parentElement?.querySelector('pre')?.textContent ?? ''
  if (code !== '') void doCopyToClipboard(button, code)
}

onMounted(() => {
  watchEffect(() => {
    if (page.value.isNotFound) {
      document.title = t('title')
    }
  })
  applyLanguage()
  document.addEventListener('click', onCopyClick)
  document.addEventListener('keydown', onSearchKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onCopyClick)
  document.removeEventListener('keydown', onSearchKey)
})
</script>

<style scoped>
.header-content,
.header-content * {
  line-height: 1;
}
</style>
