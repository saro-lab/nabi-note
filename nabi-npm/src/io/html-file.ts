export interface HtmlFileOptions {
  readonly title: string;
  readonly sheets: readonly string[];
  readonly body: string;
  readonly lang?: string;
  readonly dir?: 'ltr' | 'rtl';
}

const escapeText = (raw: string): string => raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const escapeAttr = (raw: string): string => escapeText(raw).replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

const guardSheet = (sheet: string): string => sheet.replace(/<\/(style)/gi, '<\\/$1');

export function writeHtmlFile(options: HtmlFileOptions): string {
  const attrs = [
    typeof options.lang === 'string' && LANGUAGE_TAG.test(options.lang) ? ` lang="${escapeAttr(options.lang)}"` : '',
    options.dir === 'ltr' || options.dir === 'rtl' ? ` dir="${options.dir}"` : '',
  ].join('');
  const style = options.sheets.map(guardSheet).join('\n');
  return [
    '<!doctype html>',
    `<html${attrs}>`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeText(options.title)}</title>`,
    '<style>',
    style,
    '</style>',
    '</head>',
    '<body>',
    '<div class="nabi-content">',
    options.body,
    '</div>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
