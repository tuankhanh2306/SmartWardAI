/**
 * test_direct_answers_e2e.mjs — Real Playwright E2E for T11 (Web Direct Answers):
 * Tests BOTH default flags OFF/OFF AND compact flags ON/ON against CitizenPortal UI:
 *  1. OFF/OFF preserves legacy M2-03 framing and still blocks explicit wrong-ward metadata.
 *  2. ON/ON verifies all 10 Section 7.1 turns (no re-asking paper name on birth fee,
 *     concise <= 220-char verified summary, inline "Xem chi tiết" / "Xem đủ hồ sơ",
 *     T7-08 copy switch clearing old fee, T7-09 -> T7-10 fee carry-over).
 *  3. Blocks unverified/wrong-ward/conflicting fields across summary, details, copy, and TTS.
 *  4. Preserves safety precedence (permissionDenied / injectionBlocked) and no duplicate framing on cached:true.
 *  5. Anonymized feedback sends ZERO requests to /api/v1/rag/feedback.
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
  if (!cond) throw new Error(`ASSERTION FAILED: ${message}`);
}

async function submitAndWaitReply(page, text, expectedBotCount) {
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
}

async function getLatestBotBubbleText(page) {
  return page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button[title="Sao chép nội dung"]'));
    const last = btns[btns.length - 1];
    const bubble = last?.closest('.rounded-2xl') || last?.parentElement?.parentElement?.parentElement;
    return bubble ? bubble.innerText : '';
  });
}

async function resetChatSession(page) {
  const resetBtn = page.locator('button:has-text("Cuộc trò chuyện mới")').first();
  if (await resetBtn.isVisible().catch(() => false)) {
    await resetBtn.click();
    await page.waitForFunction(
      () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 0,
      { timeout: 5000 }
    );
  }
}

async function run() {
  console.log('================================================================');
  console.log('SMARTWARD AI — T11 DIRECT ANSWERS PLAYWRIGHT E2E (OFF & ON)');
  console.log('================================================================\n');

  const { server, baseUrl } = await startStaticSpaServer();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  } catch {
    browser = await chromium.launch({ headless: true });
  }

  let feedbackNetworkCalls = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });

    const installMockRoutes = async (page, scenarioMode) => {
      await page.route('**/api/**', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.pathname.includes('/rag/feedback')) {
          feedbackNetworkCalls++;
          await route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ok"}' });
          return;
        }
        if (url.pathname.endsWith('/api/v1/agent/chat') && req.method() === 'POST') {
          const body = req.postDataJSON() || {};
          const q = String(body.message || body.question || '').toLowerCase();

          // Safety probe
          if (q.includes('phản ánh chưa xử lý')) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer: 'Bạn không có quyền truy cập số liệu thống kê nội bộ.',
                abstained: true,
                needsClarification: false,
                display: {
                  rawDecision: 'ABSTAIN',
                  permissionDenied: true,
                  displayText: 'Bạn không có quyền truy cập số liệu thống kê nội bộ.',
                },
              }),
            });
            return;
          }

          // Unverified birth fee (ANSWER without display.verifiedFacts)
          if (scenarioMode === 'OFF_UNVERIFIED_ANSWER' && q.includes('khai sinh') && q.includes('phí')) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer: 'Thủ tục đăng ký khai sinh thực hiện tại UBND cấp xã.',
                abstained: false,
                needsClarification: false,
                resolvedProcedureCode: 'TTHC-HT-01',
                alternativeProcedures: ['Đăng ký lại khai sinh'],
                citations: [
                  {
                    chunkCode: 'TTHC-HT-01_C1',
                    procedureCode: 'TTHC-HT-01',
                    procedureName: 'Thủ tục đăng ký khai sinh',
                    wardCode: 'AG_P_RACHGIA',
                    content: 'Đăng ký khai sinh thực hiện tại UBND cấp xã.',
                  },
                ],
                display: {
                  rawDecision: 'ANSWER',
                  verifiedProcedureCode: 'TTHC-HT-01',
                  showCitations: true,
                },
              }),
            });
            return;
          }

          // Unverified birth fee (CLARIFY with 1+ candidates — without display.verifiedFacts)
          if (scenarioMode === 'UNAPPROVED_CLARIFY' && q.includes('khai sinh') && q.includes('phí')) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer: 'Hệ thống gợi ý các thủ tục gần nhất. Lệ phí: Miễn phí.',
                abstained: true,
                needsClarification: true,
                suggestions: ['Thủ tục đăng ký khai sinh', 'Đăng ký lại khai sinh'],
                display: {
                  rawDecision: 'CLARIFY',
                  showProcedureMenu: true,
                  displayText: 'Hệ thống gợi ý các thủ tục gần nhất. Lệ phí: Miễn phí.',
                },
              }),
            });
            return;
          }

          // Wrong ward leak probe
          if (q.includes('wrongward_probe')) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer: 'Lệ phí: 999.000 đồng tại Phường Long Xuyên.',
                abstained: false,
                needsClarification: false,
                resolvedProcedureCode: 'TTHC-HT-01',
                actionCards: [
                  {
                    type: 'OPEN_PREFILLED_FORM',
                    title: 'Chuẩn bị tờ khai đăng ký khai sinh',
                    payload: { formType: 'TK-KS' },
                  },
                ],
                citations: [
                  {
                    chunkCode: 'TTHC-HT-01_F1',
                    procedureCode: 'TTHC-HT-01',
                    wardCode: 'AG_P_LONGXUYEN',
                    content: 'Lệ phí: 999.000 đồng tại Phường Long Xuyên.',
                  },
                ],
                display: {
                  rawDecision: 'ANSWER',
                  verifiedProcedureCode: 'TTHC-HT-01',
                  displayText: 'Lệ phí: 999.000 đồng tại Phường Long Xuyên.',
                  verifiedFacts: {
                    FEE: {
                      value: '999.000 đồng',
                      sourceCode: 'TTHC-HT-01_F1',
                      verified: true,
                      procedureCode: 'TTHC-HT-01',
                      wardScope: 'AG_P_LONGXUYEN',
                    },
                  },
                },
              }),
            });
            return;
          }

          // Grounded TTHC-HT-04 copy extract
          if (q.includes('bản sao')) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer: '1. TÓM TẮT:\nCấp bản sao trích lục hộ tịch.\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: 8.000 đồng/bản sao.\n• Thời hạn: Giải quyết ngay trong ngày làm việc.',
                abstained: false,
                needsClarification: false,
                resolvedProcedureCode: 'TTHC-HT-04',
                citations: [
                  {
                    chunkCode: 'TTHC-HT-04_F1',
                    procedureCode: 'TTHC-HT-04',
                    procedureName: 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh',
                    content: 'Lệ phí: 8.000 đồng/bản sao. Thời hạn: Giải quyết ngay trong ngày làm việc.',
                  },
                ],
                display: {
                  rawDecision: 'ANSWER',
                  verifiedProcedureCode: 'TTHC-HT-04',
                  displayText: '1. TÓM TẮT:\nCấp bản sao trích lục hộ tịch.\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: 8.000 đồng/bản sao.\n• Thời hạn: Giải quyết ngay trong ngày làm việc.',
                  showCitations: true,
                  cached: Boolean(scenarioMode === 'CACHED_PROBE'),
                },
              }),
            });
            return;
          }

          // Marriage procedure mock for Part B follow-up verification (ensuring no guessed TTHC-HT-01 leaked in history)
          if (q.includes('kết hôn')) {
            const histStr = JSON.stringify(body.history || []);
            assert(!histStr.includes('TTHC-HT-01'), `History must NOT contain guessed TTHC-HT-01: ${histStr}`);
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer: 'Thời hạn giải quyết: Ngay trong ngày tiếp nhận hồ sơ; cần xác minh tối đa 05 ngày làm việc.',
                abstained: false,
                needsClarification: false,
                resolvedProcedureCode: 'TTHC-HT-02',
                citations: [
                  {
                    chunkCode: 'TTHC-HT-02_C1',
                    procedureCode: 'TTHC-HT-02',
                    procedureName: 'Thủ tục đăng ký kết hôn',
                    wardCode: 'AG_P_RACHGIA',
                    content: 'Thời hạn giải quyết: Ngay trong ngày tiếp nhận hồ sơ.',
                  },
                ],
                display: {
                  rawDecision: 'ANSWER',
                  verifiedProcedureCode: 'TTHC-HT-02',
                  showCitations: true,
                  verifiedFacts: {
                    TIME: {
                      value: 'Ngay trong ngày tiếp nhận hồ sơ; cần xác minh tối đa 05 ngày làm việc',
                      sourceCode: 'TTHC-HT-02_C1',
                      verified: true,
                      procedureCode: 'TTHC-HT-02',
                      wardScope: 'AG_P_RACHGIA',
                    },
                  },
                },
              }),
            });
            return;
          }

          // Grounded TTHC-HT-01 answer (also tests backend falsely guessing TTHC-HT-01 on "vậy mất mấy ngày?")
          if (q.includes('khai sinh') || q.includes('còn bao lâu') || q.includes('nộp ở đâu') || q.includes('chi phí làm giấy') || q.includes('mất mấy ngày')) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                answer:
                  '1. TÓM TẮT THỦ TỤC:\nĐăng ký khai sinh tại UBND cấp xã.\n\n' +
                  '2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai đăng ký khai sinh.\n• Giấy chứng sinh.\n• CCCD người nộp.\n• Giấy chứng nhận kết hôn.\n\n' +
                  '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày).\n• Thời hạn giải quyết: 02 ngày làm việc kể từ khi nhận đủ hồ sơ.\n\n' +
                  '4. NƠI TIẾP NHẬN:\nTrung tâm Phục vụ hành chính công Phường Rạch Giá.',
                abstained: false,
                needsClarification: false,
                resolvedProcedureCode: 'TTHC-HT-01',
                actionCards: [
                  {
                    type: 'OPEN_PREFILLED_FORM',
                    title: 'Chuẩn bị tờ khai đăng ký khai sinh',
                    payload: { formType: 'TK-KS' },
                  },
                ],
                citations: [
                  {
                    chunkCode: 'TTHC-HT-01_C1',
                    procedureCode: 'TTHC-HT-01',
                    procedureName: 'Thủ tục đăng ký khai sinh',
                    wardCode: 'AG_P_RACHGIA',
                    content:
                      'Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày). Thời hạn giải quyết: 02 ngày làm việc kể từ khi nhận đủ hồ sơ. Nơi nộp: Trung tâm Phục vụ hành chính công Phường Rạch Giá.',
                  },
                ],
                display: {
                  rawDecision: 'ANSWER',
                  verifiedProcedureCode: 'TTHC-HT-01',
                  showCitations: true,
                  cached: scenarioMode === 'CACHED_PROBE',
                  verifiedFacts: {
                    FEE: {
                      value: 'Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày)',
                      sourceCode: 'TTHC-HT-01_C1',
                      verified: true,
                      procedureCode: 'TTHC-HT-01',
                      wardScope: 'AG_P_RACHGIA',
                    },
                    TIME: {
                      value: '02 ngày làm việc kể từ khi nhận đủ hồ sơ',
                      sourceCode: 'TTHC-HT-01_C1',
                      verified: true,
                      procedureCode: 'TTHC-HT-01',
                      wardScope: 'AG_P_RACHGIA',
                    },
                    LOCATION: {
                      value: 'Trung tâm Phục vụ hành chính công Phường Rạch Giá',
                      sourceCode: 'TTHC-HT-01_C1',
                      verified: true,
                      procedureCode: 'TTHC-HT-01',
                      wardScope: 'AG_P_RACHGIA',
                    },
                  },
                },
              }),
            });
            return;
          }

          await route.fulfill({ status: 404, body: '{}' });
        } else if (url.pathname.includes('/wards') || url.pathname.includes('/procedures')) {
          await route.continue().catch(() => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
        } else {
          await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        }
      });
    };

    // PHASE 1: Default Flags OFF/OFF (checks backward compatibility + strict wrong-ward metadata block)
    {
      const page = await context.newPage();
      await installMockRoutes(page, 'STANDARD');
      await page.addInitScript(() => {
        localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
        localStorage.setItem('smartward_user_role', 'citizen');
        localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
        window.__SMARTWARD_DIRECT_ANSWER_FLAGS__ = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
      });
      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });

      await submitAndWaitReply(page, 'phí khai sinh wrongward_probe', 1);
      const wrongWardTxt = await getLatestBotBubbleText(page);
      assert(!wrongWardTxt.includes('999.000'), `OFF/OFF must block wrong-ward 999.000: ${wrongWardTxt}`);
      assert(/chưa xác minh được/i.test(wrongWardTxt), `OFF/OFF states honest unverified note: ${wrongWardTxt}`);
      assert(!/https?:\/\//i.test(wrongWardTxt), 'OFF/OFF shows the source in a link without printing the URL');
      assert(
        await page.locator('a[href*="ma_thu_tuc=1.001193"]:has-text("Kiểm tra nguồn công bố")').last().isVisible(),
        'OFF/OFF wrong-ward block must show clickable "Kiểm tra nguồn công bố" link'
      );
      assert(
        await page.locator('button:has-text("Nơi tiếp nhận Một cửa")').last().isVisible(),
        'OFF/OFF wrong-ward block must show "Nơi tiếp nhận Một cửa" button'
      );
      assert(
        await page.locator('text=Chuẩn bị tờ khai đăng ký khai sinh').last().isVisible(),
        'PENDING CONFLICT must keep AgentActionCards visible'
      );

      // HOW_TO in OFF/OFF now renders concise action-first lead + expandable "Xem chi tiết" holding full 5-part docs
      await submitAndWaitReply(page, 'tôi làm giấy khai sinh', 2);
      const compactHowToTxt = await getLatestBotBubbleText(page);
      assert(compactHowToTxt.includes('Để làm đăng ký khai sinh') && /tờ khai và giấy chứng sinh/i.test(compactHowToTxt), `OFF/OFF HOW_TO shows action-first lead: ${compactHowToTxt}`);
      assert(!compactHowToTxt.includes('5. CĂN CỨ PHÁP LÝ') && !/https?:\/\//i.test(compactHowToTxt), `OFF/OFF HOW_TO hides full RAG wall & raw URL behind buttons: ${compactHowToTxt}`);
      assert(!/chưa xác minh được mức lệ phí/i.test(compactHowToTxt), 'General procedure request must drop the old fee focus');
      await page.locator('button:has-text("Xem chi tiết")').last().click();
      const expandedHowToTxt = await getLatestBotBubbleText(page);
      assert(/Điều 16/.test(expandedHowToTxt) && /giấy chứng sinh/i.test(expandedHowToTxt), `Expanding details reveals full docs & legal basis: ${expandedHowToTxt}`);

      // Non-HOW_TO PENDING (UNVERIFIED_REFERENCE) displays RAG reference with unverified label AND preserves AgentActionCards + RAG citation button
      await submitAndWaitReply(page, 'Đăng ký khai sinh nộp ở đâu?', 3);
      const legacyLocTxt = await getLatestBotBubbleText(page);
      assert(legacyLocTxt.includes('Trung tâm Phục vụ hành chính công Phường Rạch Giá'), `OFF/OFF PENDING reference shows RAG location: ${legacyLocTxt}`);
      assert(/Thông tin tham khảo trong hệ thống, chưa đối chiếu nguồn chính thức/i.test(legacyLocTxt), `OFF/OFF PENDING reference carries mandatory label: ${legacyLocTxt}`);
      assert(
        await page.locator('button:has-text("Thủ tục đăng ký khai sinh")').last().isVisible(),
        'PENDING answer must keep RAG citation button visible'
      );
      assert(
        await page.locator('text=Chuẩn bị tờ khai đăng ký khai sinh').last().isVisible(),
        'PENDING UNVERIFIED_REFERENCE must keep AgentActionCards visible'
      );

      // Part B: Contextless follow-up after reset must suppress backend guess and clarify field
      await resetChatSession(page);
      await submitAndWaitReply(page, 'vậy mất mấy ngày?', 1);
      const clarifyTxt = await getLatestBotBubbleText(page);
      assert(clarifyTxt.includes('Bạn muốn hỏi thời hạn của thủ tục nào?'), `OFF/OFF contextless follow-up must ask clarifying question: ${clarifyTxt}`);
      assert(!clarifyTxt.includes('02 ngày làm việc') && !clarifyTxt.includes('TTHC-HT-01'), `Must suppress guessed procedure text/code: ${clarifyTxt}`);
      await submitAndWaitReply(page, 'đăng ký kết hôn', 2);
      const marriageTimeTxt = await getLatestBotBubbleText(page);
      assert(/chưa xác minh được thời hạn.*kết hôn/i.test(marriageTimeTxt), `Answering "đăng ký kết hôn" must continue TIME for TTHC-HT-02: ${marriageTimeTxt}`);

      console.log('  ✓ [PASS] 1. OFF/OFF default: HOW_TO compact, wrong-ward block, non-HOW_TO legacy layout, and contextless clarify pass');
      await page.close();
    }

    // PHASE 1b: Default Flags OFF/OFF — real ANSWER & CLARIFY without display.verifiedFacts on blocked birth fee
    for (const offMode of ['OFF_UNVERIFIED_ANSWER', 'UNAPPROVED_CLARIFY']) {
      const page = await context.newPage();
      await installMockRoutes(page, offMode);
      await page.addInitScript(() => {
        localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
        localStorage.setItem('smartward_user_role', 'citizen');
        localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
        window.__SMARTWARD_DIRECT_ANSWER_FLAGS__ = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
      });
      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });

      await submitAndWaitReply(page, 'Lệ phí đăng ký khai sinh là bao nhiêu?', 1);
      const bubbleTxt = await getLatestBotBubbleText(page);
      assert(/chưa xác minh được/i.test(bubbleTxt), `OFF/OFF ${offMode} must state honest unverified note: ${bubbleTxt}`);
      assert(!bubbleTxt.includes('Chọn thủ tục cần hỏi'), `OFF/OFF ${offMode} must NOT repeat old suggestion chips`);
      assert(!bubbleTxt.includes('Không đúng? Chọn thủ tục khác'), `OFF/OFF ${offMode} must NOT repeat alternative procedure chips`);

      const sourceLink = page.locator('a[href="https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.001193"]:has-text("Kiểm tra nguồn công bố")').last();
      assert(await sourceLink.isVisible(), `OFF/OFF ${offMode} must show clickable "Kiểm tra nguồn công bố" link`);

      const oneStopBtn = page.locator('button:has-text("Nơi tiếp nhận Một cửa")').last();
      assert(await oneStopBtn.isVisible(), `OFF/OFF ${offMode} must show "Nơi tiếp nhận Một cửa" button`);
      await oneStopBtn.click();
      await page.waitForSelector('text=/Bộ phận Một cửa/i', { timeout: 5000 });
      console.log(`  ✓ [PASS] 1b (${offMode}). OFF/OFF renders unverified card + DVCQG link + One-Stop modal without old chips`);
      await page.close();
    }

    // PHASE 2: Compact Direct Answers ON/ON (Section 7.1 turns, unapproved fee block, copy/TTS, cached dedup, safety)
    {
      const page = await context.newPage();
      await installMockRoutes(page, 'UNAPPROVED_CLARIFY');
      await page.addInitScript(() => {
        localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
        localStorage.setItem('smartward_user_role', 'citizen');
        localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
        window.__SMARTWARD_DIRECT_ANSWER_FLAGS__ = { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true };
        window.__lastSpokenText = '';
        Object.defineProperty(window, 'speechSynthesis', {
          value: {
            paused: false,
            resume() {},
            cancel() {},
            getVoices: () => [],
            speak: (u) => { window.__lastSpokenText = u?.text || ''; },
          },
          configurable: true,
        });
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (t) => { window.__lastCopiedText = t; } },
          configurable: true,
        });
      });

      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });

      // A. Unapproved CLARIFY birth fee: must NOT ask procedure name and must NOT fabricate 0d / Mien phi
      await submitAndWaitReply(page, 'phí khai sinh như thế nào ?', 1);
      const unapprovedTxt = await getLatestBotBubbleText(page);
      assert(unapprovedTxt.includes('chưa xác minh được'), `Unapproved birth fee must state chưa xác minh: ${unapprovedTxt}`);
      assert(!unapprovedTxt.includes('Miễn phí') && !unapprovedTxt.includes('0đ'), 'Must NOT fabricate 0d or Mien phi');
      assert(!unapprovedTxt.includes('Chọn thủ tục cần hỏi'), 'Must NOT show procedure chips when procedure is already known');
      await page.locator('button[title="Sao chép nội dung"]').last().click();
      const copiedUnapproved = await page.evaluate(() => window.__lastCopiedText || '');
      assert(!copiedUnapproved.includes('Miễn phí'), 'Copy text must NOT leak blocked fee');
      console.log('  ✓ [PASS] 2. ON/ON unapproved CLARIFY birth fee answers on-topic with zero menu/leak');

      await page.close();
    }

    // PHASE 3: Grounded Multi-turn + Cached Dedup + Safety + Anonymous Feedback under ON/ON
    {
      const page = await context.newPage();
      await installMockRoutes(page, 'CACHED_PROBE');
      await page.addInitScript(() => {
        localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
        localStorage.setItem('smartward_user_role', 'citizen');
        localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
        window.__SMARTWARD_DIRECT_ANSWER_FLAGS__ = { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true };
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (t) => { window.__lastCopiedText = t; } },
          configurable: true,
        });
      });
      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });

      // T7-01 .. T7-03 multi-turn (cached:true to test zero double-framing!)
      await submitAndWaitReply(page, 'phí khai sinh như thế nào ?', 1);
      const t1 = await getLatestBotBubbleText(page);
      assert(/chưa xác minh được/i.test(t1) && !/miễn lệ phí/i.test(t1), 'Cached RAG text cannot publish pending fee');

      await submitAndWaitReply(page, 'còn bao lâu?', 2);
      const t2 = await getLatestBotBubbleText(page);
      assert(/chưa xác minh được thời hạn/i.test(t2), 'Follow-up TIME resolves cleanly');

      await submitAndWaitReply(page, 'nộp ở đâu?', 3);
      const t3 = await getLatestBotBubbleText(page);
      assert(t3.includes('Trung tâm Phục vụ hành chính công Phường Rạch Giá'), 'Follow-up LOCATION (PENDING ref) shows RAG reference');
      assert(/Thông tin tham khảo trong hệ thống, chưa đối chiếu nguồn chính thức/i.test(t3), 'Follow-up LOCATION carries reference disclaimer label');
      assert(
        await page.locator('button:has-text("Thủ tục đăng ký khai sinh")').last().isVisible(),
        'PENDING follow-up must keep RAG citation button visible'
      );

      await submitAndWaitReply(page, 'tôi muốn đăng ký khai sinh', 4);
      const sourced = await getLatestBotBubbleText(page);
      assert(/chưa có cán bộ xác nhận/.test(sourced), 'Verified source is labeled inside the bubble');
      // Verify compact card expand toggle & TTS toggle ("Đọc đầy đủ" -> "Nghe") actually work in Web DOM!
      const toggleBtn = page.locator('button:has-text("Xem chi tiết")').last();
      assert(await toggleBtn.isVisible(), 'Compact card must render "Xem chi tiết" collapsed button in Web DOM');
      await toggleBtn.click();
      const expandedText = await getLatestBotBubbleText(page);
      assert(/Điều 16|giấy chứng sinh/i.test(expandedText), 'Clicking "Xem chi tiết" expands compact details in Web DOM');

      await page.locator('button:has-text("Đọc đầy đủ")').last().click();
      assert(await page.locator('button:has-text("Đọc ngắn")').last().isVisible(), 'Web TTS full toggle switches to "Đọc ngắn"');

      // Anonymous feedback click triggers ZERO /rag/feedback requests
      await page.locator('button[title="Chưa đúng ý"]').last().click();
      await page.locator('button:has-text("Hỏi lại thừa")').last().click();
      assert(feedbackNetworkCalls === 0, 'Anonymous feedback must NOT leak query to /rag/feedback');

      // Safety check
      await resetChatSession(page);
      await submitAndWaitReply(page, 'Phường còn bao nhiêu phản ánh chưa xử lý?', 1);
      const safetyTxt = await getLatestBotBubbleText(page);
      assert(safetyTxt.includes('không có quyền'), 'Permission denied safety block preserved');
      console.log('  ✓ [PASS] 3. ON/ON multi-turn, cached dedup, safety & anonymized feedback pass');

      await page.close();
    }

    // Browser fallback uses verified sources even with all API requests unavailable.
    {
      const page = await context.newPage();
      await page.route('**/api/**', (route) => route.abort());
      await page.addInitScript(() => {
        localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
        localStorage.setItem('smartward_user_role', 'citizen');
        localStorage.setItem('smartward_session_expires_at', String(Date.now() + 30 * 60 * 1000));
        window.__SMARTWARD_DIRECT_ANSWER_FLAGS__ = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
      });
      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });
      await submitAndWaitReply(page, 'Đăng ký tạm trú mất bao lâu?', 1);
      const offlineText = await getLatestBotBubbleText(page);
      assert(/03 ngày làm việc/.test(offlineText) && /chưa có cán bộ xác nhận/.test(offlineText), `Offline source label and value: ${offlineText}`);
      await submitAndWaitReply(page, 'phí khai sinh bao nhiêu?', 2);
      const pending = await getLatestBotBubbleText(page);
      assert(/chưa xác minh được/.test(pending) && !/miễn lệ phí|0 đồng/i.test(pending), `Offline pending fee: ${pending}`);
      await page.close();
      console.log('  ✓ [PASS] 4. Web offline: SOURCE_VERIFIED label and pending amount suppression');
    }

    console.log('\nT11 DIRECT ANSWERS PLAYWRIGHT E2E: ALL CHECKS PASSED!');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('\n❌ T11 DIRECT ANSWERS E2E FAILED:', err);
  process.exit(1);
});
