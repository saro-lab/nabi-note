---
title: Gras
description: Mettre le texte sélectionné en gras.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Gras

Met la sélection en gras et conserve ce format à l’enregistrement. Réappliquez-le à la même plage pour le retirer.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
