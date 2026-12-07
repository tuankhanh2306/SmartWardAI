import fs from 'node:fs';
import path from 'node:path';

/**
 * Runner san sang cho tap kiem tra 30 cau hoi that (chi chay khi nguoi dung da nap real-holdout-30.json).
 * Do du lieu that voi top-3 nut ung vien ("Minh chua chac. Co phai ban hoi ve ...?") & 95% Clopper-Pearson CI.
 */
const WORKTREE = 'e:/SmartWardAI-rag-gray-zone-ux';
const holdoutPath = path.join(WORKTREE, 'data-pipeline/rag-dataset/real-holdout-30.json');
const seedDir = path.join(WORKTREE, 'backend/src/main/resources/db/seed/procedures');

function loadProcedureNames() {
  const map = new Map();
  if (!fs.existsSync(seedDir)) return map;
  for (const file of fs.readdirSync(seedDir)) {
    if (!file.endsWith('.json')) continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(seedDir, file), 'utf8'));
      const code = (data.procedureCode || file.replace(/\.json$/i, '')).trim().toUpperCase();
      const name = (data.procedureName || '').trim();
      if (code && name) map.set(code, name);
    } catch {
      // ignore malformed seed file
    }
  }
  return map;
}

function clopperPearson95(k, n) {
  if (n <= 0) return [0, 0];
  if (k === 0) return [0, +(1 - Math.pow(0.025, 1 / n)).toFixed(4)];
  if (k === n) return [+(Math.pow(0.025, 1 / n)).toFixed(4), 1];
  // Bisection using incomplete beta regularized via binomial CDF P(X >= k) = 0.025 and P(X <= k) = 0.025
  const logComb = (nn, kk) => {
    let r = 0;
    for (let i = 1; i <= kk; i++) r += Math.log(nn - kk + i) - Math.log(i);
    return r;
  };
  const binomPmf = (i, nn, p) => {
    if (p <= 0) return i === 0 ? 1 : 0;
    if (p >= 1) return i === nn ? 1 : 0;
    return Math.exp(logComb(nn, i) + i * Math.log(p) + (nn - i) * Math.log(1 - p));
  };
  const cdfLeq = (kk, nn, p) => {
    let s = 0;
    for (let i = 0; i <= kk; i++) s += binomPmf(i, nn, p);
    return s;
  };
  const cdfGeq = (kk, nn, p) => {
    let s = 0;
    for (let i = kk; i <= nn; i++) s += binomPmf(i, nn, p);
    return s;
  };

  let lo = 0, hi = k / n;
  for (let it = 0; it < 50; it++) {
    const mid = (lo + hi) / 2;
    if (cdfGeq(k, n, mid) < 0.025) lo = mid;
    else hi = mid;
  }
  const lower = +(lo).toFixed(4);

  lo = k / n; hi = 1;
  for (let it = 0; it < 50; it++) {
    const mid = (lo + hi) / 2;
    if (cdfLeq(k, n, mid) > 0.025) lo = mid;
    else hi = mid;
  }
  const upper = +(hi).toFixed(4);
  return [lower, upper];
}

const holdout = JSON.parse(fs.readFileSync(holdoutPath, 'utf8'));
if (!Array.isArray(holdout.questions) || holdout.questions.length === 0) {
  console.error('HOLD_OUT_EMPTY: real-holdout-30.json chua co cau hoi nao. Khong chay danh gia.');
  process.exit(1);
}

const procNames = loadProcedureNames();
const baseUrl = process.env.RAG_API_BASE_URL || 'http://127.0.0.1:8082';
const results = [];

for (const item of holdout.questions) {
  const t0 = performance.now();
  const res = await fetch(`${baseUrl}/api/v1/rag/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': `holdout-${item.questionId || results.length}-${Date.now()}`,
    },
    body: JSON.stringify({
      question: item.question,
      wardCode: item.wardCode || 'AG_P_RACHGIA',
    }),
  });
  const wallMs = performance.now() - t0;
  const json = await res.json();
  const d = json.data || {};
  const expectedCode = item.procedureCode ? item.procedureCode.trim().toUpperCase() : null;
  const expectedName = (item.procedureName || (expectedCode ? procNames.get(expectedCode) : '') || '').trim().toLowerCase();
  const top3Buttons = Array.isArray(d.suggestions) ? d.suggestions.slice(0, 3) : [];
  const inTop3Buttons = Boolean(
    expectedName &&
      top3Buttons.some((s) => String(s).toLowerCase().includes(expectedName))
  );

  results.push({
    id: item.questionId || `H-${results.length + 1}`,
    expectedBehavior: item.expectedBehavior || null,
    expectedProcedure: expectedCode,
    abstained: Boolean(d.abstained),
    needsClarification: Boolean(d.needsClarification),
    hitlQueued: Boolean(d.hitlQueued),
    resolvedProcedureCode: d.resolvedProcedureCode || null,
    suggestions: top3Buttons,
    inTop3Buttons,
    maxSimilarity: d.maxSimilarity ?? null,
    appliedThreshold: d.appliedThreshold ?? null,
    wallMs: +wallMs.toFixed(2),
  });
}

const validRows = results.filter((r) => r.expectedProcedure);
const trapRows = results.filter((r) => !r.expectedProcedure);
const vN = validRows.length;
const tN = trapRows.length;

const answerCorrect = validRows.filter((r) => !r.abstained && r.resolvedProcedureCode === r.expectedProcedure).length;
const answerWrongProc = validRows.filter((r) => !r.abstained && r.resolvedProcedureCode !== r.expectedProcedure).length;
const buttonZoneRows = validRows.filter((r) => r.abstained && r.needsClarification);
const buttonZoneHit = buttonZoneRows.filter((r) => r.inTop3Buttons).length;
const effectiveCovered = validRows.filter(
  (r) => (!r.abstained && r.resolvedProcedureCode === r.expectedProcedure) || (r.abstained && r.needsClarification && r.inTop3Buttons)
).length;
const validHitl = validRows.filter((r) => r.hitlQueued).length;
const trapFar = trapRows.filter((r) => !r.abstained).length;

const summary = {
  total: results.length,
  validN: vN,
  trapN: tN,
  answerCorrect: { k: answerCorrect, n: vN, ci95: clopperPearson95(answerCorrect, vN) },
  answerWrongProc: { k: answerWrongProc, n: vN, ci95: clopperPearson95(answerWrongProc, vN) },
  buttonZoneHit: { k: buttonZoneHit, n: buttonZoneRows.length, ci95: clopperPearson95(buttonZoneHit, buttonZoneRows.length) },
  effectiveTop3OrAnswer: { k: effectiveCovered, n: vN, ci95: clopperPearson95(effectiveCovered, vN) },
  validHitl: { k: validHitl, n: vN, ci95: clopperPearson95(validHitl, vN) },
  trapFar: { k: trapFar, n: tN, ci95: clopperPearson95(trapFar, tN) },
};

console.log(JSON.stringify({ summary, results }, null, 2));
