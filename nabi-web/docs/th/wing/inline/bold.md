---
title: ตัวหนา
description: แสดงข้อความที่เลือกเป็นตัวหนา
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# ตัวหนา

ทำข้อความที่เลือกให้เป็นตัวหนาและคงไว้เมื่อบันทึก ใช้ซ้ำกับช่วงเดิมเพื่อลบตัวหนา

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
