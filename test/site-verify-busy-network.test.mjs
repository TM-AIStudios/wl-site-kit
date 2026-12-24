import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bin = (name) => path.join(root, 'bin', name);
const fx = (...p) => path.join(root, 'test', 'fixtures', ...p);

import { lintSiteVerifyNavSource } from '../src/site-verify-nav-lint.mjs';
import { gotoAndWaitForReady } from '../src/site-verify-ready.mjs';

function runVerify(args, cwd = root) {
  return new Promise((resolve) => {
    const start = Date.now();
    const child = spawn(process.execPath, [bin('wl-site-verify.mjs'), ...args], {
      cwd,
      shell: false,
    });
    let stderr = '';
    let stdout = '';
    child.stderr.on('data', (d) => {
      stderr += d;
    });
    child.stdout.on('data', (d) => {
      stdout += d;
    });
    child.on('close', (code) =>
      resolve({ code, stderr, stdout, ms: Date.now() - start }),
    );
  });
}

/** @param {string} dir */
function createBusyAwareServer(dir) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname.startsWith('/api/keepalive')) {
      res.writeHead(204);
      res.end();
      return;
    }
    let reqPath = decodeURIComponent(url.pathname);
    if (reqPath.endsWith('/')) reqPath += 'index.html';
    const filePath = path.join(dir, reqPath);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(dir))) {
      res.writeHead(403);
      res.end();
      return;
    }
    try {
      const body = await fs.readFile(resolved);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
}

test('lintSiteVerifyNavSource flags networkidle', async () => {
  const bad = "await page.goto(url, { waitUntil: 'networkidle' });";
  const issues = lintSiteVerifyNavSource(bad, 'x.mjs');
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /gotoAndWaitForReady/);

  const verifySrc = await fs.readFile(
    path.join(root, 'bin', 'wl-site-verify.mjs'),
    'utf8',
  );
  assert.equal(lintSiteVerifyNavSource(verifySrc, 'wl-site-verify.mjs').length, 0);
});

test('networkidle hangs on busy-network fixture; gotoAndWaitForReady finishes quickly', async () => {
  const staticDir = fx('site-verify-busy-network', 'dist');
  const server = createBusyAwareServer(staticDir);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('no address');
  const url = `http://127.0.0.1:${addr.port}/`;

  let chromium;
  try {
    const mod = await import('playwright');
    chromium = mod.chromium ?? mod.default?.chromium;
  } catch {
    server.close();
    test.skip('playwright not installed');
    return;
  }

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const idleStart = Date.now();
    let idleError = null;
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 8_000 });
    } catch (err) {
      idleError = err;
    }
    const idleMs = Date.now() - idleStart;
    assert.ok(
      idleError || idleMs >= 7_000,
      `expected networkidle to hang or time out; ms=${idleMs} err=${idleError}`,
    );

    const readyStart = Date.now();
    await page.close();
    const page2 = await browser.newPage();
    await gotoAndWaitForReady(page2, url);
    const readyMs = Date.now() - readyStart;
    assert.ok(readyMs < 15_000, `ready wait took ${readyMs}ms`);
  } finally {
    await browser.close();
    await new Promise((res) => server.close(() => res()));
  }
});

test('wl-site-verify passes busy-network fixture in under 15s', async () => {
  let chromium;
  try {
    const mod = await import('playwright');
    chromium = mod.chromium ?? mod.default?.chromium;
  } catch {
    test.skip('playwright not installed');
    return;
  }
  if (!chromium) {
    test.skip('playwright chromium missing');
    return;
  }

  const result = await runVerify([
    '--root',
    fx('site-verify-busy-network'),
    '--dir',
    'dist',
    '--routes',
    '/',
  ]);
  assert.equal(result.code, 0, result.stderr);
  assert.ok(
    result.ms < 15_000,
    `verify should finish in <15s, took ${result.ms}ms: ${result.stderr}`,
  );
});