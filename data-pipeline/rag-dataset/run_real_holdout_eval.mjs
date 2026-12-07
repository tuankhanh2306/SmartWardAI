import fs from 'node:fs';
import path from 'node:path';

/**
 * Runner san sang cho tap kiem tra 30 cau hoi that (Yeu cau 8).
 * Chi chay khi data-pipeline/rag-dataset/real-holdout-30.json da duoc nap cau hoi.
 */
const WORKTREE = 'e:/SmartWardAI-rag-gray-zone-ux';
const holdoutPath = path.join(WORKTREE, 'data-pipeline/rag-dataset/real-holdout-30.json');
const holdout = JSON.parse(fs.readFileSync(holdoutPath, 'utf8'));

if (!Array.isArray(holdout.questions) || holdout.questions.length === 0) {
  console.error('HOLD_OUT_EMPTY: real-holdout-30.json chua co cau hoi nao. Khong chay danh gia.');
  process.exit(1);
}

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
  results.push({
    id: item.questionId || `H-${results.length + 1}`,
    expectedBehavior: item.expectedBehavior || null,
    expectedProcedure: item.procedureCode || null,
    abstained: Boolean(d.abstained),
    needsClarification: Boolean(d.needsClarification),
    hitlQueued: Boolean(d.hitlQueued),
    resolvedProcedureCode: d.resolvedProcedureCode || null,
    maxSimilarity: d.maxSimilarity ?? null,
    appliedThreshold: d.appliedThreshold ?? null,
    wallMs: +wallMs.toFixed(2),
  });
}

console.log(JSON.stringify({ total: results.length, results }, null, 2));
