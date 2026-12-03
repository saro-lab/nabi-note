export {
  caretAt,
  isCollapsed,
  isObjectSelection,
  ordered,
  samePosition,
  sameSelection,
  selectObject,
  selectionExists,
  normalizeSelection,
} from './selection.js';
export type { Selection } from './selection.js';
export { marksAt } from './normalize.js';
export { docEnd, docStart, stepBackward, stepForward } from './step.js';
export { makeArmed } from './armed.js';
export type { ArmedState } from './armed.js';
