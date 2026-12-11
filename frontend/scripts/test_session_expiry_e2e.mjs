/**
 * test_session_expiry_e2e.mjs — Live Browser Countdown & Expiry Tests (QA-3.7)
 *
 * Tests real rendered React UI (RoleContext + Header + CitizenGuard + OfficerGuard + AdminGuard)
 * using Playwright's virtual clock (`page.clock`) against the built SPA bundle (`frontend/dist`):
 *   1. Citizen 30m sliding session: <= 60s warning banner + "Tiếp tục? (+30 phút)" extension
 *   2. Citizen 30m natural expiry: auto-logout to `/`, RoleGateway notice, CitizenGuard re-entry block
 *   3. Officer 15m inactivity lock: <= 60s warning banner + automatic lockout at 0s -> `/`
 *   4. Officer 8h JWT exp expiry: overrides active inactivity window, auto-logs out -> `/`, OfficerGuard bounce
 *   5. Admin 8h JWT exp expiry & AdminGuard protection on `/admin`
 *   6. Officer PIN rotation refreshes the session before polling incidents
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

function makeFakeJwt({ sub, role, wardCode, expSec }) {
  const b64url = (obj) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const header = b64url({ alg: 'HS256', typ: 'JWT' });
  const payload = b64url({
    sub,
    role,
    wardCode,
    iat: expSec - 8 * 3600,
    exp: expSec,
  });
  return `${header}.${payload}.qa37_mock_sig`;
}

function assert(cond, message) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function run() {
  console.log('================================================================');
  console.log('SMARTWARD AI — QA-3.7 LIVE BROWSER SESSION COUNTDOWN & EXPIRY E2E');
  console.log('================================================================\n');

  const { server, baseUrl } = await startStaticSpaServer();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  } catch {
    browser = await chromium.launch({ headless: true });
  }

  const RESULTS = [];
  const runScenario = async (name, fn) => {
    try {
      await fn();
      console.log(`  ✓ [PASS] ${name}`);
      RESULTS.push({ name, pass: true });
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}\n     -> ${err.message}`);
      RESULTS.push({ name, pass: false, error: err.message });
    }
  };

  try {
    await runScenario('Incident details are centered on desktop and phone, with a separate photo lightbox', async () => {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        const wardCode = 'AG_P_RACHGIA';
        const profile = { badgeId: 'UB-AG_P_RACHGIA', fullName: 'Cán bộ thử nghiệm', role: 'OFFICER', wardCode, deskScope: 'UBND_INCIDENT' };
        const clusterCode = 'CLUST-TEST-CENTER';
        const photoKey = 'test-incident.png';
        const incident = { clusterCode, wardCode, category: 'ROAD_DAMAGE', title: 'Hư hỏng mặt đường', status: 'OPEN', photoUrls: [photoKey] };
        const mockPhoto = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+o1YcAAAAASUVORK5CYII=', 'base64');

        await page.route('**/api/v1/**', (route) => {
          const pathname = new URL(route.request().url()).pathname;
          if (pathname.endsWith(`/issues/officer/photos/${photoKey}`)) {
            return route.fulfill({ status: 200, contentType: 'image/png', body: mockPhoto });
          }
          const data = pathname.endsWith('/auth/officer/me')
            ? profile
            : pathname.endsWith(`/issues/officer/clusters/${clusterCode}`)
              ? incident
              : pathname.endsWith('/issues/officer/clusters') ? [incident] : [];
          return route.fulfill({ status: 200, json: { success: true, data } });
        });
        const jwt = makeFakeJwt({ sub: profile.badgeId, role: profile.role, wardCode, expSec: Math.floor(Date.now() / 1000) + 3600 });
        await page.addInitScript(({ jwt, wardCode }) => {
          sessionStorage.setItem('smartward_officer_token', jwt);
          sessionStorage.setItem('smartward_inactivity_expires_at', String(Date.now() + 15 * 60 * 1000));
          localStorage.setItem('smartward_selected_ward_code', wardCode);
          localStorage.setItem('smartward_user_role', 'officer');
        }, { jwt, wardCode });

        await page.goto(`${baseUrl}/officer/ward/${wardCode}`);
        const opener = page.getByRole('row').filter({ hasText: clusterCode }).getByRole('button', { name: 'Xem & Xử lý' });
        const dialog = page.getByRole('dialog', { name: clusterCode, exact: true });
        for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 740 }]) {
          await page.setViewportSize(viewport);
          await opener.click();
          await dialog.waitFor();
          const bounds = await dialog.boundingBox();
          assert(Math.abs(bounds.x * 2 + bounds.width - viewport.width) <= 2, 'Incident dialog must be horizontally centered');
          assert(Math.abs(bounds.y * 2 + bounds.height - viewport.height) <= 2, 'Incident dialog must be vertically centered');
          assert(bounds.width < viewport.width && bounds.height < viewport.height, 'Incident dialog must fit inside the viewport');
          const close = await dialog.getByRole('button', { name: 'Đóng', exact: true }).boundingBox();
          assert(close.y >= bounds.y && close.y + close.height <= bounds.y + bounds.height, 'Footer must remain visible');
          await dialog.getByRole('button', { name: 'Phóng to ảnh hiện trường 1' }).click();
          const lightbox = dialog.getByRole('dialog', { name: 'Ảnh hiện trường phóng to' });
          await lightbox.waitFor();
          await page.keyboard.press('Escape');
          await lightbox.waitFor({ state: 'hidden' });
          assert(await dialog.isVisible(), 'Closing the lightbox must keep the incident dialog open');
          await page.mouse.click(1, 1);
          await dialog.waitFor({ state: 'hidden' });
        }
      } finally {
        await context.close();
      }
    });

    // =========================================================================
    // SCENARIO 1: Citizen 30m Session Warning Banner at <=60s & "Tiếp tục?" Extend
    // =========================================================================
    await runScenario('1. Citizen 30m session shows <=60s warning banner and extends on "Tiếp tục? (+30 phút)"', async () => {
      const BASE_TIME = Date.UTC(2026, 10, 25, 2, 0, 0);
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      await page.clock.install({ time: BASE_TIME });
      await page.addInitScript((t) => {
        localStorage.setItem('smartward_selected_ward_code', 'AG_P_LONGXUYEN');
        localStorage.setItem('smartward_user_role', 'citizen');
        localStorage.setItem('smartward_session_expires_at', String(t + 30 * 60 * 1000));
      }, BASE_TIME);

      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });
      assert(new URL(page.url()).pathname === '/citizen', 'CitizenGuard must allow active /citizen route');

      // Advance 28m: ~120s left -> warning banner MUST NOT be visible yet
      await page.clock.fastForward(28 * 60 * 1000);
      await page.clock.runFor(2000);
      const extendBtnEarly = page.locator('button', { hasText: 'Tiếp tục?' });
      assert((await extendBtnEarly.count()) === 0, 'Warning banner must stay hidden when >60s remain');

      // Advance into <=60s warning zone (~50s remaining)
      await page.clock.fastForward(70 * 1000);
      await page.clock.runFor(2000);

      const warningBanner = page.locator('header').locator('text=/Phiên làm việc công dân sắp hết hạn sau \\d+ giây/');
      await warningBanner.waitFor({ state: 'visible', timeout: 3000 });

      const extendBtn = page.locator('button', { hasText: 'Tiếp tục? (+30 phút)' });
      assert(await extendBtn.isVisible(), 'Citizen extend button "Tiếp tục? (+30 phút)" must be visible');

      await extendBtn.click();
      await page.clock.runFor(1100);

      assert((await extendBtn.count()) === 0, 'Warning banner must dismiss after clicking extend');
      const extendedUntil = await page.evaluate(() => Number(localStorage.getItem('smartward_session_expires_at') || '0'));
      const currentVirtualNow = await page.evaluate(() => Date.now());
      assert(
        extendedUntil - currentVirtualNow >= 29 * 60 * 1000,
        `Session deadline must reset to +30m (got remaining ${(extendedUntil - currentVirtualNow) / 1000}s)`
      );

      await context.close();
    });

    // =========================================================================
    // SCENARIO 2: Citizen 30m privacy refresh and continued public access
    // =========================================================================
    await runScenario('2. Citizen 30m privacy refresh clears sensitive drafts and keeps public access', async () => {
      const BASE_TIME = Date.UTC(2026, 10, 25, 3, 0, 0);
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      await page.clock.install({ time: BASE_TIME });
      await page.addInitScript((t) => {
        if (!sessionStorage.getItem('qa_bootstrapped')) {
          sessionStorage.setItem('qa_bootstrapped', '1');
          localStorage.setItem('smartward_selected_ward_code', 'AG_P_LONGXUYEN');
          localStorage.setItem('smartward_user_role', 'citizen');
          localStorage.setItem('smartward_session_expires_at', String(t + 30 * 60 * 1000));
          sessionStorage.setItem('smartward_form_session_pii_v1', 'synthetic personal draft');
        }
      }, BASE_TIME);

      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });
      assert(new URL(page.url()).pathname === '/citizen', 'Must initially stay on /citizen');

      // Fast-forward to exact expiry (30m + 2s tick)
      await page.clock.fastForward(30 * 60 * 1000);
      await page.clock.runFor(2500);

      await page.waitForFunction((initialExpiry) =>
        Number(localStorage.getItem('smartward_session_expires_at')) > initialExpiry,
        BASE_TIME + 30 * 60 * 1000
      );
      const storageState = await page.evaluate(() => ({
        role: localStorage.getItem('smartward_user_role'),
        draft: sessionStorage.getItem('smartward_form_session_pii_v1'),
      }));
      assert(storageState.draft === null, 'Citizen privacy refresh must wipe sensitive session drafts');
      assert(storageState.role === 'citizen', 'Citizen privacy refresh must preserve guest access');

      await page.goto(`${baseUrl}/citizen`, { waitUntil: 'networkidle' });
      assert(new URL(page.url()).pathname === '/citizen', 'The public citizen portal must remain accessible');

      await context.close();
    });

    // =========================================================================
    // SCENARIO 3: Officer 15m Inactivity Lockout (Warning at <=60s + Auto Logout)
    // =========================================================================
    await runScenario('3. OfficerGuard 15m inactivity timer warns at <=60s and redirects to /login at expiry', async () => {
      const BASE_TIME = Date.UTC(2026, 10, 25, 4, 0, 0);
      const token = makeFakeJwt({
        sub: 'CC-AG-8942',
        role: 'OFFICER',
        wardCode: 'AG_P_LONGXUYEN',
        expSec: Math.floor(BASE_TIME / 1000) + 8 * 3600,
      });

      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      await page.route('**/api/v1/auth/officer/me', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              badgeId: 'CC-AG-8942',
              fullName: 'Trần Quốc Bảo — Cán bộ Tư pháp',
              wardCode: 'AG_P_LONGXUYEN',
              role: 'OFFICER',
              mustChangePin: false,
            },
          }),
        })
      );
      await page.route('**/api/v1/auth/officer/logout', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
      );
      await page.route('**/api/v1/dossiers/**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) })
      );

      await page.clock.install({ time: BASE_TIME });
      await page.addInitScript(({ t, jwt }) => {
        if (!sessionStorage.getItem('qa_officer_boot')) {
          sessionStorage.setItem('qa_officer_boot', '1');
          localStorage.setItem('smartward_selected_ward_code', 'AG_P_LONGXUYEN');
          localStorage.setItem('smartward_user_role', 'officer');
          localStorage.setItem(
            'smartward_officer_profile',
            JSON.stringify({
              badgeId: 'CC-AG-8942',
              name: 'Trần Quốc Bảo — Cán bộ Tư pháp',
              wardCode: 'AG_P_LONGXUYEN',
              role: 'OFFICER',
              mustChangePin: false,
            })
          );
          sessionStorage.setItem('smartward_officer_token', jwt);
          sessionStorage.setItem('smartward_inactivity_expires_at', String(t + 15 * 60 * 1000));
        }
      }, { t: BASE_TIME, jwt: token });

      await page.goto(`${baseUrl}/officer/ward/AG_P_LONGXUYEN`, { waitUntil: 'networkidle' });
      assert(new URL(page.url()).pathname === '/officer/ward/AG_P_LONGXUYEN', 'OfficerGuard must allow authenticated officer route');

      // Advance 14m10s -> ~50s left -> Officer warning banner must appear
      await page.clock.fastForward(14 * 60 * 1000 + 10 * 1000);
      await page.clock.runFor(2000);

      const officerWarning = page.locator('header').locator('text=/Cảnh báo khóa không hoạt động/');
      await officerWarning.waitFor({ state: 'visible', timeout: 3000 });

      // Advance remaining 55s -> inactivity timeout -> staff login
      await page.clock.fastForward(55 * 1000);
      await page.clock.runFor(2000);

      await page.waitForURL((u) => u.pathname === '/login', { timeout: 5000 });
      const tokAfter = await page.evaluate(() => sessionStorage.getItem('smartward_officer_token'));
      assert(tokAfter === null, 'Officer JWT must be cleared from sessionStorage on 15m inactivity lock');

      const lockNotice = page.locator('text=/tự động khóa do không hoạt động quá 15 phút/');
      await lockNotice.waitFor({ state: 'visible', timeout: 3000 });

      await context.close();
    });

    // =========================================================================
    // SCENARIO 4: Officer 8-Hour JWT `exp` Expiry (Overrides Idle Timer)
    // =========================================================================
    await runScenario('4. OfficerGuard 8h JWT expiry triggers forced re-login even with fresh inactivity timer', async () => {
      const BASE_TIME = Date.UTC(2026, 10, 25, 5, 0, 0);
      const JWT_EXP_SEC = Math.floor(BASE_TIME / 1000) + 8 * 3600;
      const token = makeFakeJwt({
        sub: 'CC-AG-8942',
        role: 'OFFICER',
        wardCode: 'AG_P_LONGXUYEN',
        expSec: JWT_EXP_SEC,
      });

      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      await page.route('**/api/v1/auth/officer/me', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              badgeId: 'CC-AG-8942',
              fullName: 'Trần Quốc Bảo',
              wardCode: 'AG_P_LONGXUYEN',
              role: 'OFFICER',
              mustChangePin: false,
            },
          }),
        })
      );
      await page.route('**/api/v1/auth/officer/logout', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
      );
      await page.route('**/api/v1/dossiers/**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) })
      );

      // Start clock at T + 7h 59m 50s while inactivity deadline stays at now + 15m (simulating active officer reaching 8h cap)
      const NEAR_8H_TIME = BASE_TIME + (8 * 3600 - 10) * 1000;
      await page.clock.install({ time: NEAR_8H_TIME });
      await page.addInitScript(({ nowMs, jwt }) => {
        if (!sessionStorage.getItem('qa_8h_officer_boot')) {
          sessionStorage.setItem('qa_8h_officer_boot', '1');
          localStorage.setItem('smartward_selected_ward_code', 'AG_P_LONGXUYEN');
          localStorage.setItem('smartward_user_role', 'officer');
          localStorage.setItem(
            'smartward_officer_profile',
            JSON.stringify({
              badgeId: 'CC-AG-8942',
              name: 'Trần Quốc Bảo',
              wardCode: 'AG_P_LONGXUYEN',
              role: 'OFFICER',
              mustChangePin: false,
            })
          );
          sessionStorage.setItem('smartward_officer_token', jwt);
          sessionStorage.setItem('smartward_inactivity_expires_at', String(nowMs + 15 * 60 * 1000));
        }
      }, { nowMs: NEAR_8H_TIME, jwt: token });

      await page.goto(`${baseUrl}/officer/ward/AG_P_LONGXUYEN`, { waitUntil: 'networkidle' });
      assert(new URL(page.url()).pathname === '/officer/ward/AG_P_LONGXUYEN', 'Must stay on /officer before 8h JWT cap');

      // Advance 12s across the 8h JWT exp boundary
      await page.clock.fastForward(12 * 1000);
      await page.clock.runFor(2000);

      await page.waitForURL((u) => u.pathname === '/login', { timeout: 5000 });
      const jwtMsg = page.locator('text=/Phiên làm việc 8 giờ \\(JWT\\) đã hết hạn/');
      await jwtMsg.waitFor({ state: 'visible', timeout: 3000 });

      const expiredToken = await page.evaluate(() => sessionStorage.getItem('smartward_officer_token'));
      assert(expiredToken === null, 'Officer JWT must be cleared after expiry');
      await page.goto(`${baseUrl}/officer/ward/AG_P_LONGXUYEN`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Khu Vực Dành Riêng Cho Cán Bộ Xã/Phường' }).waitFor({ state: 'visible' });

      await context.close();
    });

    // =========================================================================
    // SCENARIO 5: Admin 8-Hour JWT `exp` Expiry & AdminGuard Bounce
    // =========================================================================
    await runScenario('5. AdminGuard enforces 8h JWT expiry on /admin and redirects to /login', async () => {
      const BASE_TIME = Date.UTC(2026, 10, 25, 6, 0, 0);
      const JWT_EXP_SEC = Math.floor(BASE_TIME / 1000) + 8 * 3600;
      const adminToken = makeFakeJwt({
        sub: 'ADM-AG-0001',
        role: 'ADMIN',
        wardCode: 'AG_PROVINCE',
        expSec: JWT_EXP_SEC,
      });

      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      await page.route('**/api/v1/auth/officer/me', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              badgeId: 'ADM-AG-0001',
              fullName: 'Quản trị viên Tỉnh An Giang',
              wardCode: 'AG_PROVINCE',
              role: 'ADMIN',
              mustChangePin: false,
            },
          }),
        })
      );
      await page.route('**/api/v1/auth/officer/logout', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
      );
      await page.route('**/api/v1/admin/**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) })
      );
      await page.route('**/api/v1/procedures**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) })
      );

      const NEAR_8H_TIME = BASE_TIME + (8 * 3600 - 10) * 1000;
      await page.clock.install({ time: NEAR_8H_TIME });
      await page.addInitScript(({ nowMs, jwt }) => {
        if (!sessionStorage.getItem('qa_8h_admin_boot')) {
          sessionStorage.setItem('qa_8h_admin_boot', '1');
          localStorage.setItem('smartward_selected_ward_code', 'AG_P_LONGXUYEN');
          localStorage.setItem('smartward_user_role', 'admin');
          localStorage.setItem(
            'smartward_officer_profile',
            JSON.stringify({
              badgeId: 'ADM-AG-0001',
              name: 'Quản trị viên Tỉnh An Giang',
              wardCode: 'AG_PROVINCE',
              role: 'ADMIN',
              mustChangePin: false,
            })
          );
          sessionStorage.setItem('smartward_officer_token', jwt);
          sessionStorage.setItem('smartward_inactivity_expires_at', String(nowMs + 15 * 60 * 1000));
        }
      }, { nowMs: NEAR_8H_TIME, jwt: adminToken });

      await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
      assert(new URL(page.url()).pathname === '/admin', 'AdminGuard must allow valid ADMIN JWT on /admin');

      await page.clock.fastForward(12 * 1000);
      await page.clock.runFor(2000);

      await page.waitForURL((u) => u.pathname === '/login', { timeout: 5000 });
      const tokAfter = await page.evaluate(() => sessionStorage.getItem('smartward_officer_token'));
      assert(tokAfter === null, 'Admin token must be wiped after 8h expiry');

      await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
      assert(new URL(page.url()).pathname === '/login', 'AdminGuard must redirect expired sessions to staff login');

      await context.close();
    });
    await runScenario('6. Rạch Giá officer refreshes the incident session after changing a temporary PIN', async () => {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        const badgeId = 'UB-AG_P_RACHGIA';
        const wardCode = 'AG_P_RACHGIA';
        const temporaryPin = 'QA-TEMP-PIN';
        const newPin = 'QA-NEW-PIN';
        const profile = { badgeId, wardCode, fullName: 'Cán bộ thử nghiệm', role: 'OFFICER', deskScope: 'UBND_INCIDENT' };
        const tokenData = { sub: badgeId, role: 'OFFICER', wardCode, expSec: Math.floor(Date.now() / 1000) + 3600 };
        const temporaryToken = makeFakeJwt(tokenData);
        const workspaceToken = makeFakeJwt({ ...tokenData, expSec: tokenData.expSec + 1 });
        const incidentRequests = [];
        const loginPins = [];
        let pinChanged = false;

        await page.route('**/api/v1/**', async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          let status = 200;
          let data = [];
          if (url.pathname.endsWith('/auth/officer/login')) {
            const { pin } = request.postDataJSON();
            loginPins.push(pin);
            data = { ...profile, mustChangePin: !pinChanged, token: pinChanged ? workspaceToken : temporaryToken };
          } else if (url.pathname.endsWith('/auth/officer/change-pin')) {
            pinChanged = true;
            data = { success: true };
          } else if (url.pathname.endsWith('/issues/officer/clusters')) {
            const authorization = request.headers().authorization;
            incidentRequests.push({ authorization, wardCode: url.searchParams.get('wardCode') });
            status = authorization === `Bearer ${workspaceToken}` ? 200 : 403;
          }
          await route.fulfill({ status, json: { success: status === 200, data } });
        });

        await page.goto(`${baseUrl}/login`);
        await page.getByRole('button', { name: 'Đăng nhập Cán bộ' }).click();
        const wardSelect = page.locator('#gateway-ward-select');
        await wardSelect.locator(`option[value="${wardCode}"]`).waitFor({ state: 'attached' });
        await wardSelect.selectOption(wardCode);
        await page.locator('#gateway-badge-input').fill(badgeId);
        await page.locator('#gateway-pin-input').fill(temporaryPin);
        await page.getByRole('button', { name: 'Đăng nhập Hệ thống' }).click();
        await page.getByRole('heading', { name: 'Đổi mã PIN công vụ' }).waitFor();
        assert(incidentRequests.length === 0, 'Workspace must not poll incidents with a temporary PIN session');

        await page.getByRole('button', { name: 'Đổi mã PIN', exact: true }).click();
        await page.getByPlaceholder('Mã PIN đang dùng (VD: 8942)').fill(temporaryPin);
        await page.getByPlaceholder('Nhập mã PIN mới', { exact: true }).fill(newPin);
        await page.getByPlaceholder('Nhập lại mã PIN mới').fill(newPin);
        const incidentResponse = page.waitForResponse((response) =>
          new URL(response.url()).pathname.endsWith('/issues/officer/clusters') && response.status() === 200
        );
        await page.getByRole('button', { name: 'Cập nhật mã PIN' }).click();
        await incidentResponse;

        assert(loginPins.join(',') === [temporaryPin, newPin].join(','), 'PIN change must sign in with the new PIN');
        assert(incidentRequests.every((request) =>
          request.authorization === `Bearer ${workspaceToken}` && request.wardCode === wardCode
        ), 'Incident polling must use the refreshed token and Rạch Giá ward');
      } finally {
        await context.close();
      }
    });
  } finally {
    await browser.close();
    server.close();
  }

  const passed = RESULTS.filter((r) => r.pass).length;
  const failed = RESULTS.filter((r) => !r.pass).length;
  console.log('\n================================================================');
  console.log(`QA-3.7 SESSION EXPIRY RESULTS: Total: ${RESULTS.length} | Passed: ${passed} | Failed: ${failed}`);
  console.log('================================================================');
  if (failed > 0) {
    process.exit(1);
  }
  console.log('🎉 ALL 3-GUARD LIVE SESSION COUNTDOWN & EXPIRY TESTS PASSED!');
}

run().catch((err) => {
  console.error('Fatal error in test_session_expiry_e2e.mjs:', err);
  process.exit(1);
});
