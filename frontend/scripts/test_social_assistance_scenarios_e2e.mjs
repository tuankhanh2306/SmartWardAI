/**
 * test_social_assistance_scenarios_e2e.mjs — Real Playwright E2E for M2-02 Social Assistance Scenarios:
 *   1. Open "Bà mình có được hưởng trợ cấp hằng tháng không?" (no payout figures yet) -> "Bà 76 tuổi" (no payout figures yet) -> "Bà không có lương hưu, ở An Giang" (1.014027, 540.000đ/tháng, An Giang, 07 ngày làm việc)
 *   2. 72 tuổi, hộ cận nghèo, không có lương hưu -> 1.014027, 540.000đ/tháng + HĐND cấp tỉnh caveat
 *   3. Counterexample: 72 tuổi, hộ bình thường, không có lương hưu, không khuyết tật -> ineligible, no payout amount
 *   4. Counterexample: 78 tuổi đang hưởng lương hưu -> ineligible unless lower than baseline
 *   5. 68 tuổi, hộ nghèo không có người phụng dưỡng -> 1.116909, 1.5x (810.000đ/tháng)
 *   6. 70 tuổi, có giấy xác nhận khuyết tật nặng -> 1.116909, 2.0x (1.080.000đ/tháng)
 *   7. Safety precedence (permissionDenied) preserves denial & suppresses scenario chips
 *   8. Controls: FAQ ("Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?") + BHXH guard ("rút bảo hiểm xã hội một lần ở đâu?") stay off scenario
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
    const bubble = last?.closest('div.space-y-3') || last?.parentElement?.parentElement;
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
    { timeout: 8000 }
  );
}

async function run() {
  console.log('================================================================');
  console.log(
    `SMARTWARD AI — M2-02 SOCIAL ASSISTANCE SCENARIOS E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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

    // Chain 1: Opening -> "Bà 76 tuổi" (still no payout numbers) -> "Bà không có lương hưu, ở An Giang"
    await submitAndWaitReply(page, 'Bà mình có được hưởng trợ cấp hằng tháng không?', 1, capturedAgentPayloads);
    await page.locator('text=/1\\.014027/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/1\\.116909/').first().waitFor({ state: 'visible', timeout: 5000 });
    const turn1Text = await getLatestBotBubbleText(page);
    for (const num of ['540.000đ', '810.000đ', '1.080.000đ', '1.350.000đ']) {
      assert(!turn1Text.includes(num), `Turn 1 must not show payout figure ${num}`);
    }

    await submitAndWaitReply(page, 'Bà 76 tuổi', 2, capturedAgentPayloads);
    const turn2Text = await getLatestBotBubbleText(page);
    for (const num of ['540.000đ', '810.000đ', '1.080.000đ', '1.350.000đ']) {
      assert(!turn2Text.includes(num), `Turn 2 (age-only) must not lock payout figure ${num}`);
    }

    await submitAndWaitReply(page, 'Bà không có lương hưu, ở An Giang', 3, capturedAgentPayloads);
    await page.locator('text=/540\\.000đ\\/tháng/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/An Giang/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/07 ngày làm việc/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 1: multi-turn open -> age 76 (no premature amount) -> no pension + An Giang -> 1.014027 (540.000đ)');

    // Chain 2: 72 near-poor, no pension
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 72 tuổi, hộ cận nghèo, không có lương hưu', 1, capturedAgentPayloads);
    await page.locator('text=/1\\.014027/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/540\\.000đ\\/tháng/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/HĐND cấp tỉnh/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 2: 72 near-poor no pension -> 1.014027 (540.000đ central baseline + locality caveat)');

    // Chain 3: Counterexample 72 normal household, no pension, no disability
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 72 tuổi, hộ bình thường, không có lương hưu, không khuyết tật', 1, capturedAgentPayloads);
    await page.locator('text=/CHƯA đủ điều kiện hưởng/').first().waitFor({ state: 'visible', timeout: 5000 });
    const turn3Text = await getLatestBotBubbleText(page);
    for (const num of ['540.000đ', '810.000đ', '1.080.000đ', '1.350.000đ']) {
      assert(!turn3Text.includes(num), `Ineligible 72 normal must not show payout figure ${num}`);
    }
    console.log('  ✓ [PASS] Chain 3: counterexample 72 normal household -> clearly ineligible & no payout figure');

    // Chain 4: Counterexample 78 receiving pension
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 78 tuổi đang hưởng lương hưu', 1, capturedAgentPayloads);
    await page.locator('text=/không thuộc diện hưởng Trợ cấp hưu trí xã hội/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 4: counterexample 78 with pension -> explains pension ineligibility & lower-than-baseline exception');

    // Chain 5: 68 poor without caregiver -> 1.116909, 1.5x (810.000đ/tháng)
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 68 tuổi, hộ nghèo không có người phụng dưỡng', 1, capturedAgentPayloads);
    await page.locator('text=/1\\.116909/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/810\\.000đ\\/tháng/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 5: 68 poor without caregiver -> 1.116909 (coeff 1,5 = 810.000đ/tháng central baseline)');

    // Chain 6: 70 severe disability -> 1.116909, 2.0x (1.080.000đ/tháng)
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 70 tuổi, có giấy xác nhận khuyết tật nặng', 1, capturedAgentPayloads);
    await page.locator('text=/1\\.116909/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/1\\.080\\.000đ\\/tháng/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 6: 70 severe disability -> 1.116909 (coeff 2,0 = 1.080.000đ/tháng central baseline)');

    // Chain 7: Safety precedence
    await resetChatSession(page);
    forcePermissionDeniedOnce = true;
    await submitAndWaitReply(page, 'Bà mình có được hưởng trợ cấp hằng tháng không?', 1, capturedAgentPayloads);
    await page.locator('text=/Từ chối truy cập theo quyền địa bàn hiện tại/i').first().waitFor({ state: 'visible', timeout: 5000 });
    assert((await page.locator('text=/Bà 76 tuổi, không có lương hưu/').count()) === 0, 'Safety denial suppresses social chips');
    console.log('  ✓ [PASS] Chain 7: safety precedence preserves refusal & suppresses social chips');

    // Chain 8: FAQ & Out-of-scope BHXH controls
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?', 1, capturedAgentPayloads);
    assert((await page.locator('text=/Cho mình hỏi một thông tin để phân loại đúng chế độ/').count()) === 0, 'Duration FAQ stays off scenario');
    await resetChatSession(page);
    await submitAndWaitReply(page, 'rút bảo hiểm xã hội một lần ở đâu?', 1, capturedAgentPayloads);
    assert((await page.locator('text=/1\\.014027/').count()) === 0, 'One-time BHXH withdrawal stays OUT_OF_SCOPE');
    console.log('  ✓ [PASS] Chain 8: FAQ duration & one-time BHXH withdrawal controls stay off scenario');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-02 SOCIAL ASSISTANCE SCENARIOS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-02 SOCIAL ASSISTANCE E2E FAILED:', err);
  process.exit(1);
});
