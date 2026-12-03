---
title: Fett
description: Den ausgewählten Text fett formatieren.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Fett

Fettet den ausgewählten Text und speichert die Formatierung mit. Erneutes Anwenden auf denselben Bereich hebt sie auf.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
