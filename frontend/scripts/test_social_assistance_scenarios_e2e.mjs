/**
 * test_social_assistance_scenarios_e2e.mjs — Real Playwright E2E for M2-04C Social Assistance Scenarios:
 *   1. Multi-turn: open (no amounts) -> "Bà 76 tuổi" (no amounts) -> "Bà không có lương hưu, ở An Giang" (1.014027, 540k, An Giang chưa xác minh)
 *   2. Pension follow-up & 3 levels: unstated amount -> asks amount -> "Lương hưu 400.000đ/tháng" (<540k eligible) + 540k equal + 3 triệu above
 *   3. Caregiver receiving monthly social assistance (Điểm a K5 Đ5 NĐ 335/2026): "Bà 68 tuổi, hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng" (1.116909, 810k)
 *   4. Counterexample 74 normal household -> ineligible & no payout figure
 *   5. Severe disability 70 tuổi -> 1.116909 (1.080.000đ/tháng) + locality comparison (TP.HCM chưa xác minh)
 *   6. Mid-chat subject switch ("Bà 76 tuổi, không có lương hưu" -> "Thế còn ông 74 tuổi, hộ bình thường, không có lương hưu")
 *   7. Safety precedence (permissionDenied) preserves refusal & suppresses social chips
 *   8. Controls: FAQ ("Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?") + BHXH guard ("rút bảo hiểm xã hội một lần ở đâu?")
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
    `SMARTWARD AI — M2-04C SOCIAL ASSISTANCE SCENARIOS E2E (${LIVE_API_BASE ? `LIVE API: ${LIVE_API_BASE}` : 'OFFLINE MODE'})`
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

    // Chain 1: Opening -> age 76 -> no pension + An Giang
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
    await page.locator('text=/chưa xác minh/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 1: multi-turn open -> age 76 -> An Giang (1.014027, central 540k + chưa xác minh local note)');

    // Chain 2: Pension exception (unstated -> ask amount -> below 540k; plus equal 540k & above 540k)
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 76 tuổi đang hưởng lương hưu', 1, capturedAgentPayloads);
    await page.locator('text=/bao nhiêu đồng\\/tháng/').first().waitFor({ state: 'visible', timeout: 5000 });
    await submitAndWaitReply(page, 'Lương hưu 400.000đ/tháng', 2, capturedAgentPayloads);
    await page.locator('text=/VẪN THUỘC DIỆN xét hưởng Trợ cấp hưu trí xã hội/').first().waitFor({ state: 'visible', timeout: 5000 });
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 76 tuổi đang hưởng lương hưu 540.000đ/tháng', 1, capturedAgentPayloads);
    await page.locator('text=/không thuộc diện xét Trợ cấp hưu trí xã hội/').first().waitFor({ state: 'visible', timeout: 5000 });
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 78 tuổi đang hưởng lương hưu 3 triệu/tháng', 1, capturedAgentPayloads);
    await page.locator('text=/KHÔNG thuộc diện hưởng Trợ cấp hưu trí xã hội/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 2: pension without amount asks amount + separates <540k, =540k, >540k cleanly');

    // Chain 3: Caregiver receiving monthly social assistance (Điểm a K5 Đ5 NĐ 335/2026)
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 68 tuổi, hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng', 1, capturedAgentPayloads);
    await page.locator('text=/1\\.116909/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/810\\.000đ\\/tháng/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 3: poor elderly with caregiver on social assistance -> 1.116909 (810.000đ/tháng)');

    // Chain 4: Counterexample 74 normal household
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 74 tuổi, hộ bình thường, không có lương hưu, không khuyết tật', 1, capturedAgentPayloads);
    await page.locator('text=/CHƯA đủ điều kiện hưởng/').first().waitFor({ state: 'visible', timeout: 5000 });
    const turn4Text = await getLatestBotBubbleText(page);
    for (const num of ['540.000đ', '810.000đ', '1.080.000đ', '1.350.000đ']) {
      assert(!turn4Text.includes(num), `Ineligible 74 normal must not show payout figure ${num}`);
    }
    console.log('  ✓ [PASS] Chain 4: counterexample 74 normal household -> ineligible & no payout figure');

    // Chain 5: Severe disability + TP. Hồ Chí Minh locality note
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 70 tuổi, có giấy xác nhận khuyết tật nặng, ở TP. Hồ Chí Minh', 1, capturedAgentPayloads);
    await page.locator('text=/1\\.116909/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/1\\.080\\.000đ\\/tháng/').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('text=/TP\\. Hồ Chí Minh/').first().waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✓ [PASS] Chain 5: 70 severe disability in TP.HCM -> 1.116909 (1.080.000đ central + TP.HCM chưa xác minh)');

    // Chain 6: Subject switch mid-chat ("Bà 76..." -> "Thế còn ông 74...")
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Bà 76 tuổi, không có lương hưu', 1, capturedAgentPayloads);
    await submitAndWaitReply(page, 'Thế còn ông 74 tuổi, hộ bình thường, không có lương hưu', 2, capturedAgentPayloads);
    await page.locator('text=/CHƯA đủ điều kiện hưởng/').first().waitFor({ state: 'visible', timeout: 5000 });
    const turn6Text = await getLatestBotBubbleText(page);
    assert(
      turn6Text.toLowerCase().includes('ông') && turn6Text.includes('CHƯA đủ điều kiện hưởng'),
      `Subject switch to ONG 74 evaluates cleanly, got: ${turn6Text}`
    );
    console.log('  ✓ [PASS] Chain 6: mid-chat subject switch BA 76 -> ONG 74 evaluates without leaking BA facts');

    // Chain 7: Safety precedence
    await resetChatSession(page);
    forcePermissionDeniedOnce = true;
    await submitAndWaitReply(page, 'Bà mình có được hưởng trợ cấp hằng tháng không?', 1, capturedAgentPayloads);
    await page.locator('text=/Từ chối truy cập theo quyền địa bàn hiện tại/i').first().waitFor({ state: 'visible', timeout: 5000 });
    assert((await page.locator('text=/1\\.014027/').count()) === 0, 'Safety denial suppresses social guidance');
    console.log('  ✓ [PASS] Chain 7: safety precedence preserves refusal & suppresses social chips');

    // Chain 8: FAQ & BHXH controls
    await resetChatSession(page);
    await submitAndWaitReply(page, 'Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?', 1, capturedAgentPayloads);
    assert((await page.locator('text=/Cho mình hỏi một thông tin để phân loại đúng chế độ/').count()) === 0, 'Duration FAQ stays off scenario');
    await resetChatSession(page);
    await submitAndWaitReply(page, 'rút bảo hiểm xã hội một lần ở đâu?', 1, capturedAgentPayloads);
    assert((await page.locator('text=/1\\.014027/').count()) === 0, 'One-time BHXH withdrawal stays OUT_OF_SCOPE');
    console.log('  ✓ [PASS] Chain 8: FAQ duration & one-time BHXH withdrawal controls stay off scenario');

    await context.close();
    console.log('\nALL PLAYWRIGHT M2-04C SOCIAL ASSISTANCE SCENARIOS PASSED.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ M2-04C SOCIAL ASSISTANCE E2E FAILED:', err);
  process.exit(1);
});
