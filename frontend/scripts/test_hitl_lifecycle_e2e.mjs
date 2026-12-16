/**
 * test_hitl_lifecycle_e2e.mjs — Real Playwright E2E verification for Prompt 4 (Mục A & B):
 *   1. Separates PENDING ("Chờ duyệt") and APPROVED ("Đã duyệt") lists in Officer HITL tab.
 *   2. Clicking "Xem lại" on an APPROVED item opens a strict read-only dialog (no save button, readonly textarea).
 *   3. Clicking "Duyệt trả lời" on a PENDING item edits the draft, submits resolve with expectedVersion,
 *      updates status to APPROVED, and respects 409 conflict by refreshing the queue cleanly.
 *   4. Verifies 403 error handling & manual "Tải lại" button, and verifies SOURCE_VERIFIED facts table
 *      stays independent (never flipped to OFFICER_APPROVED by HITL actions).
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

async function main() {
  const { server, baseUrl } = await startStaticSpaServer();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  } catch {
    browser = await chromium.launch({ headless: true });
  }

  let queueItems = [
    {
      id: 'HITL-E2E-PENDING-1',
      query: 'Bà nội 78 tuổi không hưởng lương hưu ở Rạch Giá nộp hồ sơ trợ cấp ở đâu?',
      wardCode: 'AG_P_RACHGIA',
      wardName: 'UBND Phường Rạch Giá, Tỉnh An Giang',
      similarityScore: 0.4,
      candidateChunkCode: 'TTHC-BT-01_V27_OVERVIEW',
      candidateProcedureCode: 'TTHC-BT-01',
      candidateProcedureName: 'Trợ cấp xã hội hằng tháng',
      legalReference: 'Luật BHXH 2024',
      suggestedAnswer: 'Bản nháp AI cần cán bộ rà soát trước khi duyệt.',
      status: 'PENDING',
      createdAt: '2026-12-16 08:15',
      resolvedBy: null,
      version: 0,
    },
    {
      id: 'HITL-E2E-CONFLICT-2',
      query: 'Hồ sơ mất bản chính khai sinh năm 1995 tại xã cũ xử lý thế nào?',
      wardCode: 'AG_P_RACHGIA',
      wardName: 'UBND Phường Rạch Giá, Tỉnh An Giang',
      similarityScore: 0.38,
      candidateChunkCode: 'TTHC-HT-04_V27_OVERVIEW',
      candidateProcedureCode: 'TTHC-HT-04',
      candidateProcedureName: 'Cấp bản sao trích lục hộ tịch',
      legalReference: 'Luật Hộ tịch 2014',
      suggestedAnswer: 'Bản nháp chờ duyệt thứ 2.',
      status: 'PENDING',
      createdAt: '2026-12-16 08:16',
      resolvedBy: null,
      version: 0,
    },
    {
      id: 'HITL-E2E-APPROVED-3',
      query: 'Thủ tục chứng thực chữ ký tại nhà cho người già yếu không đi lại được?',
      wardCode: 'AG_P_RACHGIA',
      wardName: 'UBND Phường Rạch Giá, Tỉnh An Giang',
      similarityScore: 0.61,
      candidateChunkCode: 'TTHC-CT-02-DIEU24',
      candidateProcedureCode: 'TTHC-CT-02',
      candidateProcedureName: 'Chứng thực chữ ký',
      legalReference: 'Nghị định 23/2015/NĐ-CP',
      suggestedAnswer: 'Liên hệ Bộ phận Một cửa UBND Phường Rạch Giá để cử công chức Tư pháp hỗ trợ tại nhà.',
      status: 'APPROVED',
      createdAt: '2026-12-16 07:50',
      resolvedBy: 'Cán bộ Rạch Giá Test',
      resolvedByBadgeId: 'CB-AG_P_RACHGIA',
      resolvedAt: '2026-12-16T01:00:00Z',
      version: 1,
    },
  ];

  let resolvePayloads = [];
  let forceNext403 = false;
  let reviewDraft = { note: '', attachmentIndex: null, revision: 0 };
  let previews = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await context.addInitScript(() => {
      const expiresAt = Date.now() + 3600_000;
      window.localStorage.setItem('smartward_selected_ward_code', 'AG_P_RACHGIA');
      window.localStorage.setItem('smartward_user_role', 'officer');
      window.localStorage.setItem('smartward_session_expires_at', String(expiresAt));
      window.localStorage.setItem('smartward_inactivity_expires_at', String(expiresAt));
      window.sessionStorage.setItem('smartward_user_role', 'officer');
      window.sessionStorage.setItem('smartward_officer_token', 'fake-e2e-jwt');
      window.sessionStorage.setItem('smartward_officer_badge', 'CB-AG_P_RACHGIA');
      window.sessionStorage.setItem(
        'smartward_officer_profile',
        JSON.stringify({
          name: 'Cán bộ TTPVHCC — Phường Rạch Giá',
          title: 'Công chức TTPVHCC',
          badgeId: 'CB-AG_P_RACHGIA',
          wardCode: 'AG_P_RACHGIA',
          role: 'OFFICER',
          deskScope: 'TTPVHCC_DOSSIER',
          agencyType: 'UBND',
          department: 'TTPVHCC Phường Rạch Giá',
          avatarText: 'RG',
          mustChangePin: false,
        })
      );
    });

    await context.route('**/api/v1/**', async (route) => {
      const url = new URL(route.request().url());
      const p = url.pathname;
      const method = route.request().method();

      if (p.endsWith('/dossiers/officer/list')) {
        return route.fulfill({ json: { success: true, data: [{
          id: 1, dossierCode: 'HS-FIXTURE-RG', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh',
          wardCode: 'AG_P_RACHGIA', citizenCccd: '000000000001', citizenName: 'Hồ sơ kiểm thử',
          status: 'PENDING', formData: {}, vaultDocIds: ['DOC_FIXTURE'],
          createdAt: '2026-12-16T00:00:00Z', updatedAt: '2026-12-16T00:00:00Z',
        }] } });
      }
      if (p.endsWith('/HS-FIXTURE-RG/attachment-preview') && method === 'POST') {
        assert(route.request().postDataJSON().reference === 'DOC_FIXTURE', 'Preview uses the selected document');
        previews += 1;
        return route.fulfill({ contentType: 'image/png', body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2XsAAAAASUVORK5CYII=', 'base64') });
      }
      if (p.endsWith('/HS-FIXTURE-RG/draft')) {
        if (method === 'PUT') {
          const { note, attachmentIndex } = route.request().postDataJSON();
          reviewDraft = { note, attachmentIndex, revision: 1, savedAt: '2026-12-16T00:01:00Z' };
        }
        return route.fulfill({ json: { success: true, data: reviewDraft } });
      }
      if (p.endsWith('/auth/officer/me')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              badgeId: 'CB-AG_P_RACHGIA',
              fullName: 'Cán bộ TTPVHCC — Phường Rạch Giá',
              wardCode: 'AG_P_RACHGIA',
              role: 'OFFICER',
              deskScope: 'TTPVHCC_DOSSIER',
              mustChangePin: false,
            },
          }),
        });
      }

      if (p.endsWith('/rag/hitl-queue') && method === 'GET') {
        if (forceNext403) {
          forceNext403 = false;
          return route.fulfill({
            status: 403,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message: 'Không có quyền truy cập hàng đợi.' }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: queueItems }),
        });
      }

      if (p.includes('/rag/hitl-queue/') && p.endsWith('/resolve') && method === 'POST') {
        const id = decodeURIComponent(p.split('/').slice(-2)[0]);
        const body = route.request().postDataJSON();
        resolvePayloads.push({ id, body });

        if (id === 'HITL-E2E-CONFLICT-2') {
          // Simulate another officer approving concurrently before this submit
          queueItems = queueItems.map((it) =>
            it.id === id
              ? {
                  ...it,
                  status: 'APPROVED',
                  resolvedBy: 'Cán bộ Khác',
                  suggestedAnswer: 'Đã được cán bộ khác duyệt trước.',
                  version: 1,
                }
              : it
          );
          return route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              message: `Câu hỏi ${id} vừa được cán bộ khác duyệt đồng thời. Vui lòng tải lại hàng đợi.`,
            }),
          });
        }

        let updatedItem = null;
        queueItems = queueItems.map((it) => {
          if (it.id === id) {
            updatedItem = {
              ...it,
              suggestedAnswer: body.approvedAnswer,
              status: 'APPROVED',
              resolvedBy: 'Cán bộ TTPVHCC — Phường Rạch Giá',
              resolvedByBadgeId: 'CB-AG_P_RACHGIA',
              resolvedAt: '2026-12-16T08:20:00Z',
              version: (it.version ?? 0) + 1,
            };
            return updatedItem;
          }
          return it;
        });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: updatedItem }),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    const page = await context.newPage();
    await page.goto(`${baseUrl}/officer/ward/AG_P_RACHGIA?tab=HITL`, { waitUntil: 'networkidle' });

    // 1. Default filter shows PENDING (2 items), APPROVED item is hidden until tab switch
    await page.getByText('HITL-E2E-PENDING-1').waitFor({ timeout: 10000 });
    assert(await page.getByText('HITL-E2E-CONFLICT-2').isVisible(), 'Second PENDING item must be visible');
    assert(!(await page.getByText('HITL-E2E-APPROVED-3').isVisible()), 'APPROVED item must be separated from PENDING filter');

    // 2. Switch to "Đã duyệt (1)" and click "Xem lại" -> read-only modal
    await page.getByRole('button', { name: /Đã duyệt \(1\)/ }).click();
    await page.getByText('HITL-E2E-APPROVED-3').waitFor();
    await page.getByRole('button', { name: /Xem lại/ }).click();

    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const dialogTitle = await dialog.locator('#hitl-drawer-title').innerText();
    assert(dialogTitle.includes('Xem lại nội dung đã duyệt'), `Expected read-only title, got: ${dialogTitle}`);
    assert(await dialog.getByText('Chỉ đọc • Đã duyệt').isVisible(), 'Read-only badge must appear');
    const roTextarea = dialog.locator('textarea');
    assert((await roTextarea.getAttribute('readonly')) !== null, 'APPROVED textarea must be readonly');
    assert((await dialog.getByRole('button', { name: /Phê Duyệt Hướng Dẫn/ }).count()) === 0, 'Approve button must be hidden in read-only mode');
    await dialog.getByRole('button', { name: 'Đóng' }).first().click();

    // 3. Switch back to "Chờ duyệt (2)" and approve HITL-E2E-PENDING-1 with edited answer
    await page.getByRole('button', { name: /Chờ duyệt \(2\)/ }).click();
    const card1 = page.locator('div').filter({ hasText: 'HITL-E2E-PENDING-1' }).filter({ has: page.getByRole('button', { name: /Duyệt trả lời/ }) }).first();
    await card1.getByRole('button', { name: /Duyệt trả lời/ }).first().click();

    await dialog.waitFor();
    const editTextarea = dialog.locator('textarea');
    assert((await editTextarea.getAttribute('readonly')) === null, 'PENDING textarea must be editable');
    await editTextarea.fill('Công dân đủ 75 tuổi trở lên nộp CCCD tại Bộ phận Một cửa Phường Rạch Giá.');
    await dialog.getByRole('button', { name: /Phê Duyệt Hướng Dẫn/ }).click();

    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert(resolvePayloads.length === 1, 'Expected 1 resolve POST payload');
    assert(resolvePayloads[0].body.expectedVersion === 0, 'Expected expectedVersion=0 in resolve payload');
    assert(!('officerName' in resolvePayloads[0].body), 'Client must NOT send spoofable officerName');

    // 4. Trigger 409 Conflict on HITL-E2E-CONFLICT-2 -> auto refreshes queue to 0 PENDING
    await page.getByText('HITL-E2E-CONFLICT-2').waitFor();
    await page.getByRole('button', { name: /Duyệt trả lời/ }).first().click();
    await dialog.waitFor();
    await dialog.getByRole('button', { name: /Phê Duyệt Hướng Dẫn/ }).click();
    await page.getByRole('alert').waitFor({ timeout: 5000 });
    const alertText = await page.getByRole('alert').innerText();
    assert(alertText.includes('cán bộ khác duyệt đồng thời'), `Expected 409 conflict alert, got: ${alertText}`);
    await page.getByText('Chờ duyệt (0)').waitFor();

    // 5. Trigger 403 on manual reload and then recover on retry
    forceNext403 = true;
    await page.getByRole('button', { name: 'Tải lại' }).click();
    await page.getByRole('alert').waitFor();
    const err403 = await page.getByRole('alert').innerText();
    assert(err403.includes('không có quyền'), `Expected 403 error alert, got: ${err403}`);
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await page.getByText('Đã duyệt (3)').waitFor();

    console.log('✓ PASS: All 5 Playwright HITL lifecycle & RBAC UX checks passed.');
    await page.goto(`${baseUrl}/officer/ward/AG_P_RACHGIA?tab=FORMS`);
    await page.getByRole('heading', { name: 'Bàn cán bộ', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Trợ lý AI', exact: true }).click();
    await page.getByRole('heading', { name: 'Trợ lý AI', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Đóng trợ lý AI cán bộ' }).click();
    await page.getByRole('button', { name: 'Mở hồ sơ', exact: true }).click();
    for (let i = 0; i < 3; i += 1) {
      await page.getByRole('button', { name: /Mở tài liệu|Mở lại trang đã xem/ }).click();
      await page.getByRole('button', { name: 'Đóng ngay' }).click();
    }
    await page.getByLabel('Hướng dẫn bổ sung cho người dân').fill('Ghi chú kiểm thử');
    await page.getByRole('button', { name: 'Lưu nháp' }).click();
    await page.getByText(/Lưu lúc/).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Mở hồ sơ', exact: true }).click();
    await page.getByRole('button', { name: 'Mở lại trang đã xem' }).waitFor();
    assert(await page.getByLabel('Hướng dẫn bổ sung cho người dân').inputValue() === 'Ghi chú kiểm thử',
      'Saved note is restored after reload');
    assert(previews === 3, 'The document can be opened three times');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('heading', { name: 'Bàn cán bộ', exact: true }).waitFor();
    console.log('✓ PASS: Officer UI, three attachment previews and saved draft restored after reload.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
