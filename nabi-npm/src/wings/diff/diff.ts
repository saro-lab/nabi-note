import type { Wing } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';

const DIFF_NAME: LocaleText = { ko: '변경 비교', en: 'Diff' };

const DIFF_ICON = 'diff-diff';

export const diffWing: Wing = {
  w: 'diff',
  place: 'tool',
  button: {
    group: 'file',
    icon: DIFF_ICON,
    label: DIFF_NAME,
    action: { kind: 'host' },
  },
};
