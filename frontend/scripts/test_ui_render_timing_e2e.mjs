/**
 * test_ui_render_timing_e2e.mjs — Real Playwright browser click-send -> DOM assistant bubble render timing (VERIFY-02 UI timing)
 * Measures true browser UI end-to-end latency (`uiRenderTotalMs`) vs HTTP round-trip latency against isolated `M2_API_BASE_URL` (default 18094).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(currentDir, '..');
const repoRoot = path.resolve(frontendDir, '..');
const distDir = path.join(frontendDir, 'dist');
const API_BASE = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
const VERIFY_CONTAINER = process.env.VERIFY_CONTAINER || '';
const OUT_JSON = path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify02_ui_render_timing.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const QUERIES = [
  'Thủ tục đăng ký khai sinh cần giấy tờ gì?',
  'Hôm nay thời tiết thế nào?',
  'Tôi bị mất bản chính giấy khai sinh thì có phải đăng ký lại không?',
  'Bà mình 76 tuổi không có lương hưu thì có được hưởng trợ cấp không?',
  'Đất chưa từng có sổ đỏ thì nộp hồ sơ cấp lần đầu ở đâu?',
];

function startStaticSpaServer() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`Missing built frontend bundle at ${distDir}. Run "npm run build" first.`);
  }
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    let filePath = path.join(distDir, cleanUrl === '/' ? 'index.html' : cleanUrl);
    if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function stats(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const p = (pct) => (sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.ceil((pct / 100) * sorted.length) - 1)]);
  return { count: sorted.length, minMs: sorted[0] ?? 0, p50Ms: p(50), p95Ms: p(95), maxMs: sorted[sorted.length - 1] ?? 0 };
}

async function run() {
  const isolationProof = await assertIsolatedBenchEnvironment({
    verifyContainer: VERIFY_CONTAINER,
    apiBase: API_BASE,
  });
  const { server, baseUrl } = await startStaticSpaServer();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  } catch {
    browser = await chromium.launch({ headless: true });
  }

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    const samples = [];

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      try {
        const res = await fetch(`${API_BASE}${url.pathname}${url.search}`, {
          method: req.method(),
          headers: { 'Content-Type': 'application/json' },
          body: req.method() === 'POST' ? req.postData() : undefined,
        });
        const body = await res.text();
        await route.fulfill({
          status: res.status,
          contentType: res.headers.get('content-type') || 'application/json',
          body,
        });
      } catch (err) {
        await route.abort('failed');
      }
    });

    await page.addInitScript(() => {
      localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
      localStorage.setItem('smartward_user_role', 'citizen');
      localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
    });

    await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });

    for (let i = 0; i < QUERIES.length; i++) {
      const query = QUERIES[i];
      if (i > 0) {
        const resetBtn = page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first();
        await resetBtn.click({ force: true });
        await page.waitForFunction(
          () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 0,
          null,
          { timeout: 10000 }
        );
      }

      const input = page
        .locator('input[placeholder*="Hỏi tiếp"], input[placeholder*="thủ tục"], textarea[placeholder*="thủ tục"]')
        .first();
      await input.waitFor({ state: 'visible', timeout: 8000 });
      await input.fill(query);

      const chatResPromise = page.waitForResponse(
        (res) => res.url().includes('/api/v1/agent/chat') && res.request().method() === 'POST',
        { timeout: 20000 }
      );
      const tStart = performance.now();
      await input.press('Enter');

      const chatRes = await chatResPromise;
      const tHttpDone = performance.now();
      let payload = null;
      try {
        payload = await chatRes.json();
      } catch {
        payload = null;
      }

      await page.waitForFunction(
        () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 1,
        null,
        { timeout: 15000 }
      );
      const tUiDone = performance.now();

      samples.push({
        index: i + 1,
        query,
        httpStatus: chatRes.status(),
        cached: Boolean(payload?.cached),
        renderMode: payload?.display?.renderMode || 'UNKNOWN',
        httpRoundTripMs: Math.round((tHttpDone - tStart) * 10) / 10,
        domCommitDeltaMs: Math.round((tUiDone - tHttpDone) * 10) / 10,
        uiRenderTotalMs: Math.round((tUiDone - tStart) * 10) / 10,
        backendTotalMs: payload?.totalLatencyMs ?? null,
        plannerMs: payload?.plannerLatencyMs ?? null,
        ragMs: payload?.ragLatencyMs ?? null,
        wordingMs: payload?.wordingLatencyMs ?? null,
      });
    }

    const out = {
      timestamp: new Date().toISOString(),
      apiBase: API_BASE,
      isolationProof,
      mode: 'Playwright browser click/Enter -> /api/v1/agent/chat -> assistant bubble DOM render (flag OFF)',
      sampleCount: samples.length,
      summary: {
        httpRoundTripMs: stats(samples.map((s) => s.httpRoundTripMs)),
        domCommitDeltaMs: stats(samples.map((s) => s.domCommitDeltaMs)),
        uiRenderTotalMs: stats(samples.map((s) => s.uiRenderTotalMs)),
      },
      samples,
    };

    fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
    fs.writeFileSync(OUT_JSON, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
    console.log(JSON.stringify(out, null, 2));
  } finally {
    await browser?.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
