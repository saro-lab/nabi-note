---
title: 加粗
description: 将选中的文字显示为粗体。
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# 加粗

将选中文字加粗并保存该格式。对同一范围再次应用即可取消加粗。

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
