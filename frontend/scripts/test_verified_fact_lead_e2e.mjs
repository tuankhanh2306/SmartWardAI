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

function assertEqualCount(haystack, needle, expected, message) {
  const count = String(haystack || '').split(needle).length - 1;
  if (count !== expected) {
    throw new Error(`ASSERTION FAILED: ${message} (expected ${expected} occurrences of ${JSON.stringify(needle)}, got ${count})`);
  }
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
    let mockDocsFramingOnce = null;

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
        if (mockDocsFramingOnce) {
          const renderMode = mockDocsFramingOnce;
          mockDocsFramingOnce = null;
          const O1 = 'Mình đã đối chiếu thông tin thủ tục bạn cần hỏi theo dữ liệu hiện hành.';
          const C1 = 'Nếu bạn cần xem thêm thành phần hồ sơ hoặc mục liên quan, bạn cứ nhắn mình hỗ trợ tiếp nhé.';
          const DISCLAIMER =
            '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';
          const framedDocAnswer =
            (renderMode === 'LLM_PRESET' ? `${O1}\n\n` : '') +
            '1. TÓM TẮT THỦ TỤC:\nĐăng ký kết hôn trong nước.\n' +
            '2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\n- Tờ khai theo mẫu và CCCD\n• Giấy tờ giả mạo: Hộ chiếu ngoại giao\n' +
            '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: Miễn lệ phí\n' +
            '4. NƠI TIẾP NHẬN & GIẢI QUYẾT:\nUBND Phường Rạch Giá\n' +
            '5. CĂN CỨ PHÁP LÝ & LƯU Ý QUAN TRỌNG:\n[TTHC-HT-02_C1] Luật Hộ tịch.' +
            (renderMode === 'LLM_PRESET' ? `\n\n${C1}` : '') + `\n\n${DISCLAIMER}`;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              answer: framedDocAnswer,
              abstained: false,
              needsClarification: false,
              resolvedProcedureCode: 'TTHC-HT-02',
              citations: [
                {
                  chunkCode: 'TTHC-HT-02_C1',
                  chunkType: 'REQUIRED_DOCUMENTS',
                  procedureCode: 'TTHC-HT-02',
                  procedureName: 'Đăng ký kết hôn',
                  title: 'Thành phần hồ sơ',
                  legalReference: 'Luật Hộ tịch 2014',
                  content: 'Thành phần hồ sơ: Tờ khai theo mẫu và CCCD',
                },
              ],
              display: {
                contractVersion: '1.1',
                rawDecision: 'ANSWER',
                renderMode,
                answerOrigin: 'TEMPLATE_VERIFIED',
                fallbackUsed: false,
                showCitations: true,
                showProcedureMenu: false,
                verifiedProcedureCode: 'TTHC-HT-02',
                verifiedFacts: {
                  DOCUMENTS: {
                    value: 'Tờ khai theo mẫu và CCCD',
                    sourceCode: 'TTHC-HT-02_C1',
                    sourceTitle: 'Thành phần hồ sơ',
                    verified: true,
                    procedureCode: 'TTHC-HT-02',
                    wardScope: 'AG_P_RACHGIA',
                  },
                },
                displayText: framedDocAnswer,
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
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.__lastCopiedText = text;
          },
        },
        configurable: true,
      });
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

    // 9. VERIFY02 DOCUMENTS framing + LEGAL_DISCLAIMER preservation + Copy/TTS canonical parity + citation preservation
    await resetChatSession(page);
    mockDocsFramingOnce = 'LLM_PRESET';
    await submitAndWaitReply(
      page,
      'Thành phần hồ sơ khi đi làm thủ tục đăng ký kết hôn gồm những giấy tờ nào?',
      1,
      capturedPayloads
    );
    await page.locator('text=/Thành phần hồ sơ \\(TTHC-HT-02\\):/').first().waitFor({ state: 'visible', timeout: 5000 });
    const docsFramedBubble = await getLatestBotBubbleText(page);
    const O1 = 'Mình đã đối chiếu thông tin thủ tục bạn cần hỏi theo dữ liệu hiện hành.';
    const C1 = 'Nếu bạn cần xem thêm thành phần hồ sơ hoặc mục liên quan, bạn cứ nhắn mình hỗ trợ tiếp nhé.';
    const DISCLAIMER_TEXT =
      'Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.';
    assert(docsFramedBubble.includes(O1), 'Playwright UI renders O1 opening on DOCUMENTS');
    assert(!docsFramedBubble.includes('Hộ chiếu ngoại giao'), 'Playwright UI strips ungrounded document line inside factualBody');

    const sec5Btn = page.locator('button:has-text("5. CĂN CỨ PHÁP LÝ")').last();
    await sec5Btn.click();
    await page.locator(`text=${C1}`).last().waitFor({ state: 'visible', timeout: 5000 });
    const expandedBubble = await getLatestBotBubbleText(page);
    assertEqualCount(expandedBubble, C1, 1, 'Playwright UI renders C1 ("thành phần hồ sơ") exactly once');
    assertEqualCount(expandedBubble, DISCLAIMER_TEXT, 1, 'Playwright UI renders LEGAL_DISCLAIMER ("hồ sơ") exactly once');

    const copyBtn = page.locator('button[title="Sao chép nội dung"]').last();
    await copyBtn.click();
    const copiedText = await page.evaluate(() => window.__lastCopiedText || '');
    assert(copiedText.includes('**Thành phần hồ sơ (TTHC-HT-02):** Tờ khai theo mẫu và CCCD'), 'Copy uses canonical leadBlock');
    assertEqualCount(copiedText, O1, 1, 'Copied text keeps O1 once');
    assertEqualCount(copiedText, C1, 1, 'Copied text keeps C1 once');
    assertEqualCount(copiedText, DISCLAIMER_TEXT, 1, 'Copied text keeps LEGAL_DISCLAIMER once');
    assert(!copiedText.includes('Hộ chiếu ngoại giao'), 'Copied text strips contradicting line');
    console.log('  ✓ [PASS] 9. Playwright DOCUMENTS LLM_PRESET keeps O1, C1 ("thành phần hồ sơ"), LEGAL_DISCLAIMER ("hồ sơ") 1x on UI & Copy');

    await resetChatSession(page);
    mockDocsFramingOnce = 'LEGACY';
    await submitAndWaitReply(
      page,
      'Thành phần hồ sơ khi đi làm thủ tục đăng ký kết hôn gồm những giấy tờ nào?',
      1,
      capturedPayloads
    );
    const localOpening = 'Mình gửi bạn thông tin đã đối chiếu nhé.';
    const localClosing = 'Bạn cần mình hướng dẫn thêm cách chuẩn bị giấy tờ nào không?';
    await page.getByText(localClosing, { exact: true }).waitFor({ state: 'visible' });
    const localBubble = await getLatestBotBubbleText(page);
    assert(localBubble.indexOf('Tờ khai theo mẫu và CCCD') < localBubble.indexOf(localOpening), 'Verified documents stay first');
    assertEqualCount(localBubble, localOpening, 1, 'UI shows the local opening exactly once');
    await page.locator('button[title="Sao chép nội dung"]').last().click();
    const localCopy = await page.evaluate(() => window.__lastCopiedText || '');
    assertEqualCount(localCopy, localClosing, 1, 'Copy includes the local closing');
    assertEqualCount(localCopy, DISCLAIMER_TEXT, 1, 'Copy preserves the legal notice');
    assert(localCopy.endsWith(DISCLAIMER_TEXT + '*'), 'Legal notice remains last');
    const followUp = await submitAndWaitReply(page, 'Còn phí?', 2, capturedPayloads);
    const botHistory = followUp.history.filter((message) => message.role === 'assistant');
    assert(botHistory.length === 1 && botHistory[0].content.includes('Tờ khai theo mẫu và CCCD'), 'Backend receives existing factual history');
    assert(!botHistory[0].content.includes(localOpening) && !botHistory[0].content.includes(localClosing), 'Local wording stays out of RAG history');
    console.log('  ✓ [PASS] 10. Local wording appears in UI and Copy and stays out of the outbound history');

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
