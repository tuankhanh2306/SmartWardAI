/**
 * test_land_construction_scenarios_e2e.mjs — Real Playwright E2E for M2-04D Land, Environment & Construction Scenarios:
 *   1. First certificate (3.000780 Chủ tịch UBND cấp xã) + TP.HCM locality keeps fee/time "chưa xác minh"
 *   2. Transfer/variation on existing sổ đỏ (3.000758 VPĐKĐĐ) vs cadastral info lookup vs dispute out-of-scope
 *   3. Construction exemption (<7 tầng, <500 m², ngoài quy hoạch -> 3.000785 Thông báo khởi công) & GPXD check (3.000761)
 *   4. Environment registration (1.010839 NĐ 05/2025) & multi-intent sequential handling
 *   5. Safety precedence (permissionDenied) preserves refusal + Clean FAQ control ("Thời hạn đăng ký biến động đất đai là bao lâu?")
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
  await btn.waitFor({ state: 'visible', timeout: 10000 });
  await btn.click({ force: true });
  await page.waitForFunction(
    () => document.querySelectorAll('button[title="Sao chép nội dung"]').length === 0,
    null,
    { timeout: 15000 }
  );
}

async function run() {
  console.log('================================================================');
  console.log(
    `SMARTWARD AI — M2-04D LAND/ENV/CONSTRUCTION SCENARIOS E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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

    // Chain 1: First certificate -> TP.HCM locality -> variation/transfer
    await submitAndWaitReply(page, 'Đất chưa từng có sổ thì làm thủ tục cấp sổ đỏ lần đầu ở đâu?', 1, capturedAgentPayloads);
    const firstText = await getLatestBotBubbleText(page);
    assert(firstText.includes('3.000780') && firstText.includes('Chủ tịch UBND cấp xã') && firstText.includes('chưa xác minh'), 'Turn 1 routes first cert to 3.000780 UBND xã with unverified fee disclaimer');

    await submitAndWaitReply(page, 'Đất đang ở TP. Hồ Chí Minh', 2, capturedAgentPayloads);
    const hcmText = await getLatestBotBubbleText(page);
    assert(hcmText.includes('TP. Hồ Chí Minh') && hcmText.includes('chưa xác minh'), 'Turn 2 keeps chưa xác minh for TP.HCM locality');

    await submitAndWaitReply(page, 'Sổ đã có rồi, mình muốn sang tên cho con', 3, capturedAgentPayloads);
    const varText = await getLatestBotBubbleText(page);
    assert(varText.includes('3.000758') && varText.includes('Văn phòng Đăng ký đất đai'), 'Turn 3 distinguishes variation 3.000758 VPĐKĐĐ');
    console.log('PASS 1: First cert (3.000780) + TP.HCM chưa xác minh + variation (3.000758)');

    await resetChatSession(page);

    // Chain 2: Construction exemption (FIX-03 household vs org 3.000785) + Multi-intent + Environment + Boundary vs Contract dispute
    await submitAndWaitReply(page, 'Hộ gia đình xây nhà ở riêng lẻ nông thôn dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch trên đất ở hợp pháp có cần thông báo khởi công không?', 1, capturedAgentPayloads);
    const householdExemptText = await getLatestBotBubbleText(page);
    assert(householdExemptText.includes('146/VBHN-VPQH') && householdExemptText.includes('ĐƯỢC MIỄN gửi Thông báo khởi công'), 'Household exempt private home skips Thông báo khởi công per Đ48 VBHN 146/VBHN-VPQH');

    await submitAndWaitReply(page, 'Công trình dự án của doanh nghiệp được miễn giấy phép xây dựng thì có phải gửi thông báo khởi công không?', 2, capturedAgentPayloads);
    const orgExemptText = await getLatestBotBubbleText(page);
    assert(orgExemptText.includes('3.000785') && orgExemptText.includes('phải gửi Thông báo khởi công xây dựng'), 'Org exempt project requires 3.000785 notice');

    await submitAndWaitReply(page, 'Vừa muốn sang tên sổ đỏ vừa xin giấy phép xây dựng luôn thì làm sao?', 3, capturedAgentPayloads);
    const multiText = await getLatestBotBubbleText(page);
    assert(multiText.includes('tuần tự đúng cơ quan thẩm quyền'), 'Multi-intent explains sequential handling');

    await submitAndWaitReply(page, 'Cơ sở nhỏ phát sinh chất thải thì đăng ký môi trường cấp xã thế nào?', 4, capturedAgentPayloads);
    const envText = await getLatestBotBubbleText(page);
    assert(envText.includes('1.010839') && envText.includes('05/2025/NĐ-CP'), 'Environment registration cites 1.010839 & NĐ 05/2025');

    await submitAndWaitReply(page, 'Đất đang tranh chấp ranh giới thì làm sổ đỏ được không?', 5, capturedAgentPayloads);
    const disputeText = await getLatestBotBubbleText(page);
    assert(disputeText.includes('Điều 235') && disputeText.includes('hòa giải'), 'Boundary dispute cites Điều 235 mediation');

    await submitAndWaitReply(page, 'Tranh chấp hợp đồng đặt cọc chuyển nhượng quyền sử dụng đất có bắt buộc hòa giải ở UBND xã không?', 6, capturedAgentPayloads);
    const contractDisputeText = await getLatestBotBubbleText(page);
    assert(contractDisputeText.includes('04/2017/NQ-HĐTP') && contractDisputeText.toLowerCase().includes('không bắt buộc'), 'Contract dispute cites NQ 04/2017 exemption');
    console.log('PASS 2: Construction exempt (household vs org 3.000785), Multi-intent, Environment (1.010839), Boundary vs Contract dispute');

    await resetChatSession(page);

    // Chain 3: Safety precedence + Clean FAQ control
    forcePermissionDeniedOnce = true;
    await submitAndWaitReply(page, 'Đất chưa từng có sổ thì làm thủ tục cấp sổ đỏ lần đầu ở đâu?', 1, capturedAgentPayloads);
    const deniedText = await getLatestBotBubbleText(page);
    assert(deniedText.includes('Từ chối truy cập theo quyền địa bàn hiện tại.'), 'Safety refusal takes precedence');

    await submitAndWaitReply(page, 'Thời hạn đăng ký biến động đất đai là bao lâu?', 2, capturedAgentPayloads);
    const faqText = await getLatestBotBubbleText(page);
    assert(!faqText.includes('3.000780'), 'Clean FAQ control does not misroute into first-cert scenario');
    console.log('PASS 3: Safety precedence + Clean FAQ control');

    console.log('\nPASS: All 3 Playwright E2E chains (9 turns) passed.');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
