/**
 * test_verified_fact_lead_e2e.mjs — Real Playwright E2E for M2-03 Verified Facts Lead:
 *   1. Fee query ("Đăng ký khai sinh hết bao nhiêu tiền?") renders fee FIRST + traceable source
 *   2. Time query ("Làm khai sinh mất bao lâu?") renders processing time FIRST
 *   3. Documents query ("Thủ tục đăng ký khai sinh cần giấy tờ gì?") renders documents FIRST
 *   4. Location query ("Đăng ký khai tử nộp ở đâu?") renders receiving place FIRST
 *   5. Q04/Q11 fixture with missing documents renders "chưa xác minh"
 *   6. Warm "còn phí?" -> reset -> cold "còn phí?" clarifies procedure instead of sticking to TTHC-HT-01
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
  if (!cond) throw new Error(`ASSERTION FAILED: ${message}`);
}

async function getLatestBotBubbleText(page) {
  return page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button[title="Sao chép nội dung"]'));
    const last = btns[btns.length - 1];
    const bubble = last?.closest('.rounded-2xl') || last?.parentElement?.parentElement?.parentElement;
    return bubble ? bubble.innerText : document.body.innerText;
  });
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
  await btn.click({ force: true });
  await page.waitForFunction(
    () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 0,
    null,
    { timeout: 10000 }
  );
}

async function run() {
  console.log('================================================================');
  console.log(
    `SMARTWARD AI — M2-03 VERIFIED FACT LEAD E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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
    const capturedPayloads = [];
    let mockMissingDocsOnce = false;
    let mockFake999kOverviewOnce = false;
    let mockTimeUnitMismatchOnce = false;
    let mockLocWardMismatchOnce = false;

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname.endsWith('/api/v1/agent/chat') && req.method() === 'POST') {
        try {
          const parsed = req.postDataJSON();
          if (parsed) capturedPayloads.push(parsed);
        } catch {
          // ignore
        }
        if (mockFake999kOverviewOnce) {
          mockFake999kOverviewOnce = false;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              answer: '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: 999.000 đồng\n4. NƠI TIẾP NHẬN:\nUBND Phường Rạch Giá',
              abstained: false,
              needsClarification: false,
              resolvedProcedureCode: 'TTHC-HT-01',
              citations: [
                {
                  chunkCode: 'TTHC-HT-01_OVERVIEW',
                  procedureCode: 'TTHC-HT-01',
                  procedureName: 'Thủ tục đăng ký khai sinh',
                  title: 'Giới thiệu chung',
                  legalReference: 'Luật Hộ tịch 2014',
                  content: 'Thủ tục đăng ký khai sinh giải quyết tại UBND cấp xã.',
                },
              ],
              display: {
                contractVersion: '1.1',
                rawDecision: 'ANSWER',
                displayText: '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: 999.000 đồng\n4. NƠI TIẾP NHẬN:\nUBND Phường Rạch Giá',
                answerOrigin: 'LLM_GENERATED',
                hitlRecordStatus: 'NOT_RECORDED',
                permissionDenied: false,
                injectionBlocked: false,
                fallbackUsed: false,
                cached: false,
                showCitations: true,
                showProcedureMenu: false,
                verifiedProcedureCode: 'TTHC-HT-01',
                sourceCount: 1,
              },
            }),
          });
          return;
        }
        if (mockMissingDocsOnce) {
          mockMissingDocsOnce = false;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              answer: '1. TÓM TẮT THỦ TỤC:\nĐăng ký giám hộ.\n2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\nTheo quy định.\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: Miễn phí',
              abstained: false,
              needsClarification: false,
              resolvedProcedureCode: 'TTHC-HT-06',
              citations: [
                {
                  chunkCode: 'TTHC-HT-06_C1',
                  procedureCode: 'TTHC-HT-06',
                  procedureName: 'Thủ tục đăng ký giám hộ',
                  title: 'Đăng ký giám hộ — Quy định',
                  legalReference: 'Luật Hộ tịch 2014',
                },
              ],
              display: {
                contractVersion: '1.1',
                rawDecision: 'ANSWER',
                displayText: '1. TÓM TẮT THỦ TỤC:\nĐăng ký giám hộ.\n2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\nTheo quy định.\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: Miễn phí',
                answerOrigin: 'TEMPLATE_VERIFIED',
                hitlRecordStatus: 'NOT_RECORDED',
                permissionDenied: false,
                injectionBlocked: false,
                fallbackUsed: false,
                cached: false,
                showCitations: true,
                showProcedureMenu: false,
                verifiedProcedureCode: 'TTHC-HT-06',
                sourceCount: 1,
              },
            }),
          });
          return;
        }
        if (mockTimeUnitMismatchOnce) {
          mockTimeUnitMismatchOnce = false;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              answer: '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: 3 tháng',
              abstained: false,
              needsClarification: false,
              resolvedProcedureCode: 'TTHC-HT-01',
              citations: [
                {
                  chunkCode: 'TTHC-HT-01_T1',
                  procedureCode: 'TTHC-HT-01',
                  procedureName: 'Thủ tục đăng ký khai sinh',
                  title: 'Thời hạn giải quyết',
                  content: 'Thời hạn giải quyết: 3 ngày',
                },
              ],
              display: {
                contractVersion: '1.1',
                rawDecision: 'ANSWER',
                displayText: '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: 3 tháng',
                answerOrigin: 'TEMPLATE_VERIFIED',
                showCitations: true,
                showProcedureMenu: false,
                verifiedProcedureCode: 'TTHC-HT-01',
              },
            }),
          });
          return;
        }
        if (mockLocWardMismatchOnce) {
          mockLocWardMismatchOnce = false;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              answer: '4. NƠI TIẾP NHẬN:\nNơi nộp: Công an Phường Long Xuyên',
              abstained: false,
              needsClarification: false,
              resolvedProcedureCode: 'TTHC-CR-03',
              citations: [
                {
                  chunkCode: 'TTHC-CR-03_L1',
                  procedureCode: 'TTHC-CR-03',
                  procedureName: 'Đăng ký tạm trú',
                  title: 'Nơi tiếp nhận',
                  content: 'Nơi tiếp nhận: Công an Phường Rạch Giá',
                },
              ],
              display: {
                contractVersion: '1.1',
                rawDecision: 'ANSWER',
                displayText: '4. NƠI TIẾP NHẬN:\nNơi nộp: Công an Phường Long Xuyên',
                answerOrigin: 'TEMPLATE_VERIFIED',
                showCitations: true,
                showProcedureMenu: false,
                verifiedProcedureCode: 'TTHC-CR-03',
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

    // 1. FEE first
    await submitAndWaitReply(page, 'Đăng ký khai sinh hết bao nhiêu tiền?', 1, capturedPayloads);
    await page.locator('text=/Lệ phí \\(TTHC-HT-01\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    const feeText = await getLatestBotBubbleText(page);
    assert(feeText.includes('Lệ phí (TTHC-HT-01):') && feeText.includes('Nguồn đối chiếu:'), 'Fee leads with source');
    console.log('  ✓ [PASS] 1. FEE query leads with verified fee + source');

    // 2. TIME first
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Làm khai sinh mất bao lâu?', 1, capturedPayloads);
    await page.locator('text=/Thời hạn giải quyết \\(TTHC-HT-01\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] 2. TIME query leads with verified processing time');

    // 3. DOCUMENTS first
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Thủ tục đăng ký khai sinh cần giấy tờ gì?', 1, capturedPayloads);
    await page.locator('text=/Thành phần hồ sơ \\(TTHC-HT-01\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] 3. DOCUMENTS query leads with verified documents');

    // 4. LOCATION first
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Thủ tục đăng ký khai sinh nộp ở đâu?', 1, capturedPayloads);
    await page.locator('text=/Nơi tiếp nhận & giải quyết \\(TTHC-HT-01\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] 4. LOCATION query leads with verified receiving office');

    // 5. Q04/Q11 missing documents -> chưa xác minh
    await resetChatSession(page);
    mockMissingDocsOnce = true;
    await submitAndWaitReply(page, 'Thủ tục đăng ký giám hộ cần giấy tờ gì?', 1, capturedPayloads);
    await page.locator('text=/Thành phần hồ sơ \\(TTHC-HT-06\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/chưa xác minh/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] 5. Q04/Q11 missing documents explicitly displays "chưa xác minh"');

    // 6. Warm "còn phí?" -> reset -> cold "còn phí?" clarifies procedure
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Thủ tục đăng ký khai sinh cần giấy tờ gì?', 1, capturedPayloads);
    await submitAndWaitReply(page, 'Còn phí?', 2, capturedPayloads);
    await page.locator('text=/Lệ phí \\(TTHC-HT-01\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Còn phí?', 1, capturedPayloads);
    await page.locator('text=/thủ tục nào/i').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] 6. Warm "còn phí?" keeps TTHC-HT-01 & post-reset "còn phí?" clarifies procedure');

    // 7. FIX-01: Fake 999.000 đồng with overview-only citation renders "chưa xác minh"
    await resetChatSession(page);
    mockFake999kOverviewOnce = true;
    await submitAndWaitReply(page, 'Đăng ký khai sinh hết bao nhiêu tiền?', 1, capturedPayloads);
    await page.locator('text=/Lệ phí \\(TTHC-HT-01\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    const fakeBubble = await getLatestBotBubbleText(page);
    assert(fakeBubble.includes('chưa xác minh'), 'Fake 999.000 đồng must render "chưa xác minh"');
    assert(!fakeBubble.includes('999.000 đồng'), 'UI must NOT promote unverified 999.000 đồng');
    console.log('  ✓ [PASS] 7. FIX-01 rejects fake 999.000 đồng with overview-only citation');

    // 8. R2-01 UI probes: 3 ngày vs 3 tháng AND Công an Phường Rạch Giá vs Long Xuyên
    await resetChatSession(page);
    mockTimeUnitMismatchOnce = true;
    await submitAndWaitReply(page, 'Đăng ký khai sinh mất bao lâu?', 1, capturedPayloads);
    await page.locator('text=/Thời hạn giải quyết \\(TTHC-HT-01\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    const timeProbeBubble = await getLatestBotBubbleText(page);
    assert(timeProbeBubble.includes('3 ngày'), 'R2-01 UI shows citation 3 ngày');
    assert(!timeProbeBubble.includes('3 tháng'), 'R2-01 UI strips wrong 3 tháng from body');

    await resetChatSession(page);
    mockLocWardMismatchOnce = true;
    await submitAndWaitReply(page, 'Đăng ký tạm trú nộp ở đâu?', 1, capturedPayloads);
    await page.locator('text=/Nơi tiếp nhận & giải quyết \\(TTHC-CR-03\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    const locProbeBubble = await getLatestBotBubbleText(page);
    assert(locProbeBubble.includes('Công an Phường Rạch Giá'), 'R2-01 UI shows citation Công an Phường Rạch Giá');
    assert(!locProbeBubble.includes('Long Xuyên'), 'R2-01 UI strips wrong Long Xuyên from body');
    console.log('  ✓ [PASS] 8. R2-01 strips wrong time unit (3 tháng) and wrong ward (Long Xuyên) across UI');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-03 VERIFIED FACT LEAD TESTS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-03 VERIFIED FACT LEAD E2E FAILED:', err);
  process.exit(1);
});
