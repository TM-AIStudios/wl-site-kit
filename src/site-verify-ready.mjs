/** @typedef {import('./site-verify-ready.d.ts').SiteVerifyReadyOptions} SiteVerifyReadyOptions */

/** @type {readonly string[]} */
export const DEFAULT_READY_SELECTORS = [
  '#content',
  'main',
  '[role="main"]',
  'body',
];

/** @type {readonly string[]} */
export const DEFAULT_OPTIONAL_READY_SELECTORS = ['#quote-form'];

/**
 * @param {string[] | undefined} cliReady Extra selectors from --ready (tried first).
 * @returns {string[]}
 */
export function buildReadySelectorList(cliReady) {
  const extra = cliReady?.length ? cliReady : [];
  const seen = new Set();
  const out = [];
  for (const sel of [...extra, ...DEFAULT_READY_SELECTORS]) {
    if (seen.has(sel)) continue;
    seen.add(sel);
    out.push(sel);
  }
  return out;
}

/**
 * Navigate with DOM ready, then wait for a visible “page is ready” landmark.
 * Does not use networkidle (Turnstile and long-polling never go idle).
 *
 * @param {import('playwright').Page} page
 * @param {string} url
 * @param {SiteVerifyReadyOptions} [options]
 * @returns {Promise<import('playwright').Response | null>}
 */
export async function gotoAndWaitForReady(page, url, options = {}) {
  const readySelectors = options.readySelectors ?? DEFAULT_READY_SELECTORS;
  const optionalReadySelectors =
    options.optionalReadySelectors ?? DEFAULT_OPTIONAL_READY_SELECTORS;
  const gotoTimeout = options.gotoTimeoutMs ?? 30_000;
  const readyTimeout = options.readyTimeoutMs ?? 10_000;
  const optionalTimeout = options.optionalReadyTimeoutMs ?? 5_000;

  const response = await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: gotoTimeout,
  });

  const readyChain = readySelectors.join(', ');
  try {
    await page
      .locator(readyChain)
      .first()
      .waitFor({ state: 'visible', timeout: readyTimeout });
  } catch {
    throw new Error(
      `wl-site-verify: page did not become ready — none of [${readySelectors.join(', ')}] became visible within ${readyTimeout}ms. Fix: add a visible landmark or pass --ready <selector>.`,
    );
  }

  for (const selector of optionalReadySelectors) {
    const loc = page.locator(selector);
    const n = await loc.count();
    if (n === 0) continue;
    await loc
      .first()
      .waitFor({ state: 'visible', timeout: optionalTimeout });
  }

  return response;
}