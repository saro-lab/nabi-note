import { sheetKey } from '../style/index.js';
import { acquireStyleSheet, DisposerStack } from '../lifecycle.js';

export * from '../style/index.js';

const MARK = 'data-nabi-sheet';

export function injectSheets(owner: Document, sheets: readonly string[]): () => void {
  const releases = new DisposerStack();
  for (const text of new Set(sheets)) {
    releases.add(acquireStyleSheet(owner, text, { name: MARK, value: sheetKey(text) }));
  }
  return () => releases.dispose();
}
