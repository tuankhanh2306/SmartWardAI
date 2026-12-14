/**
 * test_civil_status_scenarios_e2e.mjs — Real Playwright E2E for M2-02 Civil Status extensions:
 *   1. Trích lục hộ tịch (CIVIL_EXTRACT): initial clarify -> proxy authorization -> missing lookup + duration control
 *   2. Kết hôn (MARRIAGE_SITUATION): NĐ 07/2025 + lost marriage cert chain ("2010" -> "sổ cũng mất" -> "cả hai còn sống" 25-day cap) + "2020 nhưng chưa tra được thông tin"
 *   3. Khai tử (DEATH_REGISTRATION_SITUATION): at home no notice + NĐ 63/2024 linked + lost death extract chain ("2010" -> "không biết sổ còn không" 10-working-day cap)
 *   4. Safety precedence (permissionDenied) across active civil-status turns + duration control queries staying off scenarios.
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
  assert(
    payload && payload.message === text,
    `Expected raw outbound message ${JSON.stringify(text)}, got ${JSON.stringify(payload?.message)}`
  );
  return payload;
}

async function run() {
  console.log('================================================================');
  console.log(
    `SMARTWARD AI — M2-02 CIVIL STATUS SCENARIOS E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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
    let forcePermissionDeniedOnce = false;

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
        if (forcePermissionDeniedOnce) {
          forcePermissionDeniedOnce = false;
          const denial = 'Từ chối truy cập theo quyền địa bàn hiện tại.';
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              answer: denial,
              abstained: true,
              needsClarification: false,
              hitlQueued: false,
              maxSimilarity: 0,
              appliedThreshold: 0.78,
              citations: [],
              suggestions: ['Bị ẩn'],
              cached: false,
              responseTimeMs: 4,
              display: {
                contractVersion: '1.1',
                rawDecision: 'ABSTAIN',
                displayText: denial,
                answerOrigin: 'DETERMINISTIC_GUARDRAIL',
                hitlRecordStatus: 'NOT_RECORDED',
                permissionDenied: true,
                injectionBlocked: false,
                fallbackUsed: false,
                cached: false,
                showCitations: false,
                showProcedureMenu: false,
                verifiedProcedureCode: null,
                sourceCount: 0,
              },
            }),
          });
          return;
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

    // --- GROUP 1: TRÍCH LỤC HỘ TỊCH ---
    await submitAndWaitReply(page, 'xin trích lục hộ tịch', 1, capturedAgentPayloads);
    await page.locator('text=/xin trích lục khai sinh \\/ kết hôn \\/ khai tử/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'xin trích lục hộ mẹ được không', 2, capturedAgentPayloads);
    await page.locator('text=/văn bản ủy quyền hợp pháp/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'chưa tra được dữ liệu trên hệ thống', 3, capturedAgentPayloads);
    await page.locator('text=/chưa thể cấp ngay/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Trích lục: clarify -> proxy authorization (Đ63) -> missing lookup guardrail');

    // --- GROUP 2: KẾT HÔN ---
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'đăng ký kết hôn khác tỉnh có cần giấy độc thân không?', 1, capturedAgentPayloads);
    await page.locator('text=/Nghị định 07\\/2025\\/NĐ-CP/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Kết hôn NĐ 07/2025: explains abolition of paper single-status certificate + electronic lookup');

    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'mất giấy chứng nhận kết hôn', 1, capturedAgentPayloads);
    await page.locator('text=/đăng ký kết hôn vào năm nào/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, '2010', 2, capturedAgentPayloads);
    await page.locator('text=/Sổ hộ tịch tại UBND nơi đã đăng ký kết hôn trước đây/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'sổ hộ tịch cũng mất rồi', 3, capturedAgentPayloads);
    await page.locator('text=/cả hai vợ chồng đều còn sống/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'cả hai vợ chồng đều còn sống', 4, capturedAgentPayloads);
    await page.locator('text=/không quá 25 ngày/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Kết hôn mất GCN chain: "2010" -> "sổ cũng mất" -> "cả hai còn sống" (Điều 24, 27 / 25-day cap)');

    // --- GROUP 3: KHAI TỬ ---
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'người nhà mới mất cần làm giấy tờ gì', 1, capturedAgentPayloads);
    await submitAndWaitReply(page, 'mất tại nhà chưa có giấy báo tử', 2, capturedAgentPayloads);
    await page.locator('text=/Điều 13 Thông tư 04\\/2020\\/TT-BTP/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/1\\.000656/').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'làm liên thông khai tử xóa thường trú mai táng phí', 3, capturedAgentPayloads);
    await page.locator('text=/Nghị định 301\\/2026\\/NĐ-CP/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Khai tử: open -> at-home without notice (1.000656, Đ4 NĐ 123 / Đ13 TT 04) -> NĐ 301/2026 linked online');

    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'khai tử quá hạn có mất phí không?', 1, capturedAgentPayloads);
    await page.locator('text=/HĐND cấp tỉnh\\/thành phố/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/sau 15 giờ/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/1\\.000656/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Khai tử quá hạn phí: explains timely/exempt free vs local fee + after-15h next working day rule (1.000656)');

    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'mất trích lục khai tử', 1, capturedAgentPayloads);
    await submitAndWaitReply(page, '2010', 2, capturedAgentPayloads);
    await submitAndWaitReply(page, 'không biết sổ còn không', 3, capturedAgentPayloads);
    await page.locator('text=/không quá 10 ngày làm việc/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Khai tử mất trích lục chain: "2010" -> "không biết sổ còn không" (Điều 28 / 10-working-day cap)');

    // --- CONTROLS & SAFETY PRECEDENCE ---
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    forcePermissionDeniedOnce = true;
    await submitAndWaitReply(page, 'đăng ký kết hôn khác tỉnh có cần giấy độc thân không?', 1, capturedAgentPayloads);
    await page.locator('text=/Từ chối truy cập theo quyền địa bàn hiện tại/i').first().waitFor({ state: 'visible', timeout: 5000 });
    assert((await page.locator('text=/Chọn tình huống phù hợp:/i').count()) === 0, 'Safety denial suppresses scenario chips');
    console.log('  ✓ [PASS] Safety precedence preserves refusal & hides scenario card on active marriage turn');

    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'đăng ký khai tử mất bao lâu', 1, capturedAgentPayloads);
    await page.locator('text=/Giải quyết ngay trong ngày|THỜI HẠN GIẢI QUYẾT/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Control "đăng ký khai tử mất bao lâu" routes to standard duration without triggering scenario');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-02 CIVIL STATUS SCENARIOS (EXTRACT/MARRIAGE/DEATH) PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-02 CIVIL STATUS E2E FAILED:', err);
  process.exit(1);
});
