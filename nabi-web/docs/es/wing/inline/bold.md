---
title: Negrita
description: Muestra el texto seleccionado en negrita.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Negrita

Resalta en negrita la selección y conserva el formato al guardar. Repite en el mismo rango para quitarlo.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
