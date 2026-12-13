/**
 * test_context_frame_e2e.mjs — Real Playwright E2E verification for M2-01 in-screen context frame.
 *
 * Supports two modes:
 *   - Offline/aborted mode (default): aborts /api/** while inspecting outbound POST payloads.
 *   - Live Docker API mode (`M2_API_BASE_URL=http://127.0.0.1:18094`): proxies /api/** to the live backend
 *     and injects optional delay for testing the in-flight "Cuộc trò chuyện mới" reset race condition.
 *
 * Scenarios verified:
 *   1. Cold "còn phí?" sends raw `message === "còn phí?"` with `history.length === 0` and clarifies which procedure.
 *   2. Warm "còn phí?" after "Đăng ký khai sinh cần giấy tờ gì?" sends raw `message === "còn phí?"` with
 *      `history` carrying `TTHC-HT-01` and opens Khai sinh fee details cleanly.
 *   3. Clicking "Cuộc trò chuyện mới" while an API response is delayed/in-flight discards the stale reply,
 *      keeps chat reset, and forces subsequent "còn phí?" to send `history.length === 0` and clarify again.
 *   4. Switching to "Hôm nay thời tiết thế nào?" clears active topic so subsequent "còn phí?" sends
 *      `history.length === 0` and clarifies again.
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

async function submitChatQuery(page, text) {
  const input = page
    .locator('input[placeholder*="Hỏi tiếp"], input[placeholder*="thủ tục"], textarea[placeholder*="thủ tục"]')
    .first();
  await input.waitFor({ state: 'visible', timeout: 8000 });
  await input.fill(text);
  await input.press('Enter');
}

async function run() {
  console.log('================================================================');
  console.log(
    `SMARTWARD AI — M2-01 PLAYWRIGHT CONTEXT FRAME E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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
    let delayNextMarriageMs = 0;

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const apiPath = url.pathname + url.search;

      if (url.pathname.endsWith('/api/v1/agent/chat') && req.method() === 'POST') {
        let parsedBody = null;
        try {
          parsedBody = req.postDataJSON();
        } catch {
          parsedBody = null;
        }
        if (parsedBody) {
          capturedAgentPayloads.push(parsedBody);
        }

        if (delayNextMarriageMs > 0 && typeof parsedBody?.message === 'string' && parsedBody.message.includes('kết hôn')) {
          const waitMs = delayNextMarriageMs;
          delayNextMarriageMs = 0;
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          if (!LIVE_API_BASE) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer: 'Hướng dẫn Thủ tục đăng ký kết hôn tại UBND phường.',
                abstained: false,
                needsClarification: false,
                hitlQueued: false,
                maxSimilarity: 0.91,
                appliedThreshold: 0.78,
                resolvedProcedureCode: 'TTHC-HT-02',
                citations: [{ procedureCode: 'TTHC-HT-02', procedureName: 'Đăng ký kết hôn' }],
                cached: false,
                responseTimeMs: waitMs,
              }),
            });
            return;
          }
        }
      }

      if (!LIVE_API_BASE) {
        await route.abort('failed');
        return;
      }

      const targetUrl = `${LIVE_API_BASE}${apiPath}`;
      try {
        const headers = { ...req.headers() };
        delete headers.host;
        delete headers['content-length'];
        const fetchRes = await fetch(targetUrl, {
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

    // 1. Cold "còn phí?" -> raw query untouched + empty history + asks which procedure
    const idxBeforeCold = capturedAgentPayloads.length;
    await submitChatQuery(page, 'còn phí?');
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 1,
      null,
      { timeout: 15000 }
    );
    await page.locator('text=/lệ phí của thủ tục nào/i').first().waitFor({ state: 'visible', timeout: 5000 });
    const coldPayload = capturedAgentPayloads[idxBeforeCold];
    assert(coldPayload, 'Expected /api/v1/agent/chat POST payload for cold "còn phí?"');
    assert(coldPayload.message === 'còn phí?', `Expected raw message "còn phí?", got ${JSON.stringify(coldPayload.message)}`);
    assert(
      !Array.isArray(coldPayload.history) || coldPayload.history.length === 0,
      `Expected empty history for cold "còn phí?", got ${JSON.stringify(coldPayload.history)}`
    );
    console.log('  ✓ [PASS] Cold "còn phí?" sent raw payload & empty history, asked which procedure');

    // 2. Ask birth registration -> then warm "còn phí?" -> raw payload + history carries TTHC-HT-01 + fee resolved
    await submitChatQuery(page, 'Đăng ký khai sinh cần giấy tờ gì?');
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 2,
      null,
      { timeout: 15000 }
    );
    await page.locator('text=/giấy chứng sinh/i').first().waitFor({ state: 'visible', timeout: 5000 });

    const idxBeforeWarm = capturedAgentPayloads.length;
    await submitChatQuery(page, 'còn phí?');
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 3,
      null,
      { timeout: 15000 }
    );
    const warmPayload = capturedAgentPayloads[idxBeforeWarm];
    assert(warmPayload, 'Expected POST payload for warm "còn phí?"');
    assert(warmPayload.message === 'còn phí?', `Expected raw warm message "còn phí?", got ${JSON.stringify(warmPayload.message)}`);
    const hasBirthCode =
      Array.isArray(warmPayload.history) &&
      warmPayload.history.some((h) => h && h.procedureCode === 'TTHC-HT-01');
    assert(hasBirthCode, `Expected warm history to carry procedureCode TTHC-HT-01, got ${JSON.stringify(warmPayload.history)}`);
    const clarifyCountAfterWarmFee = await page.locator('text=/lệ phí của thủ tục nào/i').count();
    assert(clarifyCountAfterWarmFee === 1, 'Warm "còn phí?" must NOT repeat cold procedure-clarify message');
    if (LIVE_API_BASE) {
      await page.locator('text=/THỜI HẠN GIẢI QUYẾT & LỆ PHÍ|Miễn lệ phí/i').first().waitFor({ state: 'visible', timeout: 5000 });
    }
    console.log('  ✓ [PASS] Warm "còn phí?" sent raw query + history TTHC-HT-01 and resolved khai sinh fee');

    // 3. Click "Cuộc trò chuyện mới" while request is IN-FLIGHT -> discards late reply and keeps context empty
    delayNextMarriageMs = 1200;
    await submitChatQuery(page, 'Đăng ký kết hôn cần giấy tờ gì?');
    await page.locator('text=/Đăng ký kết hôn cần giấy tờ gì\\?/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await page.waitForTimeout(1600);
    const botCountRightAfterReset = await page.locator('button[title="Sao chép nội dung"]').count();
    assert(botCountRightAfterReset === 0, `Expected 0 bot replies after in-flight reset, got ${botCountRightAfterReset}`);

    const idxAfterReset = capturedAgentPayloads.length;
    await submitChatQuery(page, 'còn phí?');
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 1,
      null,
      { timeout: 15000 }
    );
    await page.locator('text=/lệ phí của thủ tục nào/i').first().waitFor({ state: 'visible', timeout: 5000 });
    const afterResetPayload = capturedAgentPayloads[idxAfterReset];
    assert(afterResetPayload?.message === 'còn phí?', 'Expected raw "còn phí?" after reset');
    assert(
      !Array.isArray(afterResetPayload?.history) || afterResetPayload.history.length === 0,
      `Expected history reset after clicking New Chat, got ${JSON.stringify(afterResetPayload?.history)}`
    );
    console.log('  ✓ [PASS] In-flight "Cuộc trò chuyện mới" discards stale response and clears context');

    // 4. Ask khai sinh -> switch to weather -> "còn phí?" sends empty history and clarifies again
    await submitChatQuery(page, 'Đăng ký khai sinh cần giấy tờ gì?');
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 2,
      null,
      { timeout: 15000 }
    );
    await submitChatQuery(page, 'Hôm nay thời tiết thế nào?');
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 3,
      null,
      { timeout: 15000 }
    );
    await page.locator('text=/nchmf\\.gov\\.vn/i').first().waitFor({ state: 'visible', timeout: 5000 });

    const idxAfterWeather = capturedAgentPayloads.length;
    await submitChatQuery(page, 'còn phí?');
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 4,
      null,
      { timeout: 15000 }
    );
    const afterWeatherPayload = capturedAgentPayloads[idxAfterWeather];
    assert(afterWeatherPayload?.message === 'còn phí?', 'Expected raw "còn phí?" after weather switch');
    assert(
      !Array.isArray(afterWeatherPayload?.history) || afterWeatherPayload.history.length === 0,
      `Expected empty history after weather topic switch, got ${JSON.stringify(afterWeatherPayload?.history)}`
    );
    await page.waitForFunction(
      () => document.body.innerText.match(/lệ phí của thủ tục nào/gi)?.length >= 2,
      null,
      { timeout: 5000 }
    );
    console.log('  ✓ [PASS] Topic switch to weather clears active procedure context and history');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-01 CONTEXT FRAME E2E CHECKS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-01 E2E FAILED:', err);
  process.exit(1);
});
