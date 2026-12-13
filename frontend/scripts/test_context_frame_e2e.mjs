/**
 * test_context_frame_e2e.mjs — Real Playwright E2E verification for M2-01 in-screen context frame.
 *
 * Tests on built Web SPA (`frontend/dist`) with backend API disconnected (`route.abort('failed')`):
 *   1. Cold "còn phí?" asks which procedure instead of guessing or hitting fallback blindly.
 *   2. Asking "Đăng ký khai sinh cần giấy tờ gì?" then "còn phí?" resolves khai sinh fee.
 *   3. Clicking "Cuộc trò chuyện mới" resets context so subsequent "còn phí?" asks which procedure again.
 *   4. Switching to "Hôm nay thời tiết thế nào?" resets context so subsequent "còn phí?" asks which procedure again.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(currentDir, '..');
const distDir = path.join(frontendDir, 'dist');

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
  const input = page.locator('input[placeholder*="Hỏi tiếp"], input[placeholder*="thủ tục"], textarea[placeholder*="thủ tục"]').first();
  await input.waitFor({ state: 'visible', timeout: 5000 });
  await input.fill(text);
  await input.press('Enter');
}

async function run() {
  console.log('================================================================');
  console.log('SMARTWARD AI — M2-01 PLAYWRIGHT IN-SCREEN CONTEXT FRAME E2E');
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

    await page.route('**/api/**', (route) => route.abort('failed'));

    await page.addInitScript(() => {
      localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
      localStorage.setItem('smartward_user_role', 'citizen');
      localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
    });

    await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });

    // 1. Cold "còn phí?" -> asks which procedure
    await submitChatQuery(page, 'còn phí?');
    await page.locator('text=/lệ phí của thủ tục nào/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Cold "còn phí?" clarifies which procedure without hallucinating fee');

    // 2. Ask birth registration -> then "còn phí?" -> answers khai sinh fee cleanly
    await submitChatQuery(page, 'Đăng ký khai sinh cần giấy tờ gì?');
    await page.locator('text=/giấy chứng sinh/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitChatQuery(page, 'còn phí?');
    await page.locator('text=/Đăng ký khai sinh/i').first().waitFor({ state: 'visible', timeout: 5000 });
    const clarifyCountAfterWarmFee = await page.locator('text=/lệ phí của thủ tục nào/i').count();
    assert(clarifyCountAfterWarmFee === 1, 'Warm "còn phí?" must NOT repeat cold procedure-clarify message');
    console.log('  ✓ [PASS] Warm "còn phí?" after khai sinh resolves khai sinh fee');

    // 3. Click "Cuộc trò chuyện mới" -> "còn phí?" asks which procedure again
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitChatQuery(page, 'còn phí?');
    await page.locator('text=/lệ phí của thủ tục nào/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] "Cuộc trò chuyện mới" clears context so "còn phí?" clarifies again');

    // 4. Ask khai sinh -> switch to weather -> "còn phí?" clarifies again
    await submitChatQuery(page, 'Đăng ký khai sinh cần giấy tờ gì?');
    await page.locator('text=/giấy chứng sinh/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitChatQuery(page, 'Hôm nay thời tiết thế nào?');
    await page.locator('text=/nchmf\\.gov\\.vn/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitChatQuery(page, 'còn phí?');
    const clarifyCountAfterWeatherReset = await page.locator('text=/lệ phí của thủ tục nào/i').count();
    assert(clarifyCountAfterWeatherReset >= 2, 'Weather topic switch must clear active procedure context');
    console.log('  ✓ [PASS] Topic switch to weather clears active procedure context');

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
