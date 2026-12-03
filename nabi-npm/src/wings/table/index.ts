import type { Wing } from '../../wing/index.js';
import { attachCellRange } from './attach.js';
import { tableWing as bare } from './table.js';

export const tableWing: Wing = { ...bare, attach: attachCellRange };

export const tableWings: readonly Wing[] = [tableWing];

export { CELL_SELECTED } from './attach.js';
export { TH, headerLineOf, repairCell, repairTable, selectionBox } from './table.js';
export {
  SPAN_COL,
  SPAN_ROW,
  boxBetween,
  cellCovering,
  cellGrid,
  cellsInBox,
  insertCellInRow,
  mapCells,
  spanOf,
  stepCell,
  withSpans,
} from './grid.js';
export type { GridBox, GridCell, TableGrid } from './grid.js';
