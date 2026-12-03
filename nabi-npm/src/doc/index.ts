export {
  comparePositions,
  holderLength,
  holders,
  isHolder,
  isolationPath,
  nodeAt,
  positionExists,
  replaceAt,
  siblingsAt,
  terminalOf,
} from './position.js';
export { DocumentIndex } from './position.js';
export { documentIndex } from './position.js';
export type { EditEnv, EditResult, HolderAt, IndexedNode, Position } from './position.js';
export {
  fromRuns,
  holderRuns,
  runGraphemeBoundaries,
  sameMark,
  sliceRuns,
  stepAfter,
  stepBefore,
  withChildren,
} from './runs-edit.js';
export { insertLine, insertTerminal, insertText } from './insert.js';
export { paragraphBeside, splitParagraph } from './split.js';
export { deleteBackward, deleteForward } from './remove.js';
export { deleteRange } from './range.js';
export type { DocRange } from './range.js';
export { setMark, setParagraphAttr, toggleMark } from './marks.js';
export { unwrapItem } from './list.js';
