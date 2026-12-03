---
title: Bold
description: Make selected text bold.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Bold

Bold the selection. Apply again to the same range to remove it. Saved text retains the bold mark.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
