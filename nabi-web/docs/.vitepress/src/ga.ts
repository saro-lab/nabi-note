import { nextTick, watch } from 'vue'
import type { Router } from 'vitepress'

export const GA_ID = 'G-RPQS522JGT'

interface GtagWindow {
  dataLayer: unknown[]
  gtag: (...args: unknown[]) => void
}

export function setupGa(router: Router): void {
  const w = window as unknown as GtagWindow
  w.dataLayer = w.dataLayer || []
  // gtag.js가 읽는 것은 `arguments` 그 자체다 — 화살표 함수로 바꾸면 안 된다.
  // `arguments` itself is what gtag.js reads, so this cannot become an arrow function.
  w.gtag = function gtag() {
    w.dataLayer.push(arguments)
  }

  w.gtag('js', new Date())
  w.gtag('config', GA_ID, { send_page_view: false })

  const send = (): void => {
    w.gtag('event', 'page_view', {
      page_title: document.title,
      page_location: location.href,
      page_path: location.pathname,
    })
  }

  send()
  watch(
    () => router.route.path,
    () => void nextTick(send),
  )
}
