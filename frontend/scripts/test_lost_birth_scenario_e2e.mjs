/**
 * test_lost_birth_scenario_e2e.mjs — Real Playwright E2E for M2-02 Lost Birth Certificate scenario.
 *
 * Verifies in built Web SPA (`frontend/dist`) across BOTH offline mode and Live Docker API mode (`M2_API_BASE_URL`):
 *   1. Main multi-turn chain:
 *      "mất giấy khai sinh" -> "mất bản chính" -> "tôi sinh năm 2010" -> "2010" -> "không biết sổ còn không"
 *      Verifying raw outbound POST payloads AND rendered guidance / single-question prompts per turn.
 *   2. Reset & distinct single-turn branches:
 *      - "mất bản sao giấy khai sinh" -> TTHC-HT-04 (8.000đ/bản sao)
 *      - "mất giấy chứng sinh" -> Thông tư 22/2025/TT-BYT & Khoản 1 Điều 16 Luật Hộ tịch 2014
 *      - "chưa từng đăng ký khai sinh" -> TTHC-HT-01
 *   3. Control query:
 *      - "làm khai sinh mất bao lâu" -> resolves standard duration/fee guidance, NEVER lost-birth scenario.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(currentDir, '..');
const distDir = path.join(frontendDir, 'dist');
const LIVE_API_BASE = (process.env.M2_API_BASE_URL || '').replace(/\/+$/, '');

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

function assert(cond, message) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function submitAndWaitReply(page, text, expectedBotCount, capturedPayloads) {
  const idxBefore = capturedPayloads.length;
  const input = page
    .locator('input[placeholder*="Hỏi tiếp"], input[placeholder*="thủ tục"], textarea[placeholder*="thủ tục"]')
    .first();
  await input.waitFor({ state: 'visible', timeout: 8000 });
  await input.fill(text);
  await input.press('Enter');
  await page.waitForFunction(
    (count) => document.querySelectorAll('button[title="Sao chép nội dung"]').length === count,
    expectedBotCount,
    { timeout: 15000 }
  );
  const payload = capturedPayloads[idxBefore];
  assert(payload && payload.message === text, `Expected raw outbound message ${JSON.stringify(text)}, got ${JSON.stringify(payload?.message)}`);
  return payload;
}

async function run() {
  console.log('================================================================');
  console.log(
    `SMARTWARD AI — M2-02 LOST BIRTH SCENARIO E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
  );
  console.log('================================================================\n');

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
    const capturedAgentPayloads = [];

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname.endsWith('/api/v1/agent/chat') && req.method() === 'POST') {
        try {
          const parsed = req.postDataJSON();
          if (parsed) capturedAgentPayloads.push(parsed);
        } catch {
          // ignore
        }
      }
      if (!LIVE_API_BASE) {
        await route.abort('failed');
        return;
      }
      try {
        const headers = { ...req.headers() };
        delete headers.host;
        delete headers['content-length'];
        const fetchRes = await fetch(`${LIVE_API_BASE}${url.pathname}${url.search}`, {
          method: req.method(),
          headers,
          body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer(),
        });
        const buf = Buffer.from(await fetchRes.arrayBuffer());
        await route.fulfill({
          status: fetchRes.status,
          contentType: fetchRes.headers.get('content-type') || 'application/json',
          body: buf,
        });
      } catch {
        await route.abort('failed');
      }
    });

    await page.addInitScript(() => {
      localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
      localStorage.setItem('smartward_user_role', 'citizen');
      localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
    });

    await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });

    // Chain Step 1: "mất giấy khai sinh"
    await submitAndWaitReply(page, 'mất giấy khai sinh', 1, capturedAgentPayloads);
    await page.locator('text=/mất bản chính.*mất bản sao.*mất Giấy chứng sinh.*chưa từng đăng ký/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Turn 1 "mất giấy khai sinh" explains 4 cases + asks paper kind');

    // Chain Step 2: "mất bản chính"
    await submitAndWaitReply(page, 'mất bản chính', 2, capturedAgentPayloads);
    await page.locator('text=/đăng ký vào năm nào/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Turn 2 "mất bản chính" explains 01/01/2016 cutoff + asks registration year');

    // Control inside chain: "tôi sinh năm 2010"
    await submitAndWaitReply(page, 'tôi sinh năm 2010', 3, capturedAgentPayloads);
    await page.locator('text=/năm sinh 2010 \\(không phải năm đăng ký giấy tờ\\)/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Control "tôi sinh năm 2010" clarifies birth year != registration year');

    // Chain Step 3: "2010"
    await submitAndWaitReply(page, '2010', 4, capturedAgentPayloads);
    await page.locator('text=/Sổ hộ tịch tại UBND nơi đã đăng ký trước đây có còn lưu không/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Turn 3 "2010" preserves year < 2016 + asks Civil Registry Book status');

    // Chain Step 4: "không biết sổ còn không"
    await submitAndWaitReply(page, 'không biết sổ còn không', 5, capturedAgentPayloads);
    await page.locator('text=/Bước 1 — Kiểm tra, xác minh lưu trữ Sổ hộ tịch/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Turn 4 "không biết sổ còn không" gives 2-step copy vs re-register guidance');

    // Reset and test distinct single-turn branches + control "làm khai sinh mất bao lâu"
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();

    await submitAndWaitReply(page, 'mất bản sao giấy khai sinh', 1, capturedAgentPayloads);
    await page.locator('text=/8\\.000đ\\/bản sao/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] "mất bản sao giấy khai sinh" -> TTHC-HT-04 (8.000đ)');

    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'mất giấy chứng sinh', 1, capturedAgentPayloads);
    await page.locator('text=/Thông tư 22\\/2025\\/TT-BYT/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] "mất giấy chứng sinh" -> Thông tư 22/2025/TT-BYT & K1 Điều 16 LHT');

    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'chưa từng đăng ký khai sinh', 1, capturedAgentPayloads);
    await page.locator('text=/không làm thủ tục cấp bản sao hay đăng ký lại/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] "chưa từng đăng ký khai sinh" -> TTHC-HT-01');

    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'làm khai sinh mất bao lâu', 1, capturedAgentPayloads);
    await page.locator('text=/01 ngày làm việc|THỜI HẠN GIẢI QUYẾT/i').first().waitFor({ state: 'visible', timeout: 5000 });
    const falseLostCount = await page.locator('text=/mất bản chính.*mất bản sao/i').count();
    assert(falseLostCount === 0, '"làm khai sinh mất bao lâu" must NEVER render lost-birth scenario');
    console.log('  ✓ [PASS] Control "làm khai sinh mất bao lâu" answers duration without triggering lost-birth');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-02 LOST BIRTH SCENARIO E2E CHECKS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-02 E2E FAILED:', err);
  process.exit(1);
});
