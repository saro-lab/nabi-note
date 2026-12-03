---
title: Жирный
description: Сделайте выбранный текст жирным.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Жирный

Выделяет текст жирным и сохраняет форматирование. Повторное применение к тому же диапазону убирает его.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
