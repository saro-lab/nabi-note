import { nodeAt, type Position } from '../../doc/index.js';
import { selectObject } from '../../caret/index.js';
import type { Attach } from '../../wing/index.js';

export const attachDetailsOpen: Attach = ({ root, nabi, doc, pathOfKey }) => {
  const onToggle = (event: Event): void => {
    const target = event.target as Node | null;
    if (target?.nodeType !== 1) return;
    const box = target as HTMLDetailsElement;
    if (box.tagName !== 'DETAILS' || !root.contains(box)) return;
    const key = box.getAttribute('data-key');
    if (key === null || key === '') return;
    const path = pathOfKey(key);
    if (!path) return;
    const node = nodeAt(doc(), path);
    if (!node || node.w !== 'details') return;

    const want = box.open ? 1 : 0;
    if ((node.a?.['o'] === 1 ? 1 : 0) === want) return;

    const selection = nabi.getSelection();
    const inBody = (at: Position): boolean =>
      at.path.length > path.length &&
      path.every((value, index) => at.path[index] === value) &&
      (at.path[path.length] ?? 0) > 0;
    const inside = want === 0 && (inBody(selection.anchor) || inBody(selection.focus));
    nabi.group(() => {
      nabi.select(selectObject(path.slice(0, -1)));
      const changed = nabi.applyCommand('setDetailsOpen', { open: want });
      if (!inside || !changed) nabi.select(selection);
    });
  };

  root.addEventListener('toggle', onToggle, true);
  return () => root.removeEventListener('toggle', onToggle, true);
};
