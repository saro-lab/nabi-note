import { standEditor, type EditorHosts } from './editor.js';
import { mountDiff, type DiffMount } from '../src/diff/index.js';

const el = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`diff demo: #${id} is missing`);
  return found as T;
};

const START: unknown[] = [
  { w: 'p', a: { h: 1 }, ch: ['Diff demo'] },
  { w: 'p', ch: ['이 문단을 고쳐 보세요.'] },
  { w: 'p', ch: [{ w: 'b', ch: ['굵게'] }, ' 같은 서식도 됩니다.'] },
  { w: 'p', ch: ['셋째 줄입니다.'] },
];

const hosts: EditorHosts = {
  root: el('app'),
  chrome: el('chrome'),
  toolbar: el('toolbar'),
  context: el('context'),
  content: el('content'),
};

const jsonArea = el<HTMLTextAreaElement>('json');
const baselineStatus = el('baseline-status');
const markButton = el<HTMLButtonElement>('mark-baseline');
const diffButton = el<HTMLButtonElement>('show-diff');
const diffSection = el('diff-section');
const diffRoot = el('diff-root');

const editor = standEditor(hosts, { doc: START, locale: 'en' });

let baseline: unknown = null;
let diffMount: DiffMount | null = null;

const refresh = (): void => {
  jsonArea.value = JSON.stringify(editor.nabi.getJson(), null, 1);
};
editor.nabi.onChange(refresh);
refresh();

markButton.addEventListener('click', () => {
  baseline = editor.nabi.getJson();
  baselineStatus.textContent = `대조 상태 저장됨 — ${new Date().toLocaleTimeString()}`;
});

diffButton.addEventListener('click', () => {
  if (baseline === null) {
    baselineStatus.textContent = '먼저 위 버튼으로 대조 상태를 저장하세요.';
    return;
  }
  diffSection.hidden = false;
  if (diffMount) {
    diffMount.update(baseline, editor.nabi.getJson());
  } else {
    diffMount = mountDiff({
      root: diffRoot,
      before: baseline,
      after: editor.nabi.getJson(),
      registry: editor.registry,
      allowLocalUrls: true,
      locale: 'ko',
    });
  }
  diffSection.scrollIntoView({ block: 'nearest' });
});
