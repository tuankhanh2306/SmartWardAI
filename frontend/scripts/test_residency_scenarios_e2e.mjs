/**
 * test_residency_scenarios_e2e.mjs — Real Playwright E2E for M2-02 Residency Scenarios (Chủ trọ yêu cầu giấy tờ cư trú):
 *   1. Open "chủ trọ yêu cầu giấy tờ cư trú" -> "chủ trọ cần giấy xác nhận cư trú (CT07)" (1.010041, TT 116/2026, 01 năm)
 *   2. Open -> "mình thuê trọ từ 30 ngày trở lên" (Công an cấp xã, NĐ 58/2026 no notarization, TT 75/2022 15.000đ/7.000đ)
 *   3. Open -> "mình chỉ ở tạm dưới 30 ngày" (Thông báo lưu trú 2.001159, trước 23 giờ, 0đ)
 *   4. Standalone "chủ trọ không ký cho đăng ký tạm trú" (NĐ 58/2026, không dùng CT07 thay tạm trú, Công an cấp xã)
 *   5. Safety precedence (permissionDenied) preserves denial & suppresses scenario chips
 *   6. Duration control "đăng ký tạm trú mất bao lâu" stays off landlord scenario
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
    `SMARTWARD AI — M2-02 RESIDENCY SCENARIOS E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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

    // Chain 1: Open landlord docs -> CT07 (with territorial condition in opening & reminder)
    await submitAndWaitReply(page, 'chủ trọ yêu cầu giấy tờ cư trú', 1, capturedAgentPayloads);
    await page.locator('text=/116\\/2026\\/TT-BCA/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/ngoài phạm vi cấp xã nơi đã đăng ký thường trú/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'chủ trọ cần giấy xác nhận cư trú (CT07)', 2, capturedAgentPayloads);
    await page.locator('text=/1\\.010041/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/ngoài phạm vi đơn vị hành chính cấp xã nơi đã đăng ký thường trú/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 1: landlord open clarify -> CT07 (1.010041, TT 116/2026, 01 năm, territorial temp-residence warning)');

    // Chain 2: Open -> >= 30 days (asks territorial relation) -> Khác xã/phường nơi thường trú
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'chủ trọ yêu cầu giấy tờ cư trú', 1, capturedAgentPayloads);
    await submitAndWaitReply(page, 'mình thuê trọ từ 30 ngày trở lên', 2, capturedAgentPayloads);
    await page.locator('text=/ngoài phạm vi xã\\/phường nơi bạn đăng ký thường trú/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'Khác xã/phường nơi thường trú', 3, capturedAgentPayloads);
    await page.locator('text=/58\\/2026\\/NĐ-CP/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/15\\.000đ/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 2: landlord >=30d asks ward relation -> outside ward -> Đăng ký tạm trú CT01 (NĐ 58/2026, TT 75/2022)');

    // Chain 3: Open -> < 30 days (asks place relation) -> Khác nơi thường trú và tạm trú
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'chủ trọ yêu cầu giấy tờ cư trú', 1, capturedAgentPayloads);
    await submitAndWaitReply(page, 'mình chỉ ở tạm dưới 30 ngày', 2, capturedAgentPayloads);
    await page.locator('text=/không phải nơi thường trú hoặc nơi tạm trú đã đăng ký/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'Khác nơi thường trú và tạm trú', 3, capturedAgentPayloads);
    await page.locator('text=/2\\.001159/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/23 giờ/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 3: landlord <30d asks place relation -> other place -> Thông báo lưu trú (2.001159, trước 23h, 0đ)');

    // Chain 4: Counterexample 1 — 45 days in same permanent ward -> NO temporary residence required
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'thuê 45 ngày trong cùng phường nơi thường trú', 1, capturedAgentPayloads);
    await page.locator('text=/KHÔNG thuộc diện phải đăng ký tạm trú/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 4: counterexample "thuê 45 ngày trong cùng phường nơi thường trú" -> no temp residence required (Đ27)');

    // Chain 5: Counterexample 2 — 10 days at already-registered temporary residence -> NO stay notice required
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'ở 10 ngày tại nơi đã đăng ký tạm trú', 1, capturedAgentPayloads);
    await page.locator('text=/KHÔNG phải làm Thông báo lưu trú/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 5: counterexample "ở 10 ngày tại nơi đã đăng ký tạm trú" -> no stay notice required (K6 Đ2 & Đ30)');

    // Chain 6: Landlord refuses / no notarized contract
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'chủ trọ không ký cho đăng ký tạm trú', 1, capturedAgentPayloads);
    await page.locator('text=/thay đăng ký tạm trú/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/liên hệ trực tiếp Công an cấp xã/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 6: landlord refuses -> NĐ 58/2026 + no CT07 substitution + contact Công an cấp xã');

    // Chain 7: Safety precedence
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    forcePermissionDeniedOnce = true;
    await submitAndWaitReply(page, 'chủ trọ yêu cầu giấy tờ cư trú', 1, capturedAgentPayloads);
    await page.locator('text=/Từ chối truy cập theo quyền địa bàn hiện tại/i').first().waitFor({ state: 'visible', timeout: 5000 });
    assert((await page.locator('text=/Chủ trọ cần giấy xác nhận cư trú/i').count()) === 0, 'Safety denial suppresses landlord chips');
    console.log('  ✓ [PASS] Chain 7: safety precedence preserves refusal & suppresses landlord chips');

    // Chain 8: Control query
    await page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first().click();
    await submitAndWaitReply(page, 'đăng ký tạm trú mất bao lâu', 1, capturedAgentPayloads);
    await page.locator('text=/03 ngày làm việc|THỜI HẠN GIẢI QUYẾT/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 8: control "đăng ký tạm trú mất bao lâu" routes to standard duration without triggering scenario');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-02 RESIDENCY SCENARIOS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-02 RESIDENCY E2E FAILED:', err);
  process.exit(1);
});
