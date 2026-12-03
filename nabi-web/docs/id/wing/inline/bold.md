---
title: Tebal
description: Buat teks terpilih menjadi tebal.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Tebal

Tebalkan teks terpilih. Terapkan lagi pada rentang yang sama untuk menghapusnya. Teks tetap tebal saat disimpan.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
