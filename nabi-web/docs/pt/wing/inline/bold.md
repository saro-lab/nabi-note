---
title: Negrito
description: Exibe o texto selecionado em negrito.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Negrito

Aplica negrito à seleção e o mantém ao salvar. Aplique novamente ao mesmo intervalo para removê-lo.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
