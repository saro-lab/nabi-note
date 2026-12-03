---
title: बोल्ड
description: चयनित पाठ को बोल्ड करें।
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# बोल्ड

चयनित पाठ बोल्ड करता है और सहेजने पर बोल्ड रखता है। उसी सीमा पर फिर लागू करके बोल्ड हटाएँ।

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
