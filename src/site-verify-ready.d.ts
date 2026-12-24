import type { Page, Response } from 'playwright';

export type SiteVerifyReadyOptions = {
  /** Selectors tried in order until one is visible (prepended by CLI --ready). */
  readySelectors?: string[];
  /** When present in the DOM, must become visible before continuing. */
  optionalReadySelectors?: string[];
  gotoTimeoutMs?: number;
  readyTimeoutMs?: number;
  optionalReadyTimeoutMs?: number;
};

export declare const DEFAULT_READY_SELECTORS: readonly string[];
export declare const DEFAULT_OPTIONAL_READY_SELECTORS: readonly string[];

export declare function buildReadySelectorList(
  cliReady?: string[],
): string[];

export declare function gotoAndWaitForReady(
  page: Page,
  url: string,
  options?: SiteVerifyReadyOptions,
): Promise<Response | null>;