import type { Toast } from './toast.js';

export interface ChooseOption {
  readonly label: string;
  readonly icon?: string;
}

export interface Ask {
  message(text: string): void;
  confirm(text: string): boolean | Promise<boolean>;
  choose?(question: string, options: readonly ChooseOption[]): number | Promise<number>;
}

export type Choose = NonNullable<Ask['choose']>;

export const silentAsk: Ask = {
  message() {},
  confirm() {
    return false;
  },
  choose() {
    return 0;
  },
};

export function toastAsk(toast: Toast): Ask {
  return {
    message(text) {
      toast('info', text);
    },
    confirm() {
      return false;
    },
  };
}
