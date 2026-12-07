/// <reference types="vite/client" />

declare module '*.css';

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown> | unknown[]>;
    CalculatorApp?: unknown;
    __IS_PROD_HOST__?: boolean;
    gtag?: (
      command: 'js' | 'config' | 'event',
      target: string | Date,
      params?: Record<string, string | number | boolean>
    ) => void;
  }
}

export {};
