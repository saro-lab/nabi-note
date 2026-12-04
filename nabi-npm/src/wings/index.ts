import type { Wing } from '../wing/index.js';
import { $catalogWings } from './builder.js';
import { completeLocaleTree } from '../locale/complete.js';
import { DICTIONARY } from '../locale/index.js';

export {
  boldWing,
  italicWing,
  simpleMarkWings,
  strikeWing,
  subscriptWing,
  superscriptWing,
  underlineWing,
} from './marks/marks.js';
export {
  FONT_SIZES,
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
  TYPEFACES,
  fontSizeWing,
  highlightWing,
  makeFontSizeWing,
  makeHighlightWing,
  makeTextColorWing,
  makeTypefaceWing,
  textColorWing,
  typefaceWing,
  valueMarkWings,
} from './values/values.js';
export type { ValueWingOptions } from './values/values.js';
export { linkWing } from './link/link.js';
export { footnoteWing } from './footnote/footnote.js';
export { alignWing, dropCapWing, headingWing, smallParagraphWing, paragraphAttrWings } from './attrs/attrs.js';
export { bulletListWing, listWings, orderedListWing, taskListWing } from './list/list.js';
export { quoteWing } from './quote/quote.js';
export { floatWing, FLOAT_WIDTHS, makeFloatWing } from './float/float.js';
export type { FloatWingOptions } from './float/float.js';
export { detailsWing } from './details/details.js';
export { codeWing } from './code/code.js';
export { dividerWing } from './hr/hr.js';
export { diffWing } from './diff/diff.js';
export { tableWings } from './table/index.js';
export * from './extra.js';
export { wingNames, wings } from './builder.js';
export type { WingName, WingUseOptions, WingsBuilder } from './builder.js';

export const defaultWings: readonly Wing[] = $catalogWings;
completeLocaleTree(DICTIONARY);
completeLocaleTree(defaultWings);
