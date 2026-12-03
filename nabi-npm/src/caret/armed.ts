import { type ElementNode } from '../schema/index.js';
import { sameMark } from '../doc/index.js';

export interface ArmedState {
  arm(mark: ElementNode): void;
  escape(w: string): void;
  clear(): void;
  takeForInsert(base: readonly ElementNode[]): readonly ElementNode[];
  isArmed(w: string): boolean;
  isEmpty(): boolean;
  peek(): { readonly plus: readonly ElementNode[]; readonly minus: readonly string[] };
}

export function makeArmed(onChange?: () => void): ArmedState {
  let plus: ElementNode[] = [];
  let minus: string[] = [];

  const notify = (): void => {
    onChange?.();
  };

  return {
    arm(mark) {
      const at = plus.findIndex((m) => m.w === mark.w);
      if (at >= 0 && sameMark(plus[at] as ElementNode, mark)) {
        plus = plus.filter((_, i) => i !== at);
      } else if (at >= 0) {
        plus = plus.map((m, i) => (i === at ? mark : m));
      } else {
        plus = [...plus, mark];
      }
      minus = minus.filter((w) => w !== mark.w);
      notify();
    },
    escape(w) {
      if (!minus.includes(w)) minus = [...minus, w];
      plus = plus.filter((m) => m.w !== w);
      notify();
    },
    clear() {
      if (plus.length === 0 && minus.length === 0) return;
      plus = [];
      minus = [];
      notify();
    },
    takeForInsert(base) {
      const stripped = base.filter((m) => !minus.includes(m.w));
      const replaced = stripped.filter((m) => !plus.some((armed) => armed.w === m.w));
      const result = [...replaced, ...plus];
      if (plus.length > 0 || minus.length > 0) {
        plus = [];
        minus = [];
        notify();
      }
      return result;
    },
    isArmed(w) {
      return plus.some((m) => m.w === w);
    },
    isEmpty() {
      return plus.length === 0 && minus.length === 0;
    },
    peek() {
      return { plus: [...plus], minus: [...minus] };
    },
  };
}
