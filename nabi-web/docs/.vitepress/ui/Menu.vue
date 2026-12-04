<!-- 좁을 때 body로 내보낸다 — 바깥이 @container라 그 안 fixed는 뷰포트가 아니라 컨테이너를 잡는다. -->
<!-- Teleported to body when narrow: inside an @container, fixed resolves against it, not the viewport. -->
<template>
  <Teleport to="body" :disabled="!drawer">
    <div v-if="drawer" class="menu-scrim" @click="close"></div>

    <nav
      v-if="!narrow || modelValue"
      class="g-glass rd-box w-[14rem] shrink-0 p-3 text-[0.9rem]"
      :class="drawer ? 'menu-drawer' : ''"
    >
      <div v-for="group in nav" :key="group.key" class="mb-3">
        <div class="mb-1 px-2 text-[0.8rem] font-semibold opacity-60">{{ t(group.key) }}</div>

        <template v-for="entry in group.entries" :key="entryKey(entry)">
          <a
            v-if="isLink(entry)"
            :href="`${root}${entry.path}`"
            class="block rounded py-1 pr-2 pl-5 g-link-hover"
            :class="isCurrent(entry.path) ? 'font-semibold' : ''"
          >
            {{ t(entry.key) }}
          </a>

          <div v-else class="mt-1 ml-3">
            <div class="px-2 py-1 text-[0.85rem] opacity-70">{{ t(entry.key) }}</div>
            <a
              v-for="item in entry.items"
              :key="item.path"
              :href="`${root}${item.path}`"
              class="block rounded py-1 pr-2 pl-5 g-link-hover"
              :class="isCurrent(item.path) ? 'font-semibold' : ''"
            >
              {{ t(item.key) }}
            </a>
          </div>
        </template>
      </div>

      <div v-for="group in projectGroups" :key="group.key" class="projects mt-3 pt-3">
        <div class="mb-1 px-2 text-[0.8rem] font-semibold opacity-60">{{ t(group.key) }}</div>
        <a
          v-for="project in group.links"
          :key="project.href"
          :href="project.href"
          target="_blank"
          rel="noreferrer"
          class="flex items-center gap-2 rounded px-2 py-1 g-link-hover"
        >
          <img
            :src="project.icon"
            alt=""
            width="16"
            height="16"
            class="size-4 shrink-0"
            :class="{
              'scale-[0.875]': project.icon === '/logo/saro-lab.svg',
              'scale-[1.375]': group.key === 'menu_nabi_family',
            }"
            loading="lazy"
          />
          <span class="truncate">{{ project.name }}</span>
          <Icon name="open_in_new" class="ml-auto text-[0.85rem]! opacity-45" />
        </a>
      </div>
    </nav>
  </Teleport>
</template>

<script setup lang="ts">
import Icon from './Icon.vue'
import { useData } from 'vitepress'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { navFor, isLink, type NavEntry } from '../src/nav.ts'
import { PROJECTS, nabiFamilyLinks } from '../src/projects.ts'
import { useRoot, useTranslate } from '../src/langs.ts'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()

const { page, lang, localeIndex } = useData()
const { t } = useTranslate()
const root = useRoot()

const nav = computed(() => navFor(lang.value))
const projectGroups = computed(() => [
  { key: 'menu_projects', links: PROJECTS },
  { key: 'menu_nabi_family', links: nabiFamilyLinks(localeIndex.value, t) },
])

const narrow = ref(false)
const drawer = computed(() => narrow.value && props.modelValue)

let media: MediaQueryList | null = null
const onMedia = (event: MediaQueryListEvent | MediaQueryList): void => {
  narrow.value = event.matches
  if (!event.matches && props.modelValue) close()
}

function close(): void {
  emit('update:modelValue', false)
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.modelValue) close()
}

onMounted(() => {
  media = window.matchMedia('(max-width: 59.99rem)')
  onMedia(media)
  media.addEventListener('change', onMedia)
  document.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  media?.removeEventListener('change', onMedia)
  document.removeEventListener('keydown', onKey)
})

function entryKey(entry: NavEntry): string {
  return isLink(entry) ? entry.path : entry.key
}

function isCurrent(path: string): boolean {
  return page.value.relativePath.replace(/\.md$/, '').endsWith(path.slice(1))
}
</script>

<style scoped>
.projects {
  border-top: 1px solid color-mix(in srgb, var(--g-border) 55%, transparent);
}

.menu-scrim {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgb(0 0 0 / 35%);
}

.menu-drawer {
  position: fixed;
  top: 3.4rem;
  inset-inline-start: 0.5rem;
  z-index: 61;
  max-height: calc(100vh - 4rem);
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
