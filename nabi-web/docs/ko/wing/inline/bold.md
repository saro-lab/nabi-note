---
title: 굵게
description: 선택한 글자를 굵게 표시합니다.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# 굵게

선택한 글자를 굵게 표시하고 저장할 때도 서식을 유지합니다. 같은 범위에 다시 적용하면 해제됩니다.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
