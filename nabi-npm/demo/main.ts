import { demoWings, standEditor, type EditorHosts, type StoodEditor } from './editor.js';
import { SAMPLE } from './sample.js';
import { createLocale, type Wing } from '../src/index.js';

const el = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`demo: #${id} is missing`);
  return found as T;
};

const LOCALES: readonly (readonly [string, string])[] = [
  ['en', 'English'],
  ['zh', '中文'],
  ['hi', 'हिन्दी'],
  ['es', 'Español'],
  ['ar', 'العربية'],
  ['fr', 'Français'],
  ['bn', 'বাংলা'],
  ['pt', 'Português'],
  ['ru', 'Русский'],
  ['id', 'Indonesia'],
  ['ur', 'اردو'],
  ['de', 'Deutsch'],
  ['ja', '日本語'],
  ['fa', 'فارسی'],
  ['mr', 'मराठी'],
  ['vi', 'Tiếng Việt'],
  ['te', 'తెలుగు'],
  ['ha', 'Hausa'],
  ['tr', 'Türkçe'],
  ['sw', 'Kiswahili'],
  ['ta', 'தமிழ்'],
  ['ko', '한국어'],
  ['th', 'ไทย'],
  ['it', 'Italiano'],
];

const SHUFFLED = ((list: readonly (readonly [string, string])[]) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = out[i] as readonly [string, string];
    const b = out[j] as readonly [string, string];
    out[i] = b;
    out[j] = a;
  }
  return out;
})(LOCALES);


const hosts: EditorHosts = {
  root: el('app'),
  chrome: el('chrome'),
  toolbar: el('toolbar'),
  context: el('context'),
  tools: el('tools'),
  content: el('content'),
};

const sandboxHosts: EditorHosts = {
  root: el('app2'),
  chrome: el('chrome2'),
  toolbar: el('toolbar2'),
  context: el('context2'),
  tools: el('tools2'),
  content: el('content2'),
};

const output = el<HTMLTextAreaElement>('output');
const raw = el<HTMLTextAreaElement>('raw');
const htmlArea = el<HTMLTextAreaElement>('html');
const jsonArea = el<HTMLTextAreaElement>('json');
const htmlDirtyEl = el('html-dirty');
const jsonDirtyEl = el('json-dirty');
const chips = el('locales');
const wingList = el('wing-list');
const wingCount = el('wing-count');
const statusChars = el('status-chars');
const statusEmpty = el('status-empty');
const statusMarks = el('status-marks');
const undoButton = el<HTMLButtonElement>('undo');
const redoButton = el<HTMLButtonElement>('redo');

let locale = 'en';
const editorLocale = createLocale(locale);
const picked = new Map<string, boolean>();
let editor: StoodEditor | null = null;
let sandbox: StoodEditor | null = null;
let htmlDirty = false;
let jsonDirty = false;


function textOf(nodes: readonly unknown[]): string {
  let out = '';
  for (const node of nodes) {
    if (typeof node === 'string') out += node;
    else if (node && typeof node === 'object') out += textOf((node as { ch?: unknown[] }).ch ?? []);
  }
  return out;
}

const refresh = (): void => {
  if (!editor) return;
  const html = editor.nabi.getHtml();
  output.value = html;
  raw.value = editor.nabi.getEditorHtml().replace(/ data-key="[^"]*"/g, '');
  if (!htmlDirty) htmlArea.value = html;
  if (!jsonDirty) jsonArea.value = JSON.stringify(editor.nabi.getJson());
  htmlDirtyEl.classList.toggle('on', htmlDirty);
  jsonDirtyEl.classList.toggle('on', jsonDirty);

  const text = textOf(editor.nabi.getJson());
  statusChars.textContent = `${text.length} chars`;
  statusEmpty.textContent = text.trim() === '' ? 'empty' : 'filled';

  const on = editor.toolbar.buttons
    .filter((button) => button.el.getAttribute('aria-pressed') === 'true')
    .map((button) => button.el.getAttribute('aria-label') ?? button.w);
  statusMarks.textContent = on.length > 0 ? `Here: ${on.join(', ')}` : 'No formatting here';
  statusMarks.classList.toggle('is-active', on.length > 0);
};


function pickedWings(): readonly Wing[] {
  return demoWings.filter((wing) => picked.get(wing.w) !== false);
}

function stand(doc: unknown, html?: string): void {
  editor?.unmount();
  hosts.content.innerHTML = '';
  document.documentElement.lang = locale;
  editor = standEditor(hosts, {
    doc,
    locale: editorLocale,
    wings: pickedWings(),
    ...(stickyKeyboard.checked ? {} : { keyboardInset: false }),
  });
  if (html !== undefined) editor.nabi.setHtml(html);
  editor.nabi.onChange(refresh);
  standSandbox();
  renderWings();
  applySticky();
  refresh();
  Object.assign(globalThis, { nabi: editor.nabi, registry: editor.registry, surface: editor.surface });
}

function standSandbox(): void {
  const kept = sandbox ? sandbox.nabi.getHtml() : '';
  sandbox?.unmount();
  sandboxHosts.content.innerHTML = '';
  sandbox = standEditor(sandboxHosts, { locale: editorLocale, wings: pickedWings(), bare: true });
  if (kept !== '') sandbox.nabi.setHtml(kept);
}

function remount(): void {
  if (!editor) return;
  stand(undefined, editor.nabi.getHtml());
}


