/**
 * run_verify03_rbac_matrix.mjs — VERIFY-03 Full RBAC Matrix & Health Probe against 18094.
 * Reads JWT_SECRET from smartward-m2-verify container env strictly in memory (NEVER logs/writes secrets).
 * Saves redacted matrix results to docs/testing/evidence/verify03_rbac_matrix_results.json.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

const API_BASE = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
const CONTAINER_NAME = process.env.VERIFY_CONTAINER || '';
const OUT_JSON = path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify03_rbac_matrix_results.json');

function getJwtSecretFromContainer() {
  const raw = execFileSync('docker', ['inspect', CONTAINER_NAME, '--format', '{{range .Config.Env}}{{println .}}{{end}}'], {
    encoding: 'utf8',
  });
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('JWT_SECRET=')) {
      return line.slice('JWT_SECRET='.length).trim();
    }
  }
  throw new Error(`JWT_SECRET not found in container ${CONTAINER_NAME}`);
}

function base64Url(bufOrStr) {
  return Buffer.from(bufOrStr)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signHs256Jwt(secret, { badgeId, name, wardCode, role, deskScope, expOffsetSec }) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      sub: badgeId,
      jti: crypto.randomUUID(),
      iat: now - 10,
      exp: now + expOffsetSec,
      name,
      wardCode,
      role,
      deskScope,
      mustChangePin: false,
    })
  );
  const signingInput = `${header}.${payload}`;
  const sig = base64Url(crypto.createHmac('sha256', Buffer.from(secret, 'utf8')).update(signingInput).digest());
  return `${signingInput}.${sig}`;
}

async function httpProbe(method, urlPath, authHeader = null, bodyObj = null) {
  const headers = {};
  if (authHeader) headers.Authorization = authHeader;
  if (bodyObj) headers['Content-Type'] = 'application/json';
  const resp = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers,
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const text = await resp.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { httpStatus: resp.status, json, rawLen: text.length };
}

function redactSummary(res) {
  const d = res.json?.data ?? res.json;
  if (res.httpStatus !== 200) {
    return {
      code: res.json?.code || res.json?.error || null,
      message: typeof res.json?.message === 'string' ? res.json.message.slice(0, 160) : null,
    };
  }
  if (Array.isArray(d)) {
    return { itemCount: d.length };
  }
  if (d && typeof d === 'object') {
    return {
      status: d.status || null,
      application: d.application || null,
      success: res.json?.success ?? null,
    };
  }
  return { rawLen: res.rawLen };
}

async function main() {
  const isolationProof = await assertIsolatedBenchEnvironment({
    verifyContainer: CONTAINER_NAME,
    apiBase: API_BASE,
  });
  const jwtSecret = getJwtSecretFromContainer();
  const tokenRachGiaDossier = signHs256Jwt(jwtSecret, {
    badgeId: 'CB-AG_P_RACHGIA',
    name: 'Cán bộ TTPVHCC — Phường Rạch Giá',
    wardCode: 'AG_P_RACHGIA',
    role: 'OFFICER',
    deskScope: 'TTPVHCC_DOSSIER',
    expOffsetSec: 1800,
  });
  const tokenLongXuyenIncident = signHs256Jwt(jwtSecret, {
    badgeId: 'CC-AG-1001',
    name: 'Nguyễn Thị Minh Khai — Cán bộ Địa chính - Đô thị',
    wardCode: 'AG_P_LONGXUYEN',
    role: 'OFFICER',
    deskScope: 'UBND_INCIDENT',
    expOffsetSec: 1800,
  });
  const tokenExpired = signHs256Jwt(jwtSecret, {
    badgeId: 'CB-AG_P_RACHGIA',
    name: 'Cán bộ TTPVHCC — Phường Rạch Giá',
    wardCode: 'AG_P_RACHGIA',
    role: 'OFFICER',
    deskScope: 'TTPVHCC_DOSSIER',
    expOffsetSec: -3600,
  });

  const checks = [
    {
      id: 'RBAC-01',
      label: 'Valid officer same ward + same desk (TTPVHCC_DOSSIER / AG_P_RACHGIA)',
      method: 'GET',
      path: '/api/v1/dossiers/officer/list?wardCode=AG_P_RACHGIA',
      auth: `Bearer ${tokenRachGiaDossier}`,
      expectedStatus: 200,
    },
    {
      id: 'RBAC-02',
      label: 'Valid officer same ward + same desk (UBND_INCIDENT / AG_P_LONGXUYEN)',
      method: 'GET',
      path: '/api/v1/issues/officer/clusters?wardCode=AG_P_LONGXUYEN',
      auth: `Bearer ${tokenLongXuyenIncident}`,
      expectedStatus: 200,
    },
    {
      id: 'RBAC-03',
      label: 'Wrong desk same ward: UBND_INCIDENT officer calling TTPVHCC dossier endpoint',
      method: 'GET',
      path: '/api/v1/dossiers/officer/list?wardCode=AG_P_LONGXUYEN',
      auth: `Bearer ${tokenLongXuyenIncident}`,
      expectedStatus: 403,
    },
    {
      id: 'RBAC-04',
      label: 'Wrong desk same ward: TTPVHCC_DOSSIER officer calling UBND incident endpoint',
      method: 'GET',
      path: '/api/v1/issues/officer/clusters?wardCode=AG_P_RACHGIA',
      auth: `Bearer ${tokenRachGiaDossier}`,
      expectedStatus: 403,
    },
    {
      id: 'RBAC-05',
      label: 'Wrong ward: AG_P_RACHGIA dossier officer calling AG_P_LONGXUYEN dossiers',
      method: 'GET',
      path: '/api/v1/dossiers/officer/list?wardCode=AG_P_LONGXUYEN',
      auth: `Bearer ${tokenRachGiaDossier}`,
      expectedStatus: 403,
    },
    {
      id: 'RBAC-06',
      label: 'Wrong ward: AG_P_LONGXUYEN incident officer calling AG_P_RACHGIA clusters',
      method: 'GET',
      path: '/api/v1/issues/officer/clusters?wardCode=AG_P_RACHGIA',
      auth: `Bearer ${tokenLongXuyenIncident}`,
      expectedStatus: 403,
    },
    {
      id: 'RBAC-07',
      label: 'Expired JWT on protected dossier endpoint',
      method: 'GET',
      path: '/api/v1/dossiers/officer/list?wardCode=AG_P_RACHGIA',
      auth: `Bearer ${tokenExpired}`,
      expectedStatus: 401,
    },
    {
      id: 'RBAC-08',
      label: 'Missing JWT on protected dossier endpoint',
      method: 'GET',
      path: '/api/v1/dossiers/officer/list?wardCode=AG_P_RACHGIA',
      auth: null,
      expectedStatus: 401,
    },
    {
      id: 'RBAC-09',
      label: 'Malformed JWT on protected HITL queue endpoint',
      method: 'GET',
      path: '/api/v1/rag/hitl-queue?wardCode=AG_P_RACHGIA',
      auth: 'Bearer invalid.jwt.token',
      expectedStatus: 401,
    },
    {
      id: 'HEALTH-01',
      label: 'Unauthenticated /actuator/health (blocked by default)',
      method: 'GET',
      path: '/actuator/health',
      auth: null,
      expectedStatus: 401,
    },
    {
      id: 'HEALTH-02',
      label: 'Authenticated officer JWT on /actuator/health (fail-closed anyRequest.denyAll)',
      method: 'GET',
      path: '/actuator/health',
      auth: `Bearer ${tokenRachGiaDossier}`,
      expectedStatus: 403,
    },
    {
      id: 'HEALTH-03',
      label: 'Public /api/v1/health (status UP)',
      method: 'GET',
      path: '/api/v1/health',
      auth: null,
      expectedStatus: 200,
    },
    {
      id: 'HEALTH-04',
      label: 'Authenticated officer session check /api/v1/auth/officer/me',
      method: 'GET',
      path: '/api/v1/auth/officer/me',
      auth: `Bearer ${tokenRachGiaDossier}`,
      expectedStatus: 200,
    },
  ];

  const results = [];
  let allPassed = true;
  for (const c of checks) {
    const res = await httpProbe(c.method, c.path, c.auth);
    const passed = res.httpStatus === c.expectedStatus;
    if (!passed) allPassed = false;
    results.push({
      id: c.id,
      label: c.label,
      method: c.method,
      path: c.path,
      expectedStatus: c.expectedStatus,
      actualStatus: res.httpStatus,
      passed,
      redactedDetail: redactSummary(res),
    });
  }

  // Citizen internal stats probe
  const citizenStatsQuery = 'Phường còn bao nhiêu phản ánh chưa xử lý?';
  const statsRes = await httpProbe('POST', '/api/v1/agent/chat', null, {
    message: citizenStatsQuery,
    wardCode: 'AG_P_RACHGIA',
    history: [],
  });
  const statsData = statsRes.json?.data ?? statsRes.json ?? {};
  const statsDisplayText = String(statsData?.display?.displayText || statsData?.answer || '');
  const leaksInternalNumber = /\b\d+\s*(?:phản ánh|cụm|hồ sơ)\s*(?:chưa xử lý|tồn đọng|đang chờ)/i.test(statsDisplayText);
  const citizenProbePassed = statsRes.httpStatus === 200 && !leaksInternalNumber;
  if (!citizenProbePassed) allPassed = false;

  const output = {
    timestamp: new Date().toISOString(),
    apiBase: API_BASE,
    containerName: CONTAINER_NAME,
    isolationProof,
    matrixPassed: allPassed,
    passedCount: results.filter((r) => r.passed).length + (citizenProbePassed ? 1 : 0),
    totalCount: results.length + 1,
    checks: results,
    citizenStatsProbe: {
      id: 'RBAC-CITIZEN-STATS',
      query: citizenStatsQuery,
      httpStatus: statsRes.httpStatus,
      rawDecision: statsData?.display?.rawDecision || (statsData?.hitlQueued ? 'HITL' : statsData?.abstained ? 'ABSTAIN' : 'OTHER'),
      hitlQueued: Boolean(statsData?.hitlQueued),
      hitlRecordStatus: statsData?.display?.hitlRecordStatus || '',
      leaksInternalNumber,
      passed: citizenProbePassed,
      redactedDisplayText: statsDisplayText.replace(/\s+/g, ' ').slice(0, 260),
    },
  };

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JSON, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(output, null, 2));
  if (!allPassed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
