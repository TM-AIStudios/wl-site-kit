/** @typedef {import('./shared/types.d.ts').LintIssue} LintIssue */

const NETWORKIDLE_PATTERN = /waitUntil\s*:\s*['"]networkidle['"]/;

/**
 * Flags Playwright navigation that waits for networkidle (hangs on Turnstile / long-poll).
 *
 * @param {string} source
 * @param {string} filePath
 * @returns {LintIssue[]}
 */
export function lintSiteVerifyNavSource(source, filePath) {
  if (!NETWORKIDLE_PATTERN.test(source)) return [];
  const line =
    source.split('\n').findIndex((l) => NETWORKIDLE_PATTERN.test(l)) + 1;
  return [
    {
      file: filePath,
      line: line > 0 ? line : 1,
      message:
        'Do not use waitUntil networkidle in wl-site-verify — use gotoAndWaitForReady (domcontentloaded + visible ready selectors) from src/site-verify-ready.mjs instead.',
    },
  ];
}