export type ToastLevel = 'info' | 'warn' | 'error';

export type Toast = (level: ToastLevel, message: string, ms?: number) => void;

export const TOAST_MS = 1000;

export const TOAST_MAX = 3;