function renderLocales(): void {
  chips.replaceChildren();
  for (const [value, name] of SHUFFLED) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = value === locale ? 'chip is-on' : 'chip';
    chip.textContent = name;
    chip.lang = value;
    chip.title = value;
    chip.setAttribute('aria-pressed', String(value === locale));
    chip.addEventListener('mousedown', (event) => event.preventDefault());
    chip.addEventListener('click', () => {
      locale = value;
      editorLocale.setLocale(value);
      document.documentElement.lang = value;
      renderLocales();
      renderWings();
      refresh();
    });
    chips.append(chip);
  }
}


function renderWings(): void {
  const list = demoWings.filter((wing) => wing.button);
  wingList.replaceChildren();
  wingCount.textContent = `${list.filter((wing) => picked.get(wing.w) !== false).length}/${list.length}`;

  for (const wing of list) {
    const on = picked.get(wing.w) !== false;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = on ? 'chip is-on' : 'chip';
    chip.title = wing.w;
    chip.setAttribute('aria-pressed', String(on));

    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.setAttribute('aria-hidden', 'true');
    const label = editor?.toolbar.buttons.find((button) => button.w === wing.w)?.el.getAttribute('aria-label');
    chip.append(mark, label ?? wing.w);

    chip.addEventListener('click', () => {
      picked.set(wing.w, !on);
      remount();
    });
    wingList.append(chip);
  }
}

el('wings-all').addEventListener('click', () => {
  picked.clear();
  remount();
});
el('wings-none').addEventListener('click', () => {
  for (const wing of demoWings) if (wing.button) picked.set(wing.w, false);
  remount();
});

el('toast-info').addEventListener('click', () => window.alert('Saved.'));
el('toast-warn').addEventListener('click', () => window.alert('Line breaks survive:\nthis is the second line.'));
el('toast-error').addEventListener('click', () => window.alert('The upload could not be completed. Please try again.'));


const themeButton = el<HTMLButtonElement>('theme');
const THEME_KEY = 'nabi-demo-theme';

function setTheme(dark: boolean): void {
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
  themeButton.textContent = dark ? '🌙' : '☀️';
  themeButton.title = dark ? 'Theme: dark' : 'Theme: light';
  localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
}

const saved = localStorage.getItem(THEME_KEY);
setTheme(saved !== null ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
themeButton.addEventListener('click', () => setTheme(!document.documentElement.classList.contains('dark')));


for (const button of [undoButton, redoButton]) {
  button.addEventListener('mousedown', (event) => event.preventDefault());
}
undoButton.addEventListener('click', () => editor?.nabi.undo());
redoButton.addEventListener('click', () => editor?.nabi.redo());


htmlArea.addEventListener('input', () => {
  htmlDirty = true;
  refresh();
});
jsonArea.addEventListener('input', () => {
  jsonDirty = true;
  refresh();
});

el('html-apply').addEventListener('click', () => {
  editor?.nabi.setHtml(htmlArea.value);
  htmlDirty = false;
  refresh();
});
el('html-reset').addEventListener('click', () => {
  htmlDirty = false;
  refresh();
});
el('json-apply').addEventListener('click', () => {
  try {
    editor?.nabi.setJson(JSON.parse(jsonArea.value));
  } catch {
    return;
  }
  jsonDirty = false;
  refresh();
});
el('json-reset').addEventListener('click', () => {
  jsonDirty = false;
  refresh();
});


const stickyOn = el<HTMLInputElement>('sticky-on');
const stickyKeyboard = el<HTMLInputElement>('sticky-keyboard');
const stickyTop = el<HTMLInputElement>('sticky-top');
const stickyUnit = el<HTMLSelectElement>('sticky-unit');

function applySticky(): void {
  hosts.chrome.classList.toggle('nabi-toolbar', stickyOn.checked);
  const top = Math.max(0, Number(stickyTop.value) || 0);
  hosts.root.style.setProperty('--nabi-sticky-top', `${top}${stickyUnit.value}`);
}

for (const control of [stickyOn, stickyTop, stickyUnit]) {
  control.addEventListener('change', applySticky);
}
stickyTop.addEventListener('input', applySticky);
stickyKeyboard.addEventListener('change', () => remount());


const ZOOM_MIN = 80;
const ZOOM_MAX = 300;
const ZOOM_STEP = 10;
const ZOOM_BASE_PX = 16;

const zoomRange = el<HTMLInputElement>('zoom');
const zoomLabel = el<HTMLButtonElement>('zoom-reset');

const showZoom = (percent: number): void => {
  zoomLabel.textContent = `${percent}%`;
};

function applyZoom(percent: number): void {
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, percent));
  zoomRange.value = String(clamped);
  showZoom(clamped);
  document.documentElement.style.fontSize = `${(ZOOM_BASE_PX * clamped) / 100}px`;
}

zoomRange.addEventListener('input', () => showZoom(Number(zoomRange.value)));
zoomRange.addEventListener('change', () => applyZoom(Number(zoomRange.value)));
zoomLabel.addEventListener('click', () => applyZoom(100));
el('zoom-out').addEventListener('click', () => applyZoom(Number(zoomRange.value) - ZOOM_STEP));
el('zoom-in').addEventListener('click', () => applyZoom(Number(zoomRange.value) + ZOOM_STEP));


renderLocales();
stand(SAMPLE);
