import { test as base } from '@playwright/test';

declare global {
  interface Window {
    createTestClipboardEvent(type: 'copy' | 'cut' | 'paste', data: DataTransfer): ClipboardEvent;
  }
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      window.createTestClipboardEvent = (type, data) => {
        const event = new ClipboardEvent(type, { bubbles: true, cancelable: true });
        // Firefox는 생성자에 전달한 clipboardData를 무시한다.
        // Firefox ignores clipboardData passed to the constructor.
        Object.defineProperty(event, 'clipboardData', { value: data });
        return event;
      };
    });
    await use(page);
  },
});

export function pasteHtml(root: Element, html: string): void {
  const data = new DataTransfer();
  data.setData('text/html', html);
  root.dispatchEvent(window.createTestClipboardEvent('paste', data));
}
