export const TH = 'th';

export const SORTABLE = 'sort';

import { P, type ElementNode } from '../../schema/index.js';
import { $MAX_SPAN, withSpans } from './grid.js';
export const emptyParagraph = (): ElementNode => ({ w: P, ch: [] });
export const emptyCell = (): ElementNode => ({ w: 'td', ch: [emptyParagraph()] });
export const emptyCells = (width: number, expand = false): ElementNode[] => {
  if (width <= 0) return [];
  if (expand) return Array.from({ length: width }, emptyCell);
  const cells: ElementNode[] = [];
  let rest = width;
  while (rest > 0) {
    const span = Math.min(rest, $MAX_SPAN);
    cells.push(withSpans(emptyCell(), span, 1));
    rest -= span;
  }
  return cells;
};
export const headerCell = (): ElementNode => ({ w: 'td', a: { th: 1 }, ch: [emptyParagraph()] });
