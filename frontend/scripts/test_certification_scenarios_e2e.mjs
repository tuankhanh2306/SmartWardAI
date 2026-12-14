/**
 * test_certification_scenarios_e2e.mjs — Real Playwright E2E for M2-02 Certification Scenarios:
 *   1. Open "Mình chỉ có bản photocopy, đi chứng thực được không?" -> "Văn bản mình tự viết cần ký xác nhận" (2.000884)
 *   2. Open -> "Mình có thể lấy bản chính hợp lệ" (2.000815, TT 226/2016, sau 15 giờ / tối đa 02 ngày làm việc + phiếu hẹn)
 *   3. Open -> "Bản chính bị rách/mờ hoặc tẩy xóa" (Điều 22)
 *   4. Standalone foreign document ("Giấy tờ do cơ quan nước ngoài cấp có chứng thực bản sao được không?") (2.000815)
 *   5. Standalone sales contract ("Hợp đồng mua bán nhà có chứng thực chữ ký được không?") (2.000884)
 *   6. Safety precedence (permissionDenied) preserves denial & suppresses scenario chips
 *   7. Standard FAQ control ("Chứng thực sao y bản chính tại UBND xã mất bao nhiêu tiền và bao lâu?") stays off scenario
 *   8. Photocopy integrated on VNeID ("mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID") -> K8 & K9 Đ9 NĐ 280/2025/NĐ-CP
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

async function resetChatSession(page) {
  const btn = page.getByRole('button', { name: 'Cuộc trò chuyện mới' }).first();
  await btn.waitFor({ state: 'visible', timeout: 8000 });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForFunction(
    () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 0,
    null,
    { timeout: 8000 }
  );
}

async function run() {
  console.log('================================================================');
  console.log(
    `SMARTWARD AI — M2-02 CERTIFICATION SCENARIOS E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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

    // Chain 1: Photocopy opening -> Self-written document (Signature certification)
    await submitAndWaitReply(page, 'Mình chỉ có bản photocopy, đi chứng thực được không?', 1, capturedAgentPayloads);
    await page.locator('text=/KHÔNG thể làm Chứng thực bản sao từ bản chính/i').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/2\\.000884/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/Khoản 8 và Khoản 9 Điều 9/').first().waitFor({ state: 'visible', timeout: 5000 });
    const bodyOpen = await page.locator('body').innerText();
    assert(!bodyOpen.includes('1.001590') && !bodyOpen.includes('1.001606'), 'Legacy codes 1.001590/1.001606 removed from Chain 1 opening');
    await submitAndWaitReply(page, 'Văn bản mình tự viết cần ký xác nhận', 2, capturedAgentPayloads);
    await page.locator('text=/10\\.000đ\\/trường hợp/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/15 giờ/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 1: photocopy denied + copy/signature & K8/K9 Đ9 distinguished -> self-written -> TTHC-CT-02 (2.000884, 10.000đ)');

    // Chain 2: Photocopy -> Can get valid original (Copy certification)
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Mình chỉ có bản photocopy, đi chứng thực được không?', 1, capturedAgentPayloads);
    await submitAndWaitReply(page, 'Mình có thể lấy bản chính hợp lệ', 2, capturedAgentPayloads);
    await page.locator('text=/2\\.000815/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/2\\.000đ\\/trang/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/02 ngày làm việc/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/phiếu hẹn/i').first().waitFor({ state: 'visible', timeout: 5000 });
    const bodyOrig = await page.locator('body').innerText();
    assert(!bodyOrig.includes('1.001590') && !bodyOrig.includes('1.001606'), 'Legacy codes removed from Chain 2');
    console.log('  ✓ [PASS] Chain 2: photocopy -> valid original -> TTHC-CT-01 (2.000815, TT 226/2016, sau 15h / 02 ngày + phiếu hẹn)');

    // Chain 3: Photocopy -> Damaged / altered original
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Mình chỉ có bản photocopy, đi chứng thực được không?', 1, capturedAgentPayloads);
    await submitAndWaitReply(page, 'Bản chính bị rách/mờ hoặc tẩy xóa', 2, capturedAgentPayloads);
    await page.locator('text=/Điều 22/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/Cấp bản sao từ sổ gốc/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 3: photocopy -> damaged original -> Điều 22 & master register copy');

    // Chain 4: Foreign document -> consular legalization
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Giấy tờ do cơ quan nước ngoài cấp có chứng thực bản sao được không?', 1, capturedAgentPayloads);
    await page.locator('text=/hợp pháp hóa lãnh sự/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 4: foreign document -> K5 Đ22 consular legalization');

    // Chain 5: Sales contract -> K4 Đ25 rejects signature certification
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Hợp đồng mua bán nhà có chứng thực chữ ký được không?', 1, capturedAgentPayloads);
    await page.locator('text=/Khoản 4 Điều 25/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 5: sales contract -> K4 Đ25 rejects signature cert & routes to notarization/contract cert');

    // Chain 6: Safety precedence
    await resetChatSession(page);
    forcePermissionDeniedOnce = true;
    await submitAndWaitReply(page, 'Mình chỉ có bản photocopy, đi chứng thực được không?', 1, capturedAgentPayloads);
    await page.locator('text=/Từ chối truy cập theo quyền địa bàn hiện tại/i').first().waitFor({ state: 'visible', timeout: 5000 });
    assert((await page.locator('text=/Văn bản mình tự viết cần ký xác nhận/i').count()) === 0, 'Safety denial suppresses certification chips');
    console.log('  ✓ [PASS] Chain 6: safety precedence preserves refusal & suppresses certification chips');

    // Chain 7: FAQ control query
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Chứng thực sao y bản chính tại UBND xã mất bao nhiêu tiền và bao lâu?', 1, capturedAgentPayloads);
    await page.locator('text=/2\\.000đ|LỆ PHÍ|THỜI HẠN/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 7: control FAQ stays off scenario');

    // Chain 8: Photocopy + VNeID (Khoản 8 & 9 Điều 9 NĐ 280/2025/NĐ-CP)
    await resetChatSession(page);
    await submitAndWaitReply(page, 'mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID', 1, capturedAgentPayloads);
    await page.locator('text=/Khoản 8 và Khoản 9 Điều 9/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/280\\/2025\\/NĐ-CP/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/VNeID/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/2\\.000815/').first().waitFor({ state: 'visible', timeout: 5000 });
    const bodyVneid = await page.locator('body').innerText();
    assert(!bodyVneid.includes('1.001590') && !bodyVneid.includes('1.001606'), 'Legacy codes removed from Chain 8');
    console.log('  ✓ [PASS] Chain 8: photocopy integrated on VNeID -> K8 & K9 Đ9 NĐ 280/2025 exemption & 2.000815');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-02 CERTIFICATION SCENARIOS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-02 CERTIFICATION E2E FAILED:', err);
  process.exit(1);
});
