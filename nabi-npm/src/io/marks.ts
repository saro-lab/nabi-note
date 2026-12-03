import { NABI_FILE_EXTENSION } from './file.js';

export const NHTML_FILE_EXTENSION = '.nhtml';

export const HTML_LABEL = 'HTML';
export const MARKDOWN_LABEL = 'MARKDOWN';
export const TEXT_LABEL = 'TEXT';
export const NABI_LABEL = 'NABI';

export const MARK_STROKE = 1.4;

export const HTML_ICON =
  '<path d="M5.8 4.6 2.4 8l3.4 3.4"/><path d="M10.2 4.6 13.6 8l-3.4 3.4"/><path d="M9.3 3.4 6.7 12.6"/>';

export const MARKDOWN_ICON = '<path d="M2.2 12V4l2.5 3.6L7.2 4v8"/>' + '<path d="M9.3 12V4h1.7a2.7 4 0 0 1 0 8Z"/>';

export const TEXT_ICON =
  '<path d="M2.6 3.9h10.8"/><path d="M2.6 6.6h10.8"/>' + '<path d="M2.6 9.3h8.2"/><path d="M2.6 12h5.4"/>';

export const NABI_MARK =
  '<g transform="translate(1 1.7) scale(.44)" fill="currentColor" stroke="currentColor"' +
  ' stroke-width="1.8" stroke-linejoin="round">' +
  '<g transform="rotate(-8 16 16)">' +
  '<path d="M14.1 13.2 7.4 16.2 6.3 22.8 10.8 27.4 14.1 22.8z" opacity="0.82"/>' +
  '<path d="M17.9 13.2 24.6 16.2 25.7 22.8 21.2 27.4 17.9 22.8z" opacity="0.5"/>' +
  '<path d="M14.1 6.8 3 1.4 1.9 7.8 6.6 13.2 14.1 17.4z" opacity="1"/>' +
  '<path d="M17.9 6.8 29 1.4 30.1 7.8 25.4 13.2 17.9 17.4z" opacity="0.64"/>' +
  '</g></g>';

export function saveMark(extension: string): string {
  switch (extension.toLowerCase()) {
    case NABI_FILE_EXTENSION:
      return NABI_MARK;
    case NHTML_FILE_EXTENSION:
    case '.html':
      return HTML_ICON;
    case '.md':
      return MARKDOWN_ICON;
    default:
      return '';
  }
}

export const NABI_ICON =
  '<path d="M8 4.2v7.6"/>' +
  '<path d="M8 6C6.4 3.3 2.9 2.9 2.2 4.8c-.7 1.9.6 4.5 3 6 1.4.9 2.5 1 2.8.4"/>' +
  '<path d="M8 6c1.6-2.7 5.1-3.1 5.8-1.2.7 1.9-.6 4.5-3 6-1.4.9-2.5 1-2.8.4"/>';
