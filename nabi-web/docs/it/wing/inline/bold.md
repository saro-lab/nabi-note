---
title: Grassetto
description: Rendi in grassetto il testo selezionato.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Grassetto

Mette in grassetto la selezione e conserva il formato al salvataggio. Riapplicalo allo stesso intervallo per rimuoverlo.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
