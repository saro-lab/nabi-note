---
title: Unterstreichung
description: Ausgewählten Text unterstreichen.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Unterstreichung

Unterstreicht die Auswahl. Die Unterstreichung kann wie ein Link aussehen, hat aber kein Ziel und löst keine Navigation aus.

<WingDemo path="/wing/inline/underline" />

```ts
const selected = wings().use('u').build()
```
