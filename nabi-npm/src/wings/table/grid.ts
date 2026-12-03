import { isElement, type AttrValue, type ElementNode } from '../../schema/index.js';

export const SPAN_COL = 'colspan';
export const SPAN_ROW = 'rowspan';

export const $MAX_SPAN = 1000;

export interface GridCell {
  readonly cell: ElementNode;
  readonly trIndex: number;
  readonly tdIndex: number;
  readonly row: number;
  readonly column: number;
  readonly rowSpan: number;
  readonly colSpan: number;
}

export interface TableGrid {
  readonly rows: number;
  readonly columns: number;
  readonly cells: readonly GridCell[];
}

export interface GridBox {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
}

export function spanOf(value: AttrValue | undefined): number {
  const raw = typeof value === 'number' ? value : Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(raw) || raw < 1) return 1;
  return Math.min(Math.floor(raw), $MAX_SPAN);
}

interface RowAt {
  readonly row: ElementNode;
  readonly trIndex: number;
}

interface Interval {
  readonly start: number;
  readonly end: number;
}

const occupancyOf = new WeakMap<TableGrid, readonly (readonly Interval[])[]>();

function firstFree(intervals: readonly Interval[], start: number): number {
  let column = start;
  for (const interval of intervals) {
    if (column < interval.start) break;
    if (column < interval.end) column = interval.end;
  }
  return column;
}

function occupy(intervals: Interval[], start: number, end: number): void {
  let left = start;
  let right = end;
  let at = 0;
  while (at < intervals.length && (intervals[at] as Interval).end < left) at += 1;
  const from = at;
  while (at < intervals.length && (intervals[at] as Interval).start <= right) {
    const interval = intervals[at] as Interval;
    left = Math.min(left, interval.start);
    right = Math.max(right, interval.end);
    at += 1;
  }
  intervals.splice(from, at - from, { start: left, end: right });
}

function intervalWidth(intervals: readonly Interval[]): number {
  return intervals.reduce((sum, interval) => sum + interval.end - interval.start, 0);
}

function rowsOf(table: ElementNode): RowAt[] {
  const out: RowAt[] = [];
  table.ch.forEach((child, trIndex) => {
    if (isElement(child) && child.w === 'tr') out.push({ row: child, trIndex });
  });
  return out;
}

export function cellGrid(table: ElementNode): TableGrid {
  const rows = rowsOf(table);
  const occupied: Interval[][] = Array.from({ length: rows.length }, () => []);
  const cells: GridCell[] = [];
  let columns = 0;

  rows.forEach(({ row, trIndex }, r) => {
    let column = 0;
    row.ch.forEach((child, tdIndex) => {
      if (!isElement(child) || child.w !== 'td') return;
      column = firstFree(occupied[r] as Interval[], column);

      const colSpan = spanOf(child.a?.[SPAN_COL]);
      const rowSpan = Math.min(spanOf(child.a?.[SPAN_ROW]), rows.length - r);
      for (let dr = 0; dr < rowSpan; dr += 1) {
        occupy(occupied[r + dr] as Interval[], column, column + colSpan);
      }

      cells.push({ cell: child, trIndex, tdIndex, row: r, column, rowSpan, colSpan });
      column += colSpan;
      columns = Math.max(columns, column);
    });
  });

  const grid: TableGrid = { rows: rows.length, columns, cells };
  occupancyOf.set(grid, occupied);
  return grid;
}

function occupiedIntervals(grid: TableGrid, row: number): readonly Interval[] {
  const cached = occupancyOf.get(grid)?.[row];
  if (cached) return cached;
  const intervals: Interval[] = [];
  for (const item of grid.cells) {
    if (row < item.row || row >= item.row + item.rowSpan) continue;
    occupy(intervals, item.column, item.column + item.colSpan);
  }
  return intervals;
}

export function coveredColumns(grid: TableGrid, row: number): number {
  return intervalWidth(occupiedIntervals(grid, row));
}

export function $columnGapWidths(grid: TableGrid, row: number, columns = grid.columns): readonly number[] {
  const gaps: number[] = [];
  let cursor = 0;
  for (const interval of occupiedIntervals(grid, row)) {
    if (cursor >= columns) break;
    const start = Math.min(columns, interval.start);
    if (start > cursor) gaps.push(start - cursor);
    cursor = Math.max(cursor, Math.min(columns, interval.end));
  }
  if (cursor < columns) gaps.push(columns - cursor);
  return gaps;
}

export function cellCovering(grid: TableGrid, row: number, column: number): GridCell | null {
  return (
    grid.cells.find(
      (item) =>
        row >= item.row &&
        row < item.row + item.rowSpan &&
        column >= item.column &&
        column < item.column + item.colSpan,
    ) ?? null
  );
}

