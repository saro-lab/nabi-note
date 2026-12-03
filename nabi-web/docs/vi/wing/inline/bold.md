---
title: Đậm
description: Hiển thị chữ đã chọn bằng chữ đậm.
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# Đậm

In đậm phần đã chọn và giữ định dạng khi lưu. Áp dụng lại trên cùng phạm vi để bỏ in đậm.

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
