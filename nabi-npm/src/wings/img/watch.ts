import type { Attach } from '../../wing/index.js';

export const BROKEN_ATTR = 'data-nabi-broken';

export const imageAttach: Attach = ({ root }) => {
  const sync = (event: Event): void => {
    const target = event.target as Element | null;
    if (!target || target.tagName !== 'IMG') return;
    if (event.type === 'error') target.setAttribute(BROKEN_ATTR, '');
    else target.removeAttribute(BROKEN_ATTR);
  };
  root.addEventListener('error', sync, true);
  root.addEventListener('load', sync, true);

  return () => {
    root.removeEventListener('error', sync, true);
    root.removeEventListener('load', sync, true);
  };
};