export function boxBetween(grid: TableGrid, first: GridCell, second: GridCell): GridBox {
  let top = Math.min(first.row, second.row);
  let left = Math.min(first.column, second.column);
  let bottom = Math.max(first.row + first.rowSpan - 1, second.row + second.rowSpan - 1);
  let right = Math.max(first.column + first.colSpan - 1, second.column + second.colSpan - 1);

  let changed = true;
  while (changed) {
    changed = false;
    for (const item of grid.cells) {
      const itemBottom = item.row + item.rowSpan - 1;
      const itemRight = item.column + item.colSpan - 1;
      const overlaps = item.row <= bottom && itemBottom >= top && item.column <= right && itemRight >= left;
      if (!overlaps) continue;
      if (item.row < top) {
        top = item.row;
        changed = true;
      }
      if (item.column < left) {
        left = item.column;
        changed = true;
      }
      if (itemBottom > bottom) {
        bottom = itemBottom;
        changed = true;
      }
      if (itemRight > right) {
        right = itemRight;
        changed = true;
      }
    }
  }
  return { top, left, bottom, right };
}

export function cellsInBox(grid: TableGrid, box: GridBox): readonly GridCell[] {
  return grid.cells.filter(
    (item) =>
      item.row >= box.top &&
      item.row + item.rowSpan - 1 <= box.bottom &&
      item.column >= box.left &&
      item.column + item.colSpan - 1 <= box.right,
  );
}

export function stepCell(grid: TableGrid, from: GridCell, step: 1 | -1): GridCell | null {
  const index = grid.cells.indexOf(from) + step;
  if (index < 0 || index >= grid.cells.length) return null;
  return grid.cells[index] ?? null;
}

export function withSpans(cell: ElementNode, colSpan: number, rowSpan: number): ElementNode {
  const a: Record<string, AttrValue> = { ...(cell.a ?? {}) };
  delete a[SPAN_COL];
  delete a[SPAN_ROW];
  if (colSpan > 1) a[SPAN_COL] = String(colSpan);
  if (rowSpan > 1) a[SPAN_ROW] = String(rowSpan);
  const next: { w: string; a?: typeof a; ch: ElementNode['ch']; _id?: string } = { w: cell.w, ch: cell.ch };
  if (Object.keys(a).length > 0) next.a = a;
  if (cell._id !== undefined) next._id = cell._id;
  return next;
}

export function mapCells(
  table: ElementNode,
  map: (item: GridCell) => readonly ElementNode[] | ElementNode | null,
): ElementNode {
  const grid = cellGrid(table);
  const byTr = new Map<number, GridCell[]>();
  for (const item of grid.cells) {
    const bucket = byTr.get(item.trIndex);
    if (bucket) bucket.push(item);
    else byTr.set(item.trIndex, [item]);
  }

  const ch = table.ch.map((child, trIndex) => {
    if (!isElement(child) || child.w !== 'tr') return child;
    const items = byTr.get(trIndex) ?? [];
    const cells: ElementNode[] = [];
    for (const item of items) {
      const mapped = map(item);
      if (mapped === null) continue;
      if (Array.isArray(mapped)) cells.push(...(mapped as ElementNode[]));
      else cells.push(mapped as ElementNode);
    }
    return {
      w: child.w,
      ch: cells,
      ...(child.a ? { a: child.a } : {}),
      ...(child._id !== undefined ? { _id: child._id } : {}),
    };
  });
  return { w: table.w, ch, ...(table.a ? { a: table.a } : {}), ...(table._id !== undefined ? { _id: table._id } : {}) };
}

export function insertCellInRow(table: ElementNode, trIndex: number, line: number, fresh: ElementNode): ElementNode {
  const grid = cellGrid(table);
  const anchor = grid.cells
    .filter((item) => item.trIndex === trIndex && item.column >= line)
    .sort((a, b) => a.column - b.column)[0];

  const ch = table.ch.map((child, i) => {
    if (i !== trIndex || !isElement(child) || child.w !== 'tr') return child;
    const cells = [...child.ch];
    const at = anchor ? anchor.tdIndex : -1;
    if (at === -1) cells.push(fresh);
    else cells.splice(at, 0, fresh);
    return {
      w: child.w,
      ch: cells,
      ...(child.a ? { a: child.a } : {}),
      ...(child._id !== undefined ? { _id: child._id } : {}),
    };
  });
  return { w: table.w, ch, ...(table.a ? { a: table.a } : {}), ...(table._id !== undefined ? { _id: table._id } : {}) };
}
