/**
 * test_weather_local_e2e.mjs — Real Playwright E2E check for local Web weather path (M1-02).
 *
 * Verifies against the built SPA (`frontend/dist`) with ALL /api/** requests aborted (offline/disconnected):
 *   1. Enters Citizen Portal at Phường Rạch Giá (`AG_P_RACHGIA`).
 *   2. Sends "Hôm nay thời tiết thế nào?" in the real chat input.
 *   3. Verifies friendly weather reply (mentions nchmf.gov.vn / thời tiết), does NOT list procedures,
 *      hides "Chọn thủ tục cần hỏi:", hides the amber 40-procedure dock, and hides "Hỏi tiếp:" / "Gợi ý:".
 *   4. Sends "Mưa vậy UBND có làm việc không?" and verifies ward office working hours are still returned.
 *   5. Sends "Xin chào" and verifies greeting + valid quick prompts still work.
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
  console.log('SMARTWARD AI — M1-02 PLAYWRIGHT LOCAL WEATHER & DISPLAY E2E');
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

    // Simulate completely disconnected backend API
    await page.route('**/api/**', (route) => route.abort('failed'));

    await page.addInitScript(() => {
      localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
      localStorage.setItem('smartward_user_role', 'citizen');
      localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
    });

    await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });
    await page.locator('text=/Rạch Giá/i').first().waitFor({ state: 'visible', timeout: 5000 });

    // 1. Send real weather query with API disconnected
    await submitChatQuery(page, 'Hôm nay thời tiết thế nào?');

    const weatherReply = page.locator('text=/nchmf\\.gov\\.vn/').first();
    await weatherReply.waitFor({ state: 'visible', timeout: 5000 });
    const bodyTextAfterWeather = await page.locator('main').innerText();

    assert(bodyTextAfterWeather.includes('dữ liệu thời tiết'), 'Weather reply must explain real-time weather limitation');
    assert(!bodyTextAfterWeather.includes('Chọn thủ tục cần hỏi:'), 'Weather reply must NOT show procedure selection label');
    assert(!bodyTextAfterWeather.includes('bộ 40 thủ tục cấp xã'), 'Weather reply must NOT show 40-procedure abstention dock');
    assert(!bodyTextAfterWeather.includes('Đăng ký khai sinh'), 'Weather reply must NOT list administrative procedures');

    const hoiTiepCount = await page.locator('text=/^(Hỏi tiếp:|Gợi ý:)$/').count();
    assert(hoiTiepCount === 0, `"Hỏi tiếp:" strip must be hidden after weather reply (found ${hoiTiepCount})`);
    console.log('  ✓ [PASS] Weather query on Phường Rạch Giá (API offline) returns weather guidance and hides procedures + "Hỏi tiếp:"');

    // 2. Ask ward hours mentioning rain -> must still answer working hours (not weather redirect)
    await submitChatQuery(page, 'Mưa vậy UBND có làm việc không?');
    await page.locator('text=/TRẠNG THÁI HOẠT ĐỘNG HIỆN TẠI/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] "Mưa vậy UBND có làm việc không?" still returns ward office schedule');

    // 3. Greeting restores helpful quick prompts
    await submitChatQuery(page, 'Xin chào');
    await page.locator('text=/Trợ lý Pháp lý Một Cửa/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/^(Hỏi tiếp:|Gợi ý:)$/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Greeting still works and restores quick prompts');

    await context.close();
    console.log('\nALL PLAYWRIGHT WEATHER E2E CHECKS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ E2E FAILED:', err);
  process.exit(1);
});
