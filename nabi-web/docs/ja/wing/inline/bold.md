---
title: 太字
description: 選択した文字を太字にします。
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# 太字

選択した文字を太字にし、保存時も書式を保持します。同じ範囲に適用し直すと解除します。

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
