<template>
  <EditorDemo :wings="wings" :sample="sample" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EditorDemo from './EditorDemo.vue'
import { wingsFor } from '../src/wings.ts'
import { sampleKeyFor } from '../src/sample.ts'

const props = defineProps<{ path: string }>()

const wings = computed(() => wingsFor(props.path))
const sample = computed(() => sampleKeyFor(props.path))
</script>
