import type { Command } from '../../editor/index.js';
import type { Wing } from '../../wing/index.js';
import type { LocaleText } from '../../locale/index.js';

const SAVE_NAME: LocaleText = {
  ko: '저장',
  en: 'Save',
  ja: '保存',
  zh: '保存',
  de: 'Speichern',
  fr: 'Enregistrer',
  es: 'Guardar',
  pt: 'Salvar',
  ru: 'Сохранить',
  ar: 'حفظ',
  hi: 'सहेजें',
  bn: 'সংরক্ষণ করুন',
  ur: 'محفوظ کریں',
  id: 'Simpan',
};
const OPEN_NAME: LocaleText = {
  ko: '열기',
  en: 'Open',
  ja: '開く',
  zh: '打开',
  de: 'Öffnen',
  fr: 'Ouvrir',
  es: 'Abrir',
  pt: 'Abrir',
  ru: 'Открыть',
  ar: 'فتح',
  hi: 'खोलें',
  bn: 'খুলুন',
  ur: 'کھولیں',
  id: 'Buka',
};

const SAVE_ICON = 'file-save';
const OPEN_ICON = 'file-open';

export * from '../../io/file.js';

const inert: Command = () => null;

export const saveFileWing: Wing = {
  w: 'save',
  place: 'tool',
  commands: { saveFile: inert },
  button: {
    group: 'file',
    accelerator: 'mod+s',
    icon: SAVE_ICON,
    label: SAVE_NAME,
    action: { kind: 'host' },
  },
};

export const openFileWing: Wing = {
  w: 'open',
  place: 'tool',
  commands: { openFile: inert },
  button: {
    group: 'file',
    accelerator: 'mod+o',
    icon: OPEN_ICON,
    label: OPEN_NAME,
    action: { kind: 'command', command: 'openFile' },
  },
};

export const fileWings: readonly Wing[] = [saveFileWing, openFileWing];
