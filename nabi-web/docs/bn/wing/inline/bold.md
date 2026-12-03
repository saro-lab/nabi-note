---
title: বোল্ড
description: নির্বাচিত লেখা বোল্ড করুন।
---

<script setup>
import WingDemo from '../../../.vitepress/ui/WingDemo.vue'
</script>

# বোল্ড

নির্বাচিত লেখা বোল্ড হয় এবং সেভ করলেও বোল্ড থাকে। একই পরিসরে আবার প্রয়োগ করলে বোল্ড উঠে যায়।

<WingDemo path="/wing/inline/bold" />

```ts
const selected = wings().use('b').build()
```
